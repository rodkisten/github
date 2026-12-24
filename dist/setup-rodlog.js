import{chmodSync as e,mkdirSync as t,writeFileSync as n}from"node:fs";import{tmpdir as r}from"node:os";import{basename as i,dirname as a,join as o}from"node:path";import{resolveRodlog as s,runAction as c}from"./action-d9085a02.js";c(`Setup rodlog`,async({core:c,utils:l,logger:u})=>{let d=l.getInputs({"release-base":{default:`https://rodkisten.github.io/rodlog/releases`}})[`release-base`].replace(/\/$/,``),f=await s(d),p=f;if(!p){let i=o(process.env.RUNNER_TEMP||r(),`rodlog-fallback`);t(i,{recursive:!0}),p=o(i,`rodlog`),function(t){n(t,`#!/usr/bin/env node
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
`,`utf8`),e(t,493)}(p),u.warn(`Using transparent Rodlog fallback`)}c.addPath(a(p)),l.setOutputs({binary:p,fallback:String(!f)}),f&&c.setOutput(`cache-key`,`rodlog-v2-${process.env.RUNNER_OS}-${process.env.RUNNER_ARCH}-${i(a(f))}`)});export{};
//# sourceMappingURL=setup-rodlog.js.map