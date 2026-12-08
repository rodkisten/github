# 🌈 rodlog in GitHub Actions

## 🧭 Table of contents
- [🚀 Quick start](#-quick-start)
- [🎨 Output modes](#-output-modes)
- [🔐 Integrity and trust](#-integrity-and-trust)
- [🛠️ Troubleshooting](#️-troubleshooting)

## 🚀 Quick start

```yaml
steps:
  - uses: actions/checkout@v4
  - uses: rodkisten/github/src/setup-rodlog@main
  - run: rodlog exec --tool=typescript --mode=transform -- npm run typecheck
  - run: rodlog exec --mode=transform -- npm run build
```

The `@main` example requires a published major-version tag. During development use `./actions/setup-rodlog` after checking out the shared repository itself.

## Automatic integration

`console-run`, `node-ci` and `execute` automatically instrument streaming shell commands. Captured machine-readable output stays native. JavaScript executor helpers instrument child commands, not the JavaScript action protocol itself.

The shared runtime requests the current checksum list, verifies the binary, and reuses the digest-addressed runner tool cache. All integrated actions additionally restore and save the verified binary through the shared GitHub Actions cache client when available. Cache keys include platform, architecture and SHA-256. Set `RODLOG_REMOTE_CACHE: "0"` to disable remote caching without disabling Rodlog.

Set `RODLOG_DISABLED: "1"` in the workflow environment to disable automatic instrumentation. Installation or startup failures fall back to native execution; a nonzero child exit is never a reason to retry the command.

## 🎨 Output modes
- 🌈 `--mode=transform`: readable, structured terminal diagnostics, retaining command exit status.
- 🧩 `--output=github`: recognized GitHub annotations; **does not print all raw log lines**.
- 📋 `--output=jsonl`: machine-readable diagnostic stream.
- 🪵 `--mode=raw`: preserve original command output.

## 🔐 Integrity and trust
The setup action downloads a platform-specific binary and checks its SHA-256 against the published checksum list. This verifies consistency with the mirror, **not publisher authenticity** if the mirror itself is compromised. For stronger provenance, use immutable versioned artifacts, pinned checksums, and signed releases in the future.

## 🛠️ Troubleshooting
- 🌍 **Download 404:** check the rodlog publication workflow in `rodkisten/rodlog`.
- 🔐 **Checksum mismatch:** the unverified binary is rejected and native execution is used.
- 🧱 **Unsupported platform:** currently Linux and macOS, x64/arm64.
- 🎨 **Missing color:** GitHub log rendering may differ from a local interactive terminal.
- 🚦 **Build fails:** `rodlog exec` preserves the child command's exit code.
