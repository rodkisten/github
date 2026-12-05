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
