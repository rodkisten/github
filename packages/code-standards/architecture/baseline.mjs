import { readFile, writeFile } from 'node:fs/promises';

function fingerprint(item) {
  return JSON.stringify([
    item.rule,
    item.file,
    item.kind,
    item.name,
  ]);
}

function magnitude(item) {
  return item.lines ?? item.count ?? 1;
}

export function createBaseline(report) {
  if (report.errors.length) {
    throw new Error('Cannot baseline an incomplete audit');
  }

  return {
    schemaVersion: 1,
    violations: report.violations.map(item => ({
      fingerprint: fingerprint(item),
      magnitude: magnitude(item),
    })),
  };
}

export function compareBaseline(report, baseline) {
  if (
    baseline.schemaVersion !== 1 ||
    !Array.isArray(baseline.violations)
  ) {
    throw new Error('Invalid baseline schema');
  }

  const remaining = [...baseline.violations];
  const known = [];
  const introduced = [];

  const violations = [...report.violations]
    .sort((a, b) => magnitude(b) - magnitude(a));

  for (const item of violations) {
    const key = fingerprint(item);

    const candidates = remaining
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) =>
        entry.fingerprint === key &&
        entry.magnitude >= magnitude(item)
      )
      .sort((a, b) =>
        a.entry.magnitude - b.entry.magnitude
      );

    if (candidates.length === 0) {
      introduced.push(item);
      continue;
    }

    remaining.splice(candidates[0].index, 1);
    known.push(item);
  }

  return {
    known,
    introduced,
    resolved: remaining,
  };
}

export async function loadBaseline(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

export async function saveBaseline(path, report) {
  const baseline = createBaseline(report);

  await writeFile(
    path,
    JSON.stringify(baseline, null, 2) + '\n',
    { flag: 'wx' },
  );

  return baseline;
}

export async function tightenBaseline(path, report) {
  const previous = await loadBaseline(path);

  if (report.errors.length) {
    throw new Error('Cannot update baseline after an incomplete audit');
  }

  const comparison = compareBaseline(report, previous);

  if (comparison.introduced.length) {
    throw new Error(
      'Cannot update baseline while new violations exist',
    );
  }

  const next = createBaseline(report);
  const { rename, unlink } = await import('node:fs/promises');
  const { randomUUID } = await import('node:crypto');

  const temporary = `${path}.${randomUUID()}.tmp`;

  try {
    await writeFile(
      temporary,
      JSON.stringify(next, null, 2) + '\n',
      { flag: 'wx' },
    );

    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
  }

  return next;
}
