# Package module

Run after federation and standalone builds. Inputs: module slug, remote name, HTTPS origin, SHA, source and destination directories, exposes JSON array. Produces modules/<slug>/<sha>/ and rod-module.json, including a copy of discovery inside the immutable module. Discovery includes id/gitSha/entry and name/sha/manifest aliases. Additional host-specific metadata may still be required. Does not deploy or retain older assets.

### Discovery metadata

Pass `metadata` as a JSON object to include `schemaVersion`, `contractMajor`, `version`, `standaloneUrl`, and `capabilities`. Identity and entry fields remain controlled by the action. Existing consumers can omit this input.

Set `cloudflare-headers: 'true'` to append a managed cache/CORS block to `_headers` without replacing unrelated rules. Repeated packaging replaces only the managed block. Existing consumers remain unchanged by default.
