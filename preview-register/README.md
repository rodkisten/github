# Preview register

Composite action for the Orb preview registry. Pilot supports same-repository RodSandbox pull requests only. Call with status building before deployment, ready after successful verification, failed on failure, removed after cleanup. Requires ORB_PREVIEW_TOKEN and Cloudflare Access service credentials. The registry must be deployed first. Do not expose secrets to fork workflows. A 409 indicates a stale or invalid transition; do not retry blindly. Same-run retries are currently limited by the registry lifecycle contract.
