import { describe, expect, it } from 'vitest';
import { hasResidualLintDiagnostics } from './index.js';

const report = JSON.stringify({ diagnostics: [
  { message: 'Unused variable', code: 'eslint(no-unused-vars)', filename: 'src/example.ts' },
] });

describe('safe fix residual diagnostics', () => {
  it('accepts structured lint diagnostics with exit code 1', () => {
    expect(hasResidualLintDiagnostics(report, '', 1)).toBe(true);
  });
  it.each([0, 2, 127, null])('rejects unexpected exit code %s', (code) => {
    expect(hasResidualLintDiagnostics(report, '', code)).toBe(false);
  });
  it('rejects stderr even with a valid report', () => {
    expect(hasResidualLintDiagnostics(report, 'configuration error', 1)).toBe(false);
  });
  it.each(['invalid JSON', '{}', 'null', '{"diagnostics":[]}', '{"diagnostics":[{"message":"config error"}]}'])(
    'rejects incomplete reports: %s', (output) => {
      expect(hasResidualLintDiagnostics(output, '', 1)).toBe(false);
    },
  );
});
