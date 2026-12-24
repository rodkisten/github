# Rod Code Standards

Shared Oxlint and Oxfmt presets. Initial policy: 300 nonblank/noncomment lines per file, 60 per function (150 in the React preset), complexity 10, nesting 4, no explicit any. React preset also prohibits multiple components per file.

Presets: base (shared policy), react (UI), node (server and CLI), worker (web workers and Cloudflare), library (portable TypeScript). Worker-specific bindings still require the consumer's TypeScript types.

React 19 is the supported UI baseline: automatic JSX runtime, ref as a prop, strict hook ordering and exhaustive dependencies. Existing forwardRef and memo components remain supported. React Compiler-specific checks are not enabled by this preset yet.

Use immutable package versions. Until publishing is configured, test the JSON files directly with the installed CLI. Consumer adapters and release integration are intentionally deferred until CLI compatibility is verified. Generated files and fixtures are excluded from the base lint policy. Circular dependencies and public-component-specific limits require separate architecture checks. Do not enable across existing repositories before measuring violations.

## Standalone distribution

The package includes the canonical linting presets,
formatting configuration, architecture engine and
quality scanner implementation.

### Architecture checks

```sh
rod-standards src
rod-standards . --full
rod-standards . --full --json
```

### Existing technical debt

```sh
rod-standards . --full --write-baseline .rod-baseline.json
rod-standards . --full --baseline .rod-baseline.json
rod-standards . --full --update-baseline .rod-baseline.json
```

Baseline updates require a complete repository audit
using the same scanner configuration.

### Runtime requirements

- Node.js 24 or newer.
- npm for on-demand execution of pinned quality scanners.
- pnpm when auditing pnpm workspaces.
- Git for repository-aware source discovery.

The package does not require a checkout of the central
repository at runtime.

## Independent scanners and dependency graphs

```sh
rod-standards architecture
rod-standards duplicates
rod-standards cycles
rod-standards graph --format json
rod-standards graph --format mermaid
rod-standards graph --format svg > graph.svg
rod-standards graph --format html > graph.html
```

Graph exports use Dependency Cruiser and require no browser runtime or CDN.
SVG and HTML use a deterministic module-list layout with directed edges.
For large repositories, restrict the scan to a relevant directory.

## Unused code analysis

Knip is bundled with Code Standards and uses the consumer
repository's own configuration and framework plugins.

```sh
rod-standards unused
rod-standards unused --report-only
rod-standards unused --json
rod-standards . --full --unused
```

Create and enforce an independent unused-code baseline:

```sh
rod-standards unused --write-baseline .knip-baseline.json
rod-standards unused --baseline .knip-baseline.json
rod-standards unused --update-baseline .knip-baseline.json
```

Knip requires a repository-wide scan. Partial source scans
cannot reliably identify unused files or exports.

Existing architecture baselines remain compatible.
Adding `--unused` changes the scanner scope and requires
a baseline with the corresponding scope.

No automatic code removal is performed.
Circular dependency checks remain owned by Dependency Cruiser.

## Oxlint baseline

The lint baseline tracks existing errors without accepting
new violations. It is independent of the architecture baseline.

| Command                                | Purpose                 |
| -------------------------------------- | ----------------------- |
| `rod-standards lint`                   | Reject new errors       |
| `rod-standards lint --full`            | Audit without baseline  |
| `rod-standards lint --write-baseline`  | Create initial baseline |
| `rod-standards lint --update-baseline` | Remove resolved debt    |
| `rod-standards lint --json`            | Structured diagnostics  |

Commit `.oxlint-baseline.json` to version control.

Baseline creation refuses to overwrite existing debt.
Updates can only reduce existing entries.
Fingerprints include source snippets and occurrence counts,
rather than absolute line numbers.

Warnings remain informational. Invalid configuration,
syntax errors and execution failures cannot be accepted
as baseline debt.

Never generate a baseline automatically in CI.
Review baseline changes as part of code review.

Exit codes: 0 passed, 1 lint violations, 2 execution errors.

## Type-aware lint and autofix

| Command                                 | Behavior                      |
| --------------------------------------- | ----------------------------- |
| `rod-standards lint --type-aware`       | Semantic lint                 |
| `rod-standards lint --fix`              | Safe automatic fixes          |
| `rod-standards lint --type-aware --fix` | Semantic lint with safe fixes |
| `rod-standards lint --fix-suggestions`  | Suggested fixes               |
| `rod-standards lint --fix-dangerously`  | Potentially unsafe fixes      |

The native type-aware engine is bundled as a dependency.
Autofix never creates or updates the lint baseline.
Dangerous fixes require explicit opt-in.

### Baseline growth protection

Run both commands in CI:

    rod-standards lint --guard-baseline origin/main
    rod-standards lint

The guard compares fingerprint occurrence counts against
a trusted Git reference.

- Existing fingerprints may remain unchanged or decrease.
- New fingerprints and increased counts are rejected.
- Replacing old debt with new debt is rejected.
- Invalid references and malformed baselines fail closed.
- Initial baseline creation requires explicit approval.

Exit codes:

- 0: passed.
- 1: baseline growth detected.
- 2: execution or validation error.

Fetch the trusted comparison commit before running the guard.
Use the base commit SHA for pull requests and the previous
commit SHA for pushes.

The guard does not independently protect lint configuration,
workflow changes or tool version changes.

## Balanced quality policy

File and function size metrics are advisory. Cyclomatic complexity is enforced as an error.

| Metric                |    Budget |
| --------------------- | --------: |
| Ordinary function     | 150 lines |
| React component       | 250 lines |
| Source file           | 600 lines |
| Cyclomatic complexity |        20 |
| Nesting depth         |         6 |
| Function parameters   |         6 |
| Nested callbacks      |         4 |

Comments and blank lines do not consume line budgets.

Test and fixture size exemptions do not disable
correctness checks.

Architecture budget warnings remain visible in reports
and baseline comparisons without failing normal audits.

Baseline updates continue to reject growing debt.

Correctness, invalid syntax, component export policy,
dependency architecture and other blocking rules retain
their existing enforcement.

Do not globally promote advisory lint warnings to errors.

## Complexity ratchet CLI

Run the supplemental complexity regression gate:

    rod-standards lint --ratchet-ref origin/main
    rod-standards lint --ratchet-ref origin/main --json

Exit codes: 0 passed, 1 regression or unresolved
diagnostic, 2 execution or reference error.

The caller must provide a trusted base revision.
CI must use the protected previous revision rather
than a candidate reference selected by the change.

This command compares changed sources using the
isolated standard complexity policy. It does not
replace the effective project lint configuration,
modify baselines, or exempt native lint errors.

Run the ordinary lint and other project gates
independently.
