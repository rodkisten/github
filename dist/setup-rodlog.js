import{chmodSync as e,mkdirSync as t,writeFileSync as n}from"node:fs";import{tmpdir as r}from"node:os";import{basename as i,dirname as a,join as o}from"node:path";import{l as s,t as c}from"./action-CfR9l5Zx.js";function l(t){n(t,`#!/usr/bin/env node
const { spawnSync } = require('node:child_process');

const args = process.argv.slice(2);
const dashDashIndex = args.indexOf('--');
const commandArgs = dashDashIndex !== -1 ? args.slice(dashDashIndex + 1) : args;

if (commandArgs.length === 0) {
  console.warn('[rodlog-fallback] Nenhum comando encontrado após "--".');
  process.exit(0);
}

const [command, ...cmdArgs] = commandArgs;
const result = spawnSync(command, cmdArgs, {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.error) {
  console.error(\`[rodlog-fallback] Erro ao executar "\${command}": \${result.error.message}\`);
  process.exit(1);
}

process.exit(result.status ?? 1);
`,`utf8`),e(t,493)}c(`Setup rodlog`,async({core:e,utils:n,logger:c})=>{let u=n.getInputs({"release-base":{default:`https://rodkisten.github.io/rodlog/releases`}})[`release-base`].replace(/\/$/,``),d=await s(u),f=d;if(!f){let e=o(process.env.RUNNER_TEMP||r(),`rodlog-fallback`);t(e,{recursive:!0}),f=o(e,`rodlog`),l(f),c.warn(`Using transparent Rodlog fallback`)}e.addPath(a(f)),n.setOutputs({binary:f,fallback:String(!d)}),d&&e.setOutput(`cache-key`,`rodlog-v2-${process.env.RUNNER_OS}-${process.env.RUNNER_ARCH}-${i(a(d))}`)});export{};
//# sourceMappingURL=setup-rodlog.js.map