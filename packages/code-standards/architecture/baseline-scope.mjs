import { relative, resolve } from 'node:path';

export function createScope(paths, scanners) {
  return {
    paths: [...new Set(paths.map(path =>
      relative(process.cwd(), resolve(path))
        .replaceAll('\\', '/') || '.'
    ))].sort(),

    scanners: [...new Set(scanners)].sort(),

    policyVersion: 1,
  };
}

export function validateScope(scope) {
  if (
    !scope ||
    scope.policyVersion !== 1 ||
    !Array.isArray(scope.paths) ||
    !scope.paths.length ||
    !Array.isArray(scope.scanners) ||
    !scope.scanners.length ||
    [...scope.paths, ...scope.scanners].some(
      value => typeof value !== 'string' || !value
    )
  ) {
    throw new Error('Invalid baseline scope');
  }
}

export function assertCompatibleScope(report, baseline) {
  if (baseline.schemaVersion === 1) {
    if (!report.scope) return;

    if (
      report.scope.scanners.length === 1 &&
      report.scope.scanners[0] === 'ast' &&
      report.scope.paths.length === 1 &&
      report.scope.paths[0] === '.'
    ) return;

    throw new Error(
      'Legacy baseline requires a full repository AST audit',
    );
  }

  validateScope(baseline.scope);
  validateScope(report.scope);

  const canonical = scope => JSON.stringify([
    [...scope.paths].sort(),
    [...scope.scanners].sort(),
    scope.policyVersion,
  ]);

  if (canonical(report.scope) !== canonical(baseline.scope)) {
    throw new Error(
      'Baseline scope mismatch: use the original paths and scanners',
    );
  }
}
