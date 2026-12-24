# Code Standards distribution

Operational runbook · 2026-12-07

## Current flow

The publication workflow publishes an immutable package version and updates the `main` npm dist-tag, then dispatches `host-agent.yml` in `rodkisten/orb` with project `github`, recipe `standards-distribute`, mode `synced`. The VPS serializes distribution with flock. The parent workflow currently confirms dispatch, not downstream completion.

The distributor discovers local Git checkouts under `~/code`, fetches origin/main, identifies tracked package manifests consuming `@rodkisten/code-standards`, and deduplicates remote identities. Remote repositories without a local checkout are not discovered. Each consumer is processed in a temporary detached worktree; existing working directories are preserved.

It resolves the exact published version, restores the `main` dependency specifier, regenerates the pnpm lockfile, checks frozen installation and verifies installed versions. Only consumer manifests, pnpm-lock.yaml and the internal release-age exception in pnpm-workspace.yaml may be committed. Generated agent skills .gitignore changes are restored; SVG changes are excluded from staging (not globally ignored). Unexpected other changes fail validation. The remote main head is checked again before a non-force push.

## Validation policy

Balanced structural warnings are advisory. Nonzero lint
exit codes are blocking, including execution errors and
correctness violations. The canonical lint:ox script is
preferred when available.

A root typecheck is mandatory. Formatting checks, tests,
build and verify run when defined. Verify cannot replace
the mandatory typecheck.

Dependency resolution uses lockfile-only operations
followed by one frozen installation. Installed package
versions must match the published version.

Progress is persisted atomically after each consumer.
An incomplete report has complete=false.

## Operator commands

From the central repository on the VPS:

```sh
python3 packages/code-standards/distribution/distribute.py
python3 packages/code-standards/distribution/distribute.py --validate-only --repo jardim --repo userscripts-cf
python3 packages/code-standards/distribution/distribute.py --apply
```

Default mode plans only. Validate-only installs and validates without pushing. Apply publishes validated changes. Repeat --repo to select local checkout names. Use the serialized Host Agent recipe for normal production runs; avoid concurrent manual apply operations.

```sh
gh workflow run host-agent.yml -R rodkisten/orb --ref main -f project=github -f recipe=standards-distribute -f mode=synced
gh run list -R rodkisten/orb -w host-agent.yml -L 5
cat ~/.local/state/code-standards/distribution/latest.json
```

Check the exact downstream run to completion. A partial failure returns nonzero but does not undo successful consumer pushes. Retry failed consumers after correcting the cause. Never force-push or reset a consumer's main branch.

## Authentication and recovery

The host agent requires the registered github project, Git write access to consumers and GitHub Packages read access. A temporary systemd user-service EnvironmentFile supplies NODE_AUTH_TOKEN on the current VPS. Keep credentials private and files mode 0600; do not print token values. Replace service-wide credentials with scoped per-job secrets when available. For E401/E403 verify registry access in the service execution context, not just an interactive shell. For missing project errors verify the host-agent project registry and restart the user service after configuration changes.

## Validation evidence

Version 0.8.1: Orb, Shell and Uai were published in the earlier distribution attempt; Jardim and Userscripts subsequently passed validate-only. Jardim reported 105 new lint violations (advisory), and its separate functional run passed 157 tests across 54 files. Consumer deploy completion is not established by these results.

## Pending work

- Always run safe Oxlint autofix and Oxfmt in an isolated, separately reviewed source-change operation; never enable dangerous fixes automatically.
- Automatically bump immutable package versions when packed content changes; avoid bumps for distribution-only changes.
- Correlate parent and downstream workflow runs and wait for terminal results.
- Discover all eligible remote consumers, not only local checkouts.
- Add regression tests for SVG exclusion, validation policy, concurrency and partial failures; handle SVG-only changes without an empty commit.
- Enforce the verify/typecheck contract and distinguish lint violations from execution errors.
- Scope registry credentials to distribution jobs.

## Repository audit exclusions

`rodkisten/userscripts-cf` is excluded from centralized
lint audits during standards distribution.

Its native lint, formatting, typecheck, test, build,
and verification scripts remain enabled.

Dependency distribution and audit eligibility are
independent policies. Exclusion must not modify
project baselines or disable functional validation.

## Differential lint status

The differential comparator is experimental and covered
by unit tests. It is not used to bypass native project
gates during distribution.

Existing committed lint baselines remain supported.
Distribution does not create or expand consumer baselines.

The userscripts-cf repository is excluded from central
lint auditing by canonical repository identity. Native
functional project gates remain mandatory.

## Worktree storage

Distribution uses isolated temporary worktrees under
`~/.cache/code-standards/worktrees`, not `/tmp`.

The worktree filesystem must match the pnpm store filesystem.
This allows content-addressable package reuse and avoids
duplicating the store on a temporary filesystem.

The distributor fails explicitly when this storage
contract cannot be satisfied.

### Differential rollout evidence

For repositories using the exact `rod-standards lint` wrapper,
distribution compares full diagnostics before and after the
package update.

Both analyses run in the same detached checkout. Tracked source
content must remain unchanged, except for the explicitly permitted
dependency manifests and workspace lock/configuration files.

Evidence includes the original and target package versions,
Oxlint versions, source digest, existing diagnostics, resolved
diagnostics and introduced errors.

Introduced errors block distribution. Existing diagnostics remain
subject to the project's normal lint and validation gates.

No baseline is created, expanded or rewritten automatically.

Repositories excluded from centralized auditing do not execute
the differential scanner. Native project gates remain active.

Reports are persisted under:

`~/.local/state/code-standards/distribution/differential/`

## Complexity ratchet design

The standard cyclomatic complexity budget is 20.

An existing function may retain or reduce its previous
complexity. A new function must respect the standard budget.
An increase above both the standard budget and the previous
complexity is a regression.

Complexity improvements in one function cannot compensate
regressions in another function.

The comparison engine requires unique structural function
identities. Ambiguous identities fail closed. Unmatched
identities are treated as new functions.

The reference inventory must be derived from a trusted Git
revision, using the same parser, configuration and complexity
semantics as the candidate inventory.

The comparison engine alone does not authorize a lint bypass,
baseline rewrite or consumer publication.

Runtime integration and native Oxlint parity are required
before the ratchet can participate in a production gate.

### Native complexity inventory

Complexity values originate from native Oxlint diagnostics.
The Oxc parser supplies structural identities and source spans.

UTF-8 diagnostic offsets are converted into JavaScript
UTF-16 source offsets before matching function spans.

Named functions, bindings and class methods can participate
in structural comparisons when their identities are unique.

Anonymous, ambiguous or unmatched diagnostics remain
unresolved and must not be silently accepted.

The inventory is not yet a production lint exemption.
The CLI and CI must validate trusted reference revisions
before applying ratchet decisions.

### Reference comparison contract

Resolve the comparison reference to an immutable Git commit
and require it to be an ancestor of the candidate HEAD.

Reference sources are read from Git objects rather than
the candidate working directory.

Both native diagnostic snapshots must originate from the
same Oxlint version and effective complexity policy.

The report comparator handles complexity diagnostics only.
All other lint diagnostics remain subject to existing gates.

The caller must establish the trusted reference and compute
the policy digest from the effective configuration. Matching
caller-provided metadata alone does not establish trust.

Unresolved current complexity diagnostics remain blocking.
No baseline mutation or production lint exemption is
introduced by this comparison layer.

### Native comparison runtime

The runtime compares changed source files against an
immutable Git reference using native Oxlint scans.

Both snapshots use an isolated complexity-only policy
and the same installed Oxlint executable.

New, modified, deleted and untracked source files
participate in the comparison. Test and generated
sources retain the standard exemptions.

This runtime is supplemental. It does not yet replace
the effective project lint policy, consume production
diagnostics or authorize baseline growth.

CI integration must establish the trusted base revision
and reconcile the effective project configuration before
using the runtime to accept existing complexity debt.

### Supplemental distribution ratchet

Eligible consumers execute the installed ratchet CLI
against the immutable checkout commit before ordinary
validation.

The ratchet report must match the expected base and HEAD,
standard complexity limit, schema and result contract.

This additional gate does not authorize suppression of
native lint diagnostics or differential regressions.

The userscripts-cf audit exclusion remains unchanged.
Existing native lint, format, typecheck, test and build
gates remain mandatory where configured.
