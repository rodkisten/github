import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findings, compareBaseline } from './findings.mjs';
import { discoverWorkspaces, workspaceViolations } from './workspaces.mjs';
import { scanWorkflows } from './workflow-policy.mjs';
import { renderSummary } from './render-summary.mjs';
import { recoverEmptyReport } from './jscpd-eligibility.mjs';
import { resolveBinary } from '../tools/resolve-binary.mjs';

const env = process.env;
const mode = process.argv[2] ?? 'both';
if (!['both', 'duplicates', 'architecture'].includes(mode)) throw new Error('Invalid scan mode');
const paths = (env.QUALITY_PATHS ?? '.').split(',').map(p => p.trim()).filter(Boolean);
if (!paths.length || paths.some(p => p.startsWith('-'))) throw new Error('Invalid scan paths');
const dir = mkdtempSync(join(env.RUNNER_TEMP || tmpdir(), 'quality-'));
const report = { schemaVersion: 1, duplicates: null, architecture: null, errors: [] };
function run(pkg, binary, args, version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Expected exact tool version');
  const bundled = pkg === 'jscpd' && version === '4.0.5';
  const command = bundled ? process.execPath : 'npm';
  const argv = bundled
    ? [resolveBinary(pkg, binary), ...args]
    : ['exec', '--yes', '--package', pkg+'@'+version, '--', binary, ...args];
  const result = spawnSync(command, argv, { encoding: 'utf8', maxBuffer: 64*1024*1024 });
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  return result;
}
async function scan(name, fn) {
  try { report[name] = await fn(); } catch (error) { report.errors.push({ tool: name, message: String(error) }); }
}
if (mode !== 'architecture') await scan('duplicates', async () => {
  const config = env.QUALITY_DUPLICATES_CONFIG || fileURLToPath(new URL('./jscpd.json', import.meta.url));
  const result = run('jscpd','jscpd',['--config',resolve(config),'--reporters','json','--output',dir,...paths],env.QUALITY_JSCPD_VERSION || '4.0.5');
  const file = join(dir,'jscpd-report.json');
  if (result.status !== 0) {
    throw new Error('jscpd failed: ' + result.status + (result.stderr ? '\n' + result.stderr.slice(-4000) : ''));
  }

  if (!existsSync(file)) {
    const version = env.QUALITY_JSCPD_VERSION || '4.0.5';

    if (version !== '4.0.5' || env.QUALITY_DUPLICATES_CONFIG) {
      throw new Error('jscpd report missing with custom scanner settings');
    }

    return recoverEmptyReport(paths, resolve(config));
  }
  return JSON.parse(readFileSync(file,'utf8'));
});
if (mode !== 'duplicates') await scan('architecture', () => {
  const config = env.QUALITY_ARCHITECTURE_CONFIG || fileURLToPath(new URL('./dependency-cruiser.cjs', import.meta.url));
  const result = run('dependency-cruiser','depcruise',['--config',resolve(config),'--output-type','json',...paths],env.QUALITY_DEPENDENCY_CRUISER_VERSION || '17.3.1');
  if (![0,1].includes(result.status)) throw new Error('dependency-cruiser failed: '+result.status);
  const data = JSON.parse(result.stdout);
  if (!Array.isArray(data.summary?.violations)) throw new Error('Invalid architecture report');
  if (!env.QUALITY_ARCHITECTURE_CONFIG) data.summary.violations.push(...workspaceViolations(data.modules,discoverWorkspaces()),...(paths.some(path => resolve(path) === process.cwd()) ? scanWorkflows() : []));
  return data;
});
const duplicates = report.duplicates?.duplicates?.length ?? 0;
const violations = report.architecture?.summary?.violations ?? [];
const errors = violations.filter(v => v.rule?.severity === 'error').length;
report.findings = findings(report);
let baseline = [];
try {
  if (env.QUALITY_BASELINE) {
    const data = JSON.parse(readFileSync(resolve(env.QUALITY_BASELINE),'utf8'));
    if (!Array.isArray(data.findings)) throw new Error('Baseline must contain findings array');
    baseline = data.findings;
  }
} catch (error) { report.errors.push({tool:'baseline',message:String(error)}); }
report.newFindings = compareBaseline(report.findings,baseline);
const output = env.QUALITY_OUTPUT ? resolve(env.QUALITY_OUTPUT) : join(dir,'quality.json');
writeFileSync(output, JSON.stringify(report,null,2));
const summary = ['## Code quality', '', '| Check | Findings |','| --- | --- |', '| Duplicates | '+duplicates+' |','| Architecture | '+violations.length+' |','| Execution errors | '+report.errors.length+' |',''].join('\n');
const cell = value => String(value ?? '').replaceAll('|','\\|').replace(/[\r\n]/g,' ');
const details = ['### Findings by rule', '', '| Rule | Count |', '| --- | ---: |'];
const counts = new Map();
for (const f of report.findings) {
  const rule=f.rule ?? f.kind;
  counts.set(rule,(counts.get(rule)??0)+1);
}
for (const [rule,count] of [...counts].sort((a,b)=>b[1]-a[1])) details.push('| '+cell(rule)+' | '+count+' |');
details.push('', '### Actionable findings', '', '| Rule | Locations | Recommendation |', '| --- | --- | --- |');
for (const f of report.findings.slice(0,200)) details.push('| '+cell(f.rule??f.kind)+' | '+cell(f.locations.map(l=>l.path+(l.startLine?':'+l.startLine+'-'+l.endLine:f.line?':'+f.line:'')).join(' → '))+' | '+cell(f.replacement)+' |');
if(report.findings.length>200)details.push('', 'Additional findings are available in the JSON artifact.');
details.push('', 'New findings: '+report.newFindings.length, '');
const detailText=details.join('\n');
console.log(summary+'\n'+detailText);
if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, renderSummary(report));
if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, 'report='+output+'\n');
if (report.errors.length || (env.QUALITY_FAIL_ON_FINDINGS === 'true' && report.newFindings.some(f => f.severity === 'error'))) process.exitCode = 1;
