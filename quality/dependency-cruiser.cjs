module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    { name: 'no-unresolved', severity: 'error', from: {}, to: { couldNotResolve: true } },
    { name: 'no-undeclared', severity: 'error', from: {}, to: { dependencyTypes: ['npm-no-pkg', 'npm-unknown'] } },
    { name: 'packages-do-not-import-apps', severity: 'error', from: { path: '^packages/' }, to: { path: '^apps/' } }
  ],
  options: { doNotFollow: { path: 'node_modules' }, exclude: { path: '(^|/)(node_modules|dist|build|coverage|fixtures|__snapshots__|\\.git)(/|$)' }, tsPreCompilationDeps: true }
};
