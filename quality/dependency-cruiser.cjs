const { readdirSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const roots = ['apps','packages'].flatMap(group => existsSync(group)
  ? readdirSync(group,{withFileTypes:true}).filter(e=>e.isDirectory() && existsSync(join(group,e.name,'package.json'))).map(e=>group+'/'+e.name)
  : []);
const workspaceRules = roots.map(root => ({
  name: 'no-relative-cross-workspace-'+root.replaceAll('/','-'),
  severity: 'error',
  from: { path: '^'+escape(root)+'/' },
  to: { path: '^(?:apps|packages)/', pathNot: '^'+escape(root)+'/', dependencyTypes: ['local'] }
}));
module.exports = {
  forbidden: [
    ...workspaceRules,
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    { name: 'no-unresolved', severity: 'error', from: {}, to: { couldNotResolve: true } },
    { name: 'no-undeclared', severity: 'error', from: {}, to: { dependencyTypes: ['npm-no-pkg', 'npm-unknown'] } },
    { name: 'packages-do-not-import-apps', severity: 'error', from: { path: '^packages/' }, to: { path: '^apps/' } }
  ],
  options: { doNotFollow: { path: 'node_modules' }, exclude: { path: '(^|/)(node_modules|dist|build|coverage|fixtures|__snapshots__|\\.git)(/|$)' }, tsPreCompilationDeps: true }
};
