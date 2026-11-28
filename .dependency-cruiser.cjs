// Architecture boundary rules (constitution I). Canonical rule table:
// specs/001-baseline-hardening/data-model.md §3 Layer Rule. Fixtures proving each rule live in
// test/architecture/fixtures/<rule-name>/.

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-is-pure',
      comment:
        'Domain code may import only its own context domain or the shared domain kernel.',
      severity: 'error',
      from: { path: '^src/contexts/([^/]+)/domain/' },
      to: { pathNot: ['^src/contexts/$1/domain/', '^src/shared/domain/'] },
    },
    {
      name: 'application-no-infrastructure',
      comment:
        'Application code must not import infrastructure, interface code or npm packages.',
      severity: 'error',
      from: { path: '^src/contexts/[^/]+/application/' },
      to: {
        path: [
          '^src/contexts/[^/]+/(infrastructure|interface)/',
          '(^|/)node_modules/',
        ],
      },
    },
    {
      name: 'no-cross-context-infrastructure',
      comment:
        "A bounded context must not import another context's infrastructure.",
      severity: 'error',
      from: { path: '^src/contexts/([^/]+)/' },
      to: {
        path: '^src/contexts/[^/]+/infrastructure/',
        pathNot: '^src/contexts/$1/',
      },
    },
    {
      name: 'shared-domain-is-pure',
      comment: 'The shared domain kernel imports nothing outside itself.',
      severity: 'error',
      from: { path: '^src/shared/domain/' },
      to: { pathNot: '^src/shared/domain/' },
    },
    {
      name: 'no-circular',
      comment: 'Circular imports hide coupling and break layered reasoning.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^test/architecture/fixtures/' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.js', '.json'],
    },
  },
};
