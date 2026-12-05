export function detectPreset(manifest, context = {}) {
  const override = manifest.rodStandards?.preset;

  if (override !== undefined) {
    const allowed = [
      'base', 'react', 'worker',
      'node', 'browser', 'library',
    ];

    if (!allowed.includes(override)) {
      throw new Error(
        `Invalid rodStandards.preset: ${override}`,
      );
    }

    return override;
  }

  const dependencies = {
    ...manifest.dependencies,
    ...manifest.devDependencies,
    ...manifest.peerDependencies,
  };

  const scripts = Object.values(
    manifest.scripts ?? {},
  ).join('\n');

  const path = context.path ?? '';

  if (dependencies.react || dependencies.next) {
    return 'react';
  }

  if (
    context.workerConfig ||
    /\bwrangler\s+(dev|deploy)\b/.test(scripts)
  ) {
    return 'worker';
  }

  if (
    context.userscript ||
    dependencies['vite-plugin-monkey'] ||
    dependencies.dexie ||
    dependencies['@types/tampermonkey']
  ) {
    return 'browser';
  }

  if (
    dependencies['@types/node'] ||
    manifest.engines?.node
  ) {
    return 'node';
  }

  if (
    path.startsWith('packages/') ||
    manifest.exports ||
    manifest.types
  ) {
    return 'library';
  }

  return 'base';
}
