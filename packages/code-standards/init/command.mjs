import { parseArgs } from 'node:util';
import { initialize } from './apply.mjs';

export async function runInit(args) {
  const { values } = parseArgs({
    args,
    options: {
      'dry-run': { type: 'boolean' },
      preset: { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  if (values.help) {
    console.log(
      'rod-standards init [--dry-run] [--preset PRESET] [--json]',
    );
    return;
  }

  const report = await initialize(process.cwd(), {
    dryRun: values['dry-run'],
    preset: values.preset,
  });

  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log('\n🧬 Rod Code Standards · Init');
  console.log('Preset:', report.preset);
  console.log('Mode:', report.dryRun ? 'dry-run' : 'apply');

  for (const name of report.changes) {
    console.log(report.dryRun ? '+' : '✓', name);
  }

  for (const name of report.skipped) {
    console.log('↷ Preserved:', name);
  }

  console.log(
    report.changes.length
      ? `${report.changes.length} planned or applied changes`
      : '✓ Already configured',
  );
}
