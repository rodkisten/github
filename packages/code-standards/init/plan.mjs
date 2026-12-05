import { detectPreset } from './detect.mjs';

export function createPlan(manifest, options = {}) {
  const preset = options.preset ?? detectPreset(manifest);

  if (!['base', 'react', 'node', 'worker', 'library', 'browser'].includes(preset)) {
    throw new Error(`Unknown preset: ${preset}`);
  }

  const scripts = {
    'quality:check': 'rod-standards . --full',
    'quality:report': 'rod-standards . --full --report-only',
    'quality:baseline': 'rod-standards . --full --write-baseline .rod-baseline.json',
    'quality:tighten': 'rod-standards . --full --update-baseline .rod-baseline.json',
    'lint:ox': 'rod-standards lint',
    'format:ox': 'rod-standards format -c .oxfmtrc.json',
    'format:ox:check': 'rod-standards format -c .oxfmtrc.json --check',
  };

  return {
    preset,
    scripts,
    files: {
      '.oxlintrc.json': {
        extends: [
          `./node_modules/@rodkisten/code-standards/oxlint/${preset}.json`,
        ],
      },
    },
  };
}
