import { relative, resolve } from 'node:path';

function normalizePath(file, root) {
  if (typeof file !== 'string' || !file) {
    throw new Error('Invalid diagnostic file');
  }

  return relative(root, resolve(root, file))
    .replaceAll('\\', '/');
}

export function normalizeDependencies(report, root = process.cwd()) {
  if (!Array.isArray(report?.summary?.violations)) {
    throw new Error('Invalid dependency-cruiser report');
  }

  return report.summary.violations
    .filter(item => item.rule?.severity === 'error')
    .map(item => {
      const from = normalizePath(item.from, root);
      const rule = item.rule.name;
      const workflow = from.startsWith('.github/workflows/');
      const to = workflow
        ? item.to
        : normalizePath(item.to, root);

      const cycle = (item.cycle ?? [])
        .map(entry =>
          typeof entry === 'string' ? entry : entry.name
        )
        .filter(Boolean);

      const chain = cycle.length
        ? [from, ...cycle]
        : [from, to];

      return {
        rule: `${workflow ? 'workflow' : 'dependency'}/${rule}`,
        severity: 'error',
        file: from,
        line: 1,
        column: 1,
        kind: workflow ? 'workflow' : 'dependency',
        name: to,
        count: 1,
        relatedFiles: workflow ? [] : [to],
        chain,
        message: `${rule}: ${chain.join(' → ')}`,
        suggestion: workflow
          ? 'Reuse the corresponding centralized action from rodkisten/github'
          : rule === 'no-circular'
          ? 'Extract shared responsibilities into an independent module'
          : 'Review the dependency boundary and module resolution',
      };
    });
}

export function normalizeDuplicates(report, root = process.cwd()) {
  if (!Array.isArray(report?.duplicates)) {
    throw new Error('Invalid jscpd report');
  }

  return report.duplicates.map(item => {
    const files = [
      {
        file: normalizePath(item.firstFile.name, root),
        line: item.firstFile.start,
      },
      {
        file: normalizePath(item.secondFile.name, root),
        line: item.secondFile.start,
      },
    ].sort((a, b) =>
      a.file.localeCompare(b.file) || a.line - b.line
    );

    const [first, second] = files;

    return {
      rule: 'architecture/duplicate-code',
      severity: 'error',
      file: first.file,
      line: first.line,
      column: 1,
      kind: 'duplication',
      name: second.file,
      lines: item.lines,
      tokens: item.tokens,
      relatedFiles: [second.file],
      relatedLocations: [second],
      message: `${item.lines} duplicated lines with ${second.file}:${second.line}`,
      suggestion: 'Extract the shared implementation into a reusable module',
    };
  });
}
