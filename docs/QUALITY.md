# Code quality

Run after the consuming repository's normal checkout and dependency installation. Node 20+ is required; use Node 24 in CI.

```yaml
- uses: rodkisten/github/check-quality@main
  with:
    paths: apps,packages
    fail-on-findings: 'false'
```

The standalone check-duplicates and check-architecture actions share the same engine. Set paths to comma-separated directories. Supply duplicates-config or architecture-config to replace the central defaults. The report output points to a JSON file with native tool reports and execution errors. Upload it as an artifact if needed. Findings are report-only by default; execution errors always fail. Set fail-on-findings to true to enforce duplicate and error-level architecture findings. Tools are installed on demand through npm exec with exact versions, without modifying the consuming project's manifest. Use `baseline` to load a previous report and enforce only new findings. Default architecture checks use pnpm itself to discover workspace members, including nested and custom paths. Relative imports crossing workspace boundaries are rejected. Named workspace imports must target the package root or a declared public exports subpath; packages without exports may only be imported by their root name. pnpm must be available when pnpm-workspace.yaml exists. Custom architecture configurations opt out of these extra rules. The default policy also audits .github/workflows for direct actions/setup-node and pnpm/action-setup usage, recommending centralized setup actions instead. Checkout remains permitted.
