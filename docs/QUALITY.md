# Code quality

Run after the consuming repository's normal checkout and dependency installation. Node 20+ is required; use Node 24 in CI.

```yaml
- uses: rodkisten/github/check-quality@main
  with:
    paths: apps,packages
    fail-on-findings: 'false'
```

The standalone check-duplicates and check-architecture actions share the same engine. Set paths to comma-separated directories. Supply duplicates-config or architecture-config to replace the central defaults. The report output points to a JSON file with native tool reports and execution errors. Upload it as an artifact if needed. Findings are report-only by default; execution errors always fail. Set fail-on-findings to true to enforce duplicate and error-level architecture findings. Tools are installed on demand through npm exec with exact versions, without modifying the consuming project's manifest. Use `baseline` to load a previous report and enforce only new findings. Default architecture rules also detect local dependencies crossing direct apps/ and packages/ workspace boundaries. Nested or custom workspace layouts require a custom configuration.
