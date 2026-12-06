import { createHash } from 'node:crypto';
import {
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
} from 'node:fs';
import { relative, resolve, isAbsolute } from 'node:path';

export const BASELINE_FILE = '.oxlint-baseline.json';

export function fingerprint(diagnostic, cwd = process.cwd()) {
  const filename = diagnostic.filename;

  if (
    typeof filename !== 'string' ||
    typeof diagnostic.code !== 'string' ||
    typeof diagnostic.message !== 'string'
  ) {
    throw new Error('Invalid Oxlint diagnostic');
  }

  const file = relative(cwd, resolve(cwd, filename))
    .replaceAll('\\', '/');

  if (
    file === '..' ||
    file.startsWith('../') ||
    isAbsolute(file)
  ) {
    throw new Error(`Diagnostic outside project: ${file}`);
  }

  const source = readFileSync(resolve(cwd, file));
  const labels = diagnostic.labels ?? [];

  const snippets = labels.map(label => {
    const span = label.span;

    if (
      !span ||
      !Number.isSafeInteger(span.offset) ||
      !Number.isSafeInteger(span.length) ||
      span.offset < 0 ||
      span.length < 0 ||
      span.offset + span.length > source.length
    ) {
      throw new Error(`Invalid diagnostic span: ${file}`);
    }

    return source
      .subarray(span.offset, span.offset + span.length)
      .toString('utf8')
      .replace(/\s+/g, ' ')
      .trim();
  });

  const identity = JSON.stringify([
    file,
    diagnostic.code,
    diagnostic.severity,
    diagnostic.message,
    snippets,
  ]);

  return createHash('sha256')
    .update(identity)
    .digest('hex');
}

export function countFingerprints(keys) {
  const entries = {};

  for (const key of keys) {
    entries[key] = (entries[key] ?? 0) + 1;
  }

  return entries;
}

export function compareFingerprints(keys, baseline) {
  const remaining = { ...baseline };
  const known = [];
  const introduced = [];

  keys.forEach((key, index) => {
    if ((remaining[key] ?? 0) > 0) {
      remaining[key]--;
      known.push(index);
    } else {
      introduced.push(index);
    }
  });

  return {
    known,
    introduced,
    resolved: Object.values(remaining)
      .reduce((sum, count) => sum + count, 0),
  };
}

export function readBaseline(path) {
  return parseBaseline(readFileSync(path, 'utf8'));
}

export function parseBaseline(content) {
  const data = JSON.parse(content);

  if (
    data.schemaVersion !== 1 ||
    !data.entries ||
    typeof data.entries !== 'object' ||
    Array.isArray(data.entries)
  ) {
    throw new Error('Invalid Oxlint baseline');
  }

  for (const [key, count] of Object.entries(data.entries)) {
    if (
      !/^[a-f0-9]{64}$/.test(key) ||
      !Number.isSafeInteger(count) ||
      count < 1
    ) {
      throw new Error('Invalid baseline entry');
    }
  }

  return data.entries;
}

export function saveBaseline(path, entries, create = false) {
  const sorted = Object.fromEntries(
    Object.entries(entries)
      .filter(([, count]) => count > 0)
      .sort(([a], [b]) => a.localeCompare(b)),
  );

  const content = JSON.stringify({
    schemaVersion: 1,
    entries: sorted,
  }, null, 2) + '\n';

  if (create) {
    writeFileSync(path, content, { flag: 'wx' });
    return;
  }

  if (!existsSync(path)) {
    throw new Error('Baseline does not exist');
  }

  const temporary = `${path}.${process.pid}.tmp`;

  writeFileSync(temporary, content, { flag: 'wx' });
  renameSync(temporary, path);
}
