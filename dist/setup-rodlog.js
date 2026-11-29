import{chmodSync as e,mkdirSync as t,readFileSync as n,rmSync as r,writeFileSync as i}from"node:fs";import{createHash as a}from"node:crypto";import{tmpdir as o}from"node:os";import{join as s}from"node:path";import{t as c}from"./action-Bj6ZMgfR.js";function l(){let e=process.platform,t=process.arch,n={linux:`linux`,darwin:`darwin`},r={x64:`amd64`,arm64:`arm64`},i=n[e],a=r[t];if(!i)throw Error(`Unsupported OS for rodlog: ${e}`);if(!a)throw Error(`Unsupported architecture for rodlog: ${t}`);return`rodlog_${i}_${a}`}function u(t){i(t,`#!/usr/bin/env node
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
`,`utf8`),e(t,493)}c(`Setup rodlog`,async({step:c,cmd:d,utils:f,logger:p,style:m,summary:h,core:g})=>{let{getInputs:_,setOutputs:v}=f,y=_({"release-base":{default:`https://rodkisten.github.io/rodlog/releases`}})[`release-base`].replace(/\/$/,``),b=process.env.RUNNER_TEMP||o(),x=s(b,`rodlog`),S=`unknown`,C=y,w=!1,T=``;try{S=l(),C=`${y}/${S}`,p.banner(`Setup rodlog`,`${S} · SHA-256 verified`),await c(`Download & verify rodlog binary`,async()=>{p.item(`Mirror`,y),p.item(`Artifact`,S,!0);let o=`${y}/checksums.txt`;C=o;let c=(await p.spin(`Fetching checksums.txt`,async()=>{let e=await fetch(o);if(!e.ok)throw Error(`Failed to fetch checksums.txt (${e.status})`);return e.text()})).split(/\r?\n/).find(e=>RegExp(`^[a-fA-F0-9]{64}\\s+${S}$`).test(e.trim()));if(!c)throw Error(`Checksum entry not found for ${S}`);let l=c.trim().split(/\s+/)[0].toLowerCase(),u=`${y}/${S}`;C=u;let f=await p.spin(`Downloading ${S}`,async()=>{let e=await fetch(u);if(!e.ok)throw Error(`Failed to download ${S} (${e.status})`);return Buffer.from(await e.arrayBuffer())}),m=a(`sha256`).update(f).digest(`hex`).toLowerCase();if(m!==l)throw Error(`SHA-256 checksum mismatch for ${S}: expected ${l}, got ${m}`);t(b,{recursive:!0});let h=s(b,`.rodlog-${Date.now()}`);try{i(h,f),e(h,493),i(x,n(h)),e(x,493)}finally{r(h,{force:!0})}g.addPath(b);let _=await d(`"${x}" version`).nothrow();p.item(`Verified SHA-256`,`${l.slice(0,12)}...`),p.item(`Installed binary`,x),p.item(`Version`,_.stdout||`unknown`,!0)})}catch(e){w=!0,T=e instanceof Error?e.message:String(e),p.warn(`Download failed: ${T}`,`rodlog fallback`),await c(`Install transparent fallback wrapper`,()=>{t(b,{recursive:!0}),u(x),g.addPath(b),p.item(`Fallback wrapper`,x,!0)})}v({binary:x,fallback:String(w)}),w?(await h.publish(`⚠️ rodlog ready (fallback mode)`,[{text:`Could not download \`rodlog\` from \`${C}\` (${T}). Installed transparent passthrough wrapper instead.`}]),p.success(`rodlog fallback wrapper installed at ${m.bold(x)}`)):(await h.publish(`🌈 rodlog ready`,[{text:`Verified \`${S}\` against the published SHA-256 checksum.`}]),p.success(`rodlog installed at ${m.bold(x)}`)),p.divider(``,`═`)});export{};
//# sourceMappingURL=setup-rodlog.js.map