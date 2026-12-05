import { parseArgs } from 'node:util';
import { initialize } from './apply.mjs';
import { applyWorkspaces } from './apply-workspaces.mjs';
import { createWorkspacePlan } from './workspace-plan.mjs';

export async function runInit(args) {
  const { values } = parseArgs({
    args,
    options: {
      'dry-run': { type: 'boolean' },
      workspaces: { type: 'boolean' },
      preset: { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  if (values.help) {
    console.log(
      'rod-standards init [--workspaces] [--dry-run] [--preset PRESET] [--json]',
    );
    return;
  }

  const projects = values.workspaces
    ? await createWorkspacePlan(process.cwd())
    : [];

  const rootPreset = projects.find(
    project => project.path === '.',
  )?.preset;

  const report = await initialize(process.cwd(), {
    dryRun: values['dry-run'],
    preset: values.preset ?? rootPreset,
  });

  if (values.workspaces) {
    const workspaceReport = await applyWorkspaces(
      process.cwd(),
      { dryRun: values['dry-run'] },
    );

    report.projects = workspaceReport.projects;
    report.changes.push(...workspaceReport.changes);
    report.skipped.push(...workspaceReport.skipped);
  }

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
