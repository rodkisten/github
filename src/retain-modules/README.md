# Retain modules

Archive each current module with artifact name `<module>-<lane>-module-<sha>` and archive root `<module>/<sha>/`. Run retention after packaging and before deploying. Requires GitHub CLI and actions: read. Defaults to two prior versions, maximum five. Keeps the current discovery unchanged. Does not deploy or switch discovery for rollback.
