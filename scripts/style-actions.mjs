import fs from 'node:fs';
import path from 'node:path';
import { parseDocument, isMap, isSeq } from 'yaml';

const root = process.cwd();
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'config/action-style.json'), 'utf8'));
const mode = process.argv[2] ?? '--dry-run';
if (!['--dry-run', '--write', '--check'].includes(mode)) throw new Error('Invalid mode');
const rules = catalog.rules.map(([pattern, emoji]) => [new RegExp(pattern, 'i'), emoji]);
const prefix = /^(?:[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D]+\s*(?:[·|:–—-]\s*)?)+/u;
function label(value) {
  const name = String(value).replace(prefix, '').trim();
  return (rules.find(([rule]) => rule.test(name))?.[1] ?? catalog.fallback) + catalog.separator + name;
}
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['.git', 'node_modules', 'dist'].includes(entry.name) ? [] : walk(file);
    return /(?:^|\/)action\.ya?ml$/.test(file) || /\/\.github\/workflows\/[^/]+\.ya?ml$/.test(file) ? [file] : [];
  });
}
let changed = 0;
for (const file of walk(root)) {
  const original = fs.readFileSync(file, 'utf8');
  const doc = parseDocument(original);
  if (doc.errors.length) throw new Error(file + ': ' + doc.errors.join('; '));
  let dirty = false;
  function rename(map, fallback) {
    const old = map.get('name');
    const next = label(old ?? fallback);
    if (old !== next) { map.set('name', next); dirty = true; }
  }
  function steps(seq) {
    if (!isSeq(seq)) return;
    for (const step of seq.items) {
      if (!isMap(step)) continue;
      const uses = step.get('uses');
      const run = step.get('run');
      rename(step, step.get('id') ?? (uses ? String(uses).split('@')[0].split('/').at(-1) : String(run ?? 'Run').trim().split('\n')[0].slice(0, 40)));
    }
  }
  if (file.includes('/.github/workflows/')) {
    const jobs = doc.get('jobs');
    if (isMap(jobs)) for (const pair of jobs.items) if (isMap(pair.value)) steps(pair.value.get('steps'));
  } else {
    if (isMap(doc.contents)) rename(doc.contents, path.basename(path.dirname(file)));
    steps(doc.getIn(['runs', 'steps']));
  }
  if (original.startsWith('# Generated public action. DO NOT EDIT.')) continue;
  if (!dirty) continue;
  changed++;
  console.log(path.relative(root, file));
  if (mode === '--write') fs.writeFileSync(file, doc.toString({ lineWidth: 0 }));
}
const title = '🧭 Action style';
console.log('━━━ ' + title + ' ' + '━'.repeat(Math.max(1, catalog.bannerWidth - title.length - 5)));
console.log(changed + ' files ' + (mode === '--write' ? 'updated' : 'to update'));
if (mode === '--check' && changed) process.exitCode = 1;
