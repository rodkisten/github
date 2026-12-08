#!/usr/bin/env bash
set -euo pipefail
monotonic_ms() { awk '{printf "%.0f\n", $1 * 1000}' /proc/uptime; }
started="$(monotonic_ms)"
finish() {
  local status=$? elapsed
  elapsed=$(( $(monotonic_ms) - started ))
  printf 'duration-ms=%s\n' "$elapsed" >> "$GITHUB_OUTPUT"
  printf '### Universal executor\n\n- Manager: %s\n- Exit code: %s\n- Install and execution: %s ms\n' "$PM" "$status" "$elapsed" >> "$GITHUB_STEP_SUMMARY"
  exit "$status"
}
trap finish EXIT
run_logged() {
  if [[ "${RODLOG_DISABLED:-0}" != 1 ]] && command -v rodlog >/dev/null 2>&1 && rodlog exec --mode=transform -- /bin/sh -c 'exit 0' >/dev/null 2>&1; then
    rodlog exec --mode=transform -- "$@"
  else
    "$@"
  fi
}
token="$ROD_EXEC_TOKEN"
unset ROD_EXEC_TOKEN
case "$LANGUAGE" in bash|javascript) ;; *) echo "Invalid language" >&2; exit 1;; esac
case "$INSTALL" in auto|true|false) ;; *) echo "Invalid install mode" >&2; exit 1;; esac
if [[ "$PM" == yarn ]]; then
  run_logged npm install --global corepack
  corepack enable yarn
  if [[ -n "$PM_VERSION" ]]; then corepack prepare "yarn@$PM_VERSION" --activate; fi
elif [[ "$PM" == npm && -n "$PM_VERSION" ]]; then
  run_logged npm install --global "npm@$PM_VERSION"
fi
if [[ "$INSTALL" != false && "$PM" != none ]]; then
  args=()
  case "$PM" in
    npm) if [[ -n "$LOCKFILE" ]]; then args=(ci); else args=(install); fi ;;
    pnpm|bun) args=(install); if [[ -n "$LOCKFILE" ]]; then args+=(--frozen-lockfile); fi ;;
    yarn) args=(install); if [[ -n "$LOCKFILE" ]]; then
      version="$(yarn --version)"
      if [[ "$version" == 1.* ]]; then args+=(--frozen-lockfile); else args+=(--immutable); fi
    fi ;;
  esac
  while IFS= read -r arg; do [[ -z "$arg" ]] || args+=("$arg"); done <<< "$INSTALL_ARGS"
  run_logged "$PM" "${args[@]}"
fi
if [[ "$LANGUAGE" == javascript ]]; then
  ROD_EXEC_TOKEN="$token" node "$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)/dist/execute-js.js"
elif [[ -n "$FILE" ]]; then run_logged bash -e -o pipefail -- "$FILE"; else run_logged bash -e -o pipefail -c "$SCRIPT"; fi
