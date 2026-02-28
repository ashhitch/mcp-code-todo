import { describe, expect, it } from 'vitest';
import { parseCliArgs } from '../cli.js';

describe('cli', () => {
  describe('parseCliArgs', () => {
    it('parses --workspace-root with space-separated value', () => {
      const args = ['--workspace-root', '/tmp/project'];

      const parsed = parseCliArgs(args);

      expect(parsed.workspaceRoot).toBe('/tmp/project');
    });

    it('parses --workspace-root=/path equals syntax', () => {
      const args = ['--workspace-root=/tmp/project'];

      const parsed = parseCliArgs(args);

      expect(parsed.workspaceRoot).toBe('/tmp/project');
    });

    it('prefers the last provided workspace root when repeated', () => {
      const args = [
        '--workspace-root',
        '/tmp/one',
        '--workspace-root=/tmp/two',
      ];

      const parsed = parseCliArgs(args);

      expect(parsed.workspaceRoot).toBe('/tmp/two');
    });

    it('ignores empty equals syntax value', () => {
      const args = ['--workspace-root='];

      const parsed = parseCliArgs(args);

      expect(parsed.workspaceRoot).toBeUndefined();
    });

    it('returns empty result when workspace arg is missing', () => {
      const parsed = parseCliArgs(['--other-flag', 'value']);

      expect(parsed.workspaceRoot).toBeUndefined();
    });
  });
});
