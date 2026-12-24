import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

function git(root, args, accepted = [0]) {
  const result = spawnSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      GIT_PAGER: "cat",
    },
  });

  if (result.error) throw result.error;

  if (
    result.signal ||
    !accepted.includes(result.status)
  ) {
    throw new Error(
      `Git reference validation failed: ${args[0]}`,
    );
  }

  return result;
}

function commit(root, ref) {
  const value = git(root, [
    "rev-parse",
    "--verify",
    "--end-of-options",
    `${ref}^{commit}`,
  ]).stdout.trim();

  if (!/^[a-f0-9]{40,64}$/.test(value)) {
    throw new Error("Invalid Git commit identity");
  }

  return value;
}

export function resolveComplexityReference(
  root,
  ref,
) {
  if (
    typeof ref !== "string" ||
    !ref.trim() ||
    ref.startsWith("-") ||
    /[\r\n\0]/.test(ref)
  ) {
    throw new Error("Invalid complexity reference");
  }

  const repository = resolve(
    git(root, [
      "rev-parse",
      "--show-toplevel",
    ]).stdout.trim(),
  );

  const head = commit(repository, "HEAD");
  const base = commit(repository, ref);

  const ancestry = git(
    repository,
    [
      "merge-base",
      "--is-ancestor",
      base,
      head,
    ],
    [0, 1],
  );

  if (ancestry.status !== 0) {
    throw new Error(
      "Complexity reference must be an ancestor of HEAD",
    );
  }

  return {
    repository,
    head,
    base,
  };
}

export function readReferenceSource(
  reference,
  filename,
) {
  if (
    typeof filename !== "string" ||
    !filename ||
    filename.startsWith("/") ||
    filename.includes("\\") ||
    filename.includes("\0") ||
    filename.split("/").some(
      (part) =>
        part === ".." ||
        part === "." ||
        part === "",
    )
  ) {
    throw new Error("Invalid reference source path");
  }

  if (
    !/^[a-f0-9]{40,64}$/.test(reference.base)
  ) {
    throw new Error("Invalid reference commit");
  }

  const object = `${reference.base}:${filename}`;

  const result = git(
    reference.repository,
    ["cat-file", "-t", object],
    [0, 128],
  );

  if (result.status === 128) {
    return null;
  }

  if (result.stdout.trim() !== "blob") {
    throw new Error("Reference source is not a blob");
  }

  return git(reference.repository, [
    "cat-file",
    "blob",
    object,
  ]).stdout;
}
