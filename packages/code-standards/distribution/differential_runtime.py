"""Collect differential lint evidence without changing project baselines."""

import hashlib
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

from differential import compare_reports, validate_report


OSC = re.compile(
    r"\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)"
)

CSI = re.compile(
    r"\x1b\[[0-?]*[ -/]*[@-~]"
)


def clean_output(value):
    return CSI.sub("", OSC.sub("", value)).strip()


def execute(args, root, accepted=(0,)):
    result = subprocess.run(
        args,
        cwd=root,
        env={
            **os.environ,
            "CI": "true",
            "NO_COLOR": "1",
            "GIT_PAGER": "cat",
        },
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )

    if result.returncode not in accepted:
        raise RuntimeError(
            f"{args[:4]}: exit {result.returncode}\n"
            + result.stderr[-3000:]
            + result.stdout[-3000:]
        )

    return clean_output(result.stdout)


def source_digest(root, allowed):
    output = subprocess.check_output(
        ["git", "ls-files", "-z"],
        cwd=root,
    )

    digest = hashlib.sha256()

    for raw in sorted(set(output.split(b"\0"))):
        if not raw:
            continue

        name = os.fsdecode(raw)

        if name in allowed:
            continue

        path = root / name

        digest.update(raw)
        digest.update(b"\0")

        if path.is_symlink():
            digest.update(b"symlink\0")
            digest.update(
                os.fsencode(os.readlink(path))
            )
        elif path.is_file():
            digest.update(b"file\0")

            with path.open("rb") as source:
                for chunk in iter(
                    lambda: source.read(1024 * 1024),
                    b"",
                ):
                    digest.update(chunk)
        elif not path.exists():
            digest.update(b"missing")
        else:
            raise RuntimeError(
                f"Unsupported tracked path: {name}"
            )

        digest.update(b"\0")

    return digest.hexdigest()


def eligible(root):
    scripts = json.loads(
        (root / "package.json").read_text()
    ).get("scripts", {})

    return any(
        scripts.get(name) == "rod-standards lint"
        for name in ("lint:ox", "lint")
    )


def collect(root):
    package = (
        root
        / "node_modules"
        / "@rodkisten"
        / "code-standards"
        / "package.json"
    )

    if not package.is_file():
        raise RuntimeError(
            "Root Code Standards package unavailable"
        )

    version = json.loads(
        package.read_text()
    )["version"]

    binary_version = execute(
        [
            "pnpm",
            "exec",
            "rod-standards",
            "lint",
            "--version",
        ],
        root,
    )

    output = execute(
        [
            "pnpm",
            "exec",
            "rod-standards",
            "lint",
            "--full",
            "--json",
        ],
        root,
        accepted=(0, 1),
    )

    report = json.loads(output)

    validate_report(report)

    return {
        "packageVersion": version,
        "oxlintVersion": binary_version,
        "report": report,
    }


def compare_snapshots(
    before,
    after,
    before_digest,
    after_digest,
):
    if before_digest != after_digest:
        raise RuntimeError(
            "Source changed during differential analysis"
        )

    result = compare_reports(
        before["report"],
        after["report"],
    )

    return {
        **result,
        "sourceDigest": before_digest,
        "previousVersion": before["packageVersion"],
        "targetVersion": after["packageVersion"],
        "previousOxlint": before["oxlintVersion"],
        "targetOxlint": after["oxlintVersion"],
    }


def persist(state, repository, head, result):
    directory = state / "differential"
    directory.mkdir(parents=True, exist_ok=True)

    name = repository.replace("/", "--")

    destination = directory / f"{name}-{head}.json"

    with tempfile.NamedTemporaryFile(
        mode="w",
        dir=directory,
        prefix="report-",
        delete=False,
    ) as output:
        temporary = Path(output.name)

        json.dump(
            {
                "repository": repository,
                "head": head,
                **result,
            },
            output,
            indent=2,
        )

        output.write("\n")

    try:
        os.replace(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)

    return destination


def summarize(result):
    return (
        f"Differential: {result['before']} before · "
        f"{result['after']} after · "
        f"{result['known']} existing · "
        f"{result['resolved']} resolved · "
        f"{len(result['introduced'])} introduced"
    )
