const categories = {
  files: 'unused-file',
  dependencies: 'unused-dependency',
  devDependencies: 'unused-dev-dependency',
  optionalPeerDependencies: 'unused-optional-peer',
  unlisted: 'undeclared-dependency',
  unresolved: 'unresolved-import',
  binaries: 'unlisted-binary',
  exports: 'unused-export',
  nsExports: 'unused-namespace-export',
  types: 'unused-type',
  nsTypes: 'unused-namespace-type',
  enumMembers: 'unused-enum-member',
  namespaceMembers: 'unused-namespace-member',
  duplicates: 'duplicate-export',
  subpaths: 'unused-subpath',
  catalog: 'unused-catalog-entry',
  catalogReferences: 'invalid-catalog-reference',
};

export function normalizeKnip(report) {
  if (!Array.isArray(report?.issues)) {
    throw new Error('Invalid Knip report');
  }

  const violations = [];

  for (const entry of report.issues) {
    if (typeof entry.file !== 'string' || !entry.file) {
      throw new Error('Invalid Knip issue file');
    }

    for (const [category, issues] of Object.entries(entry)) {
      if (category === 'file') continue;

      if (!Array.isArray(issues)) {
        throw new Error(`Invalid Knip category: ${category}`);
      }

      if (!issues.length) continue;

      const kind = categories[category];

      if (!kind) {
        throw new Error(`Unsupported Knip category: ${category}`);
      }

      for (const issue of issues) {
        const name =
          typeof issue === 'string'
            ? issue
            : issue?.name ?? (
                category === 'files'
                  ? entry.file
                  : undefined
              );

        if (typeof name !== 'string' || !name) {
          throw new Error(`Invalid Knip issue: ${category}`);
        }

        violations.push({
          rule: `knip/${kind}`,
          severity: 'error',
          file: entry.file.replaceAll('\\', '/'),
          kind,
          name,
          line: issue?.line ?? 1,
          column: issue?.col ?? 1,
          message: `${kind}: ${name}`,
        });
      }
    }
  }

  return violations;
}
