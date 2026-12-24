#!/usr/bin/env python3

import argparse
import json
import os
import subprocess
import tempfile
from pathlib import Path


from ratchet_runtime import validate_distribution_ratchet

from differential_runtime import (
    collect as collect_differential,
    compare_snapshots,
    eligible as differential_eligible,
    persist as persist_differential,
    source_digest,
    summarize as summarize_differential,
)


PACKAGE = "@rodkisten/code-standards"
REGISTRY = "https://npm.pkg.github.com"

ENV = {
    **os.environ,
    "GIT_PAGER": "cat",
    "GH_PAGER": "cat",
    "NO_COLOR": "1",
    "CI": "true",
}

STATE = Path.home() / ".local/state/code-standards/distribution"
STATE.mkdir(parents=True, exist_ok=True)


def run(args, cwd=None):
    result = subprocess.run(
        args,
        cwd=cwd,
        env=ENV,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )

    if result.returncode:
        raise RuntimeError(
            f"{' '.join(args[:3])}: "
            f"exit {result.returncode}\n"
            + "\n".join(result.stdout.splitlines()[-25:])
        )

    return result.stdout.strip()


def manifests(root):
    paths = run(
        ["git", "ls-files", "-z"],
        root,
    ).split("\0")

    for name in paths:
        if Path(name).name != "package.json":
            continue

        path = root / name
        data = json.loads(path.read_text())

        for section in (
            "dependencies",
            "devDependencies",
            "optionalDependencies",
        ):
            if PACKAGE in data.get(section, {}):
                yield path, section, data[section][PACKAGE]


def canonical_remote(remote):
    remote = remote.strip()

    for prefix in (
        "https://github.com/",
        "git@github.com:",
    ):
        if remote.startswith(prefix):
            remote = remote[len(prefix):]
            break

    return remote.rstrip("/").removesuffix(".git").lower()


def discover(root):
    seen = set()
    for repo in sorted(root.iterdir()):
        if not repo.is_dir():
            continue
        if not (repo / ".git").exists():
            continue

        if repo.name == "github":
            continue

        try:
            remote = run(
                ["git", "remote", "get-url", "origin"],
                repo,
            )

            if not (
                remote.startswith("https://github.com/rodkisten/")
                or remote.startswith("git@github.com:rodkisten/")
            ):
                continue

            run(["git", "fetch", "origin", "main"], repo)

            paths = run(
                ["git", "ls-tree", "-r", "--name-only", "origin/main"],
                repo,
            ).splitlines()

            found = False

            for path in paths:
                if Path(path).name != "package.json":
                    continue

                data = json.loads(run(
                    ["git", "show", f"origin/main:{path}"],
                    repo,
                ))

                if any(
                    PACKAGE in data.get(section, {})
                    for section in (
                        "dependencies",
                        "devDependencies",
                        "optionalDependencies",
                    )
                ):
                    found = True
                    break

            if found:
                identity = canonical_remote(remote)

                if identity in seen:
                    print(
                        f"  Skip duplicate: {repo.name} ({identity})",
                        flush=True,
                    )
                    continue

                seen.add(identity)
                yield repo

        except Exception as error:
            print(f"⚠️ Discovery: {repo.name}: {error}", flush=True)


def normalize_release_age(content):
    import re

    header = re.compile(
        r"^minimumReleaseAgeExclude:[ \t]*(?:#.*)?$"
    )

    package_entry = re.compile(
        r"""^(\s*-\s*)(["']?)@rodkisten/code-standards"""
        r"""(?:@[^"'#\s]+)?\2(\s*(?:#.*)?)$"""
    )

    lines = content.splitlines(keepends=True)
    result = []
    inside = False
    found = False
    header_index = None

    quote = '"' if re.search(
        r'(?m)^\s*-\s+"[^"]+"',
        content,
    ) else "'"

    entry = f"  - {quote}@rodkisten/code-standards{quote}\n"

    for line in lines:
        text = line.rstrip("\r\n")

        if header.fullmatch(text):
            inside = True
            header_index = len(result)
            result.append(line)
            continue

        if text.strip() and not text[0].isspace():
            inside = False

        match = package_entry.fullmatch(text) if inside else None

        if match:
            if not found:
                prefix, existing_quote, suffix = match.groups()

                result.append(
                    prefix
                    + existing_quote
                    + "@rodkisten/code-standards"
                    + existing_quote
                    + suffix
                    + "\n"
                )

                found = True

            continue

        result.append(line)

    if found:
        return "".join(result)

    if header_index is not None:
        result.insert(header_index + 1, entry)
        return "".join(result)

    original = "".join(result).rstrip("\n")

    return (
        (original + "\n\n" if original else "")
        + "minimumReleaseAgeExclude:\n"
        + entry
    )


def configure_release_age(root):
    path = root / "pnpm-workspace.yaml"

    tracked = subprocess.run(
        ["git", "cat-file", "-e", "HEAD:pnpm-workspace.yaml"],
        cwd=root,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    ).returncode == 0

    original = (
        run(["git", "show", "HEAD:pnpm-workspace.yaml"], root) + "\n"
        if tracked else ""
    )

    expected = normalize_release_age(original)

    if path.exists():
        current = normalize_release_age(path.read_text())

        if current.strip() != expected.strip():
            raise RuntimeError(
                "Unexpected workspace configuration changes:\n"
                + current
            )

    if not path.exists() or path.read_text() != expected:
        path.write_text(expected)

        print(
            "  🔐 Configured internal package release-age exception",
            flush=True,
        )

    return True


def restore_generated_files(root):
    generated = {
        f"{agent}/skills/.gitignore"
        for agent in (
            ".agent",
            ".agents",
            ".claude",
            ".cursor",
            ".gemini",
            ".github",
        )
    }

    changed = set(run(
        ["git", "diff", "--name-only"],
        root,
    ).splitlines())

    restore = sorted(changed & generated)

    if restore:
        run(["git", "restore", "--", *restore], root)
        print(
            f"  🧹 Restored {len(restore)} generated files",
            flush=True,
        )

    if "pnpm-workspace.yaml" in changed:
        diff = run(
            ["git", "diff", "--", "pnpm-workspace.yaml"],
            root,
        )
        print(
            "  🔍 Workspace configuration diff:\n" + diff,
            flush=True,
        )


AUDIT_EXCLUDED_REPOSITORIES = frozenset({
    "rodkisten/userscripts-cf",
})


def audit_enabled(repository):
    return repository.lower() not in AUDIT_EXCLUDED_REPOSITORIES


def validate(root, repository=""):
    scripts = json.loads(
        (root / "package.json").read_text()
    ).get("scripts", {})

    if "typecheck" not in scripts:
        raise RuntimeError("Missing typecheck")

    enabled = audit_enabled(repository)
    executed = set()

    if not enabled:
        print(
            f"  Audit excluded: {repository}; "
            "preserving native project gates",
            flush=True,
        )

    for name in (
        "lint:ox",
        "lint",
        "format:check",
        "format:ox:check",
        "typecheck",
        "test",
        "test:docs",
        "test:utils",
        "test:types",
        "build",
        "verify",
    ):
        command = scripts.get(name)

        if not command or command in executed:
            continue

        if not enabled and (
            name == "lint:ox"
            or "rod-standards lint" in command
            or "rod-standards audit" in command
        ):
            print(f"  Audit skipped: {name}", flush=True)
            continue

        print(f"  Gate: {name}", flush=True)
        run(["pnpm", "run", name], root)
        executed.add(command)


def changed_files(root):
    def paths(*args):
        result = subprocess.run(
            ["git", *args],
            cwd=root,
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )

        return {
            os.fsdecode(path)
            for path in result.stdout.split(b"\x00")
            if path
        }

    return (
        paths("diff", "--name-only", "-z", "HEAD")
        | paths("ls-files", "--others", "--exclude-standard", "-z")
    )



def distribution_worktree_root():
    root = (
        Path.home()
        / ".cache"
        / "code-standards"
        / "worktrees"
    )

    root.mkdir(parents=True, exist_ok=True)

    store = Path(
        run(["pnpm", "store", "path"])
    ).resolve()

    if not store.is_dir():
        raise RuntimeError(
            f"pnpm store unavailable: {store}"
        )

    if root.stat().st_dev != store.stat().st_dev:
        raise RuntimeError(
            "Distribution worktrees and pnpm store "
            "must share a filesystem"
        )

    return root


def distribute(repo, version, apply, validate_only=False):
    print(f"\n=== 📦 {repo.name} ===", flush=True)

    head = run(["git", "rev-parse", "origin/main"], repo)

    with tempfile.TemporaryDirectory(
        prefix=f"standards-{repo.name}-",
        dir=distribution_worktree_root(),
    ) as directory:
        root = Path(directory) / "checkout"

        run(
            ["git", "worktree", "add", "--detach", str(root), head],
            repo,
        )

        try:
            consumers = list(manifests(root))

            if not consumers:
                return "skipped"

            for path, section, previous in consumers:
                print(
                    f"  {path.relative_to(root)}: {previous} → main",
                    flush=True,
                )

            if not apply and not validate_only:
                return "planned"

            if not (root / "pnpm-lock.yaml").exists():
                raise RuntimeError("Unsupported package manager")

            repository = canonical_remote(
                run(["git", "remote", "get-url", "origin"], repo)
            )

            comparison_enabled = (
                audit_enabled(repository)
                and differential_eligible(root)
            )

            comparison_allowed = {
                str(path.relative_to(root))
                for path, _, _ in consumers
            }

            comparison_allowed.update({
                "pnpm-lock.yaml",
                "pnpm-workspace.yaml",
            })

            before_report = None
            before_digest = None

            if comparison_enabled:
                print(
                    "  🔬 Collecting original lint evidence",
                    flush=True,
                )

                run(
                    ["pnpm", "install", "--frozen-lockfile"],
                    root,
                )

                restore_generated_files(root)

                before_digest = source_digest(
                    root,
                    comparison_allowed,
                )

                before_report = collect_differential(root)


            for path, section, previous in consumers:
                data = json.loads(path.read_text())
                data[section][PACKAGE] = version

                path.write_text(
                    json.dumps(data, indent=2, ensure_ascii=False) + "\n"
                )

            configure_release_age(root)

            print(f"  📦 Resolving exact version {version}", flush=True)

            run(
                [
                    "pnpm", "install",
                    "--lockfile-only",
                    "--no-frozen-lockfile",
                ],
                root,
            )

            for path, section, previous in consumers:
                data = json.loads(path.read_text())
                data[section][PACKAGE] = "main"

                path.write_text(
                    json.dumps(data, indent=2, ensure_ascii=False) + "\n"
                )

            print("  🔒 Synchronizing main specifier", flush=True)

            run(
                [
                    "pnpm", "install",
                    "--lockfile-only",
                    "--no-frozen-lockfile",
                ],
                root,
            )

            run(["pnpm", "install", "--frozen-lockfile"], root)

            for path, section, previous in consumers:
                data = json.loads(path.read_text())

                if data[section][PACKAGE] != "main":
                    raise RuntimeError(
                        f"Unexpected dependency specifier: {path}"
                    )

                installed = path.parent / "node_modules" / PACKAGE / "package.json"

                if not installed.exists():
                    raise RuntimeError(f"Package not installed: {path}")

                resolved = json.loads(installed.read_text())["version"]

                if resolved != version:
                    raise RuntimeError(
                        f"Expected {version}, resolved {resolved}"
                    )

            restore_generated_files(root)

            allowed = {
                str(path.relative_to(root))
                for path, _, _ in consumers
            }

            allowed.add("pnpm-lock.yaml")

            if configure_release_age(root):
                allowed.add("pnpm-workspace.yaml")

            changed = changed_files(root)

            if not changed:
                return "up-to-date"

            unexpected = {f for f in changed - allowed if not f.lower().endswith('.svg')}

            if unexpected:
                raise RuntimeError(
                    f"Unexpected changes: {sorted(unexpected)}"
                )

            print("  🧪 VPS validation", flush=True)

            if before_report is not None:
                print(
                    "  🔬 Collecting updated lint evidence",
                    flush=True,
                )

                after_digest = source_digest(
                    root,
                    comparison_allowed,
                )

                after_report = collect_differential(root)

                comparison = compare_snapshots(
                    before_report,
                    after_report,
                    before_digest,
                    after_digest,
                )

                evidence = persist_differential(
                    STATE,
                    repository,
                    head,
                    comparison,
                )

                print(
                    "  " + summarize_differential(comparison),
                    flush=True,
                )

                print(
                    f"  Evidence: {evidence}",
                    flush=True,
                )

                if not comparison["ok"]:
                    raise RuntimeError(
                        "Differential lint introduced "
                        f"{len(comparison['introduced'])} errors"
                    )

            if comparison_enabled:
                ratchet = validate_distribution_ratchet(root, head)
                print(
                    "Ratchet: PASS "
                    f"(base={ratchet['base'][:12]}, "
                    f"regressions={ratchet['regressions']})"
                )

            validate(root, repository)
            configure_release_age(root)
            restore_generated_files(root)

            run(["git", "diff", "--check"], root)

            changed = changed_files(root)

            unexpected = {f for f in changed - allowed if not f.lower().endswith('.svg')}

            if unexpected:
                raise RuntimeError(
                    f"Validation modified files: {sorted(unexpected)}"
                )

            run(["git", "fetch", "origin", "main"], repo)

            latest = run(
                ["git", "rev-parse", "origin/main"],
                repo,
            )

            if latest != head:
                raise RuntimeError("Main advanced during validation")

            if validate_only:
                print("  ✓ Validation passed; no publication", flush=True)
                return "validated"

            staged = sorted(changed & allowed)

            if not staged:
                return "up-to-date"

            run(["git", "add", "--", *staged], root)

            run([
                "git", "commit",
                "-m", f"chore(standards): sync main to {version} [deploy]",
                "-m", (
                    "Co-authored-by: Rodolfo da Costa Clemente "
                    "<rodolfocostaclemente@gmail.com>"
                ),
            ], root)

            run(["git", "push", "origin", "HEAD:main"], root)

            sha = run(["git", "rev-parse", "HEAD"], root)

            print(
                f"https://github.com/rodkisten/{repo.name}/commit/{sha}",
                flush=True,
            )

            return "published"

        finally:
            run(
                ["git", "worktree", "remove", "--force", str(root)],
                repo,
            )


def write_report(version, args, results, complete=False):
    report = {
        "version": version,
        "apply": args.apply,
        "validateOnly": args.validate_only,
        "complete": complete,
        "results": results,
    }

    with tempfile.NamedTemporaryFile(
        mode="w",
        dir=STATE,
        prefix="report-",
        suffix=".json",
        delete=False,
    ) as output:
        json.dump(report, output, indent=2)
        output.write("\n")
        temporary = Path(output.name)

    try:
        os.replace(temporary, STATE / "latest.json")
    finally:
        temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--apply", action="store_true")
    mode.add_argument("--validate-only", action="store_true")
    parser.add_argument("--repo", action="append")
    parser.add_argument(
        "--root",
        type=Path,
        default=Path.home() / "code",
    )
    args = parser.parse_args()

    npm = ["npm"]

    node = os.environ.get("ROD_NODE")
    npm_cli = os.environ.get("ROD_NPM_CLI")

    if node and npm_cli:
        npm = [node, npm_cli]

    version = run([
        *npm, "view", f"{PACKAGE}@main",
        "version", f"--registry={REGISTRY}",
    ])

    print(f"🧬 Code Standards main → {version}", flush=True)

    results = []
    write_report(version, args, results)

    for repo in discover(args.root):
        if args.repo and repo.name not in args.repo:
            continue

        try:
            status = distribute(repo, version, args.apply, args.validate_only)
            results.append({"repo": repo.name, "status": status})

        except Exception as error:
            print(f"❌ {repo.name}: {error}", flush=True)

            results.append({
                "repo": repo.name,
                "status": "failed",
                "error": str(error),
            })

        finally:
            write_report(version, args, results)

    write_report(version, args, results, complete=True)

    print("\n=== 📊 DISTRIBUTION SUMMARY ===")

    for result in results:
        print(f"{result['repo']:25} {result['status']}")

    return int(any(
        result["status"] == "failed"
        for result in results
    ))


if __name__ == "__main__":
    raise SystemExit(main())
