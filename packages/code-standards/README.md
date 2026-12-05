# Rod Code Standards

Shared Oxlint and Oxfmt presets. Initial policy: 300 nonblank/noncomment lines per file, 60 per function (150 in the React preset), complexity 10, nesting 4, no explicit any. React preset also prohibits multiple components per file.

Presets: base (shared policy), react (UI), node (server and CLI), worker (web workers and Cloudflare), library (portable TypeScript). Worker-specific bindings still require the consumer's TypeScript types.

Use immutable package versions. Until publishing is configured, test the JSON files directly with the installed CLI. Consumer adapters and release integration are intentionally deferred until CLI compatibility is verified. Generated files and fixtures are excluded from the base lint policy. Circular dependencies and public-component-specific limits require separate architecture checks. Do not enable across existing repositories before measuring violations.
