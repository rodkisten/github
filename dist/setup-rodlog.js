import{chmodSync as e,mkdirSync as t,writeFileSync as n}from"node:fs";import{tmpdir as r}from"node:os";import{dirname as i,join as a}from"node:path";import{l as o,t as s}from"./action-CfR9l5Zx.js";function c(t){n(t,`#!/usr/bin/env node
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
`,`utf8`),e(t,493)}s(`Setup rodlog`,async({core:e,utils:n,logger:s})=>{let l=n.getInputs({"release-base":{default:`https://rodkisten.github.io/rodlog/releases`}})[`release-base`].replace(/\/$/,``),u=await o(l),d=u;if(!d){let e=a(process.env.RUNNER_TEMP||r(),`rodlog-fallback`);t(e,{recursive:!0}),d=a(e,`rodlog`),c(d),s.warn(`Using transparent Rodlog fallback`)}e.addPath(i(d)),n.setOutputs({binary:d,fallback:String(!u)})});export{};
//# sourceMappingURL=setup-rodlog.js.map