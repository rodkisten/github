export function detectPreset(manifest) {
  const dependencies = {
    ...manifest.dependencies,
    ...manifest.devDependencies,
    ...manifest.peerDependencies,
  };

  if (dependencies.react || dependencies.next) {
    return 'react';
  }

  if (
    dependencies.wrangler ||
    dependencies['@cloudflare/workers-types']
  ) {
    return 'worker';
  }

  if (
    dependencies['@types/node'] ||
    manifest.engines?.node
  ) {
    return 'node';
  }

  return 'base';
}
