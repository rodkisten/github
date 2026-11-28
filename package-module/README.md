# Package module

Run after the federation and standalone builds. Inputs: module slug, remote name, HTTPS origin, SHA, source and destination directories (existing workspace paths), exposes JSON array. Produces modules/<slug>/<sha>/ and rod-module.json. Does not deploy, retain older assets or install dependencies.
