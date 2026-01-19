import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs/promises';
import * as path from 'path';
import { 
  scanTodos, 
  getCachedResult, 
  clearCache,
  getTodoContext,
  getTodosForFile,
  groupTodosByTopic
} from '../scanner.js';

const TEST_DIR = path.join(process.cwd(), `test-fixtures-scanner-${process.pid}`);

describe('scanner', () => {
  beforeEach(async () => {
    clearCache();
    await fs.mkdir(TEST_DIR, { recursive: true });
  });

  afterEach(async () => {
    clearCache();
    await fs.rm(TEST_DIR, { recursive: true, force: true });
  });

  describe('scanTodos', () => {
    it('should find TODO comments in files', async () => {
      await fs.writeFile(
        path.join(TEST_DIR, 'test.ts'),
        `// TODO: Fix this bug
const x = 1;
// TODO: Add tests
`
      );

      const result = await scanTodos({ root: TEST_DIR });
      
      expect(result.todos).toHaveLength(2);
      expect(result.todos[0].text).toBe('Fix this bug');
      expect(result.todos[1].text).toBe('Add tests');
    });

    it('should extract line numbers correctly', async () => {
      await fs.writeFile(
        path.join(TEST_DIR, 'test.ts'),
        `line 1
line 2
// TODO: On line 3
line 4
`
      );

      const result = await scanTodos({ root: TEST_DIR });
      
      expect(result.todos[0].line).toBe(3);
    });

    it('should parse TODO with owner', async () => {
      await fs.writeFile(
        path.join(TEST_DIR, 'test.ts'),
        `// TODO(john): Assigned task
// TODO[@jane]: Another task
`
      );

      const result = await scanTodos({ root: TEST_DIR });
      
      expect(result.todos[0].meta?.owner).toBe('john');
      expect(result.todos[1].meta?.owner).toBe('jane');
    });

    it('should parse TODO with priority', async () => {
      await fs.writeFile(
        path.join(TEST_DIR, 'test.ts'),
        `// TODO[priority=high]: Urgent task
// TODO[priority=low]: Minor task
`
      );

      const result = await scanTodos({ root: TEST_DIR });
      
      expect(result.todos[0].meta?.priority).toBe('high');
      expect(result.todos[1].meta?.priority).toBe('low');
    });

    it('should throw error for non-existent directory', async () => {
      await expect(scanTodos({ root: '/non/existent/path' }))
        .rejects.toThrow('does not exist');
    });

    it('should respect include patterns', async () => {
      await fs.writeFile(path.join(TEST_DIR, 'test.ts'), '// TODO: TS file');
      await fs.writeFile(path.join(TEST_DIR, 'test.js'), '// TODO: JS file');

      const result = await scanTodos({ 
        root: TEST_DIR, 
        include: ['*.ts'] 
      });
      
      expect(result.todos).toHaveLength(1);
      expect(result.todos[0].text).toBe('TS file');
    });

    it('should include file count in meta', async () => {
      await fs.writeFile(path.join(TEST_DIR, 'a.ts'), '// code');
      await fs.writeFile(path.join(TEST_DIR, 'b.ts'), '// code');

      const result = await scanTodos({ root: TEST_DIR });
      
      expect(result.meta.fileCount).toBe(2);
      expect(result.meta.scannedAt).toBeDefined();
    });
  });

  describe('getCachedResult', () => {
    it('should return null before scanning', () => {
      expect(getCachedResult()).toBeNull();
    });

    it('should return cached result after scanning', async () => {
      await fs.writeFile(path.join(TEST_DIR, 'test.ts'), '// TODO: test');
      
      await scanTodos({ root: TEST_DIR });
      const cached = getCachedResult();
      
      expect(cached).not.toBeNull();
      expect(cached?.todos).toHaveLength(1);
    });
  });

  describe('clearCache', () => {
    it('should clear the cached result', async () => {
      await fs.writeFile(path.join(TEST_DIR, 'test.ts'), '// TODO: test');
      
      await scanTodos({ root: TEST_DIR });
      expect(getCachedResult()).not.toBeNull();
      
      clearCache();
      expect(getCachedResult()).toBeNull();
    });
  });

  describe('getTodoContext', () => {
    it('should return null for unknown ID', () => {
      expect(getTodoContext('unknown-id')).toBeNull();
    });

    it('should return context for valid TODO', async () => {
      await fs.writeFile(
        path.join(TEST_DIR, 'test.ts'),
        `line 1
line 2
// TODO: test task
line 4
line 5
`
      );

      await scanTodos({ root: TEST_DIR });
      const cached = getCachedResult();
      const todoId = cached?.todos[0].id;
      
      const context = getTodoContext(todoId!, 2);
      
      expect(context).not.toBeNull();
      expect(context?.context).toContain('TODO: test task');
      expect(context?.todo.text).toBe('test task');
    });
  });

  describe('getTodosForFile', () => {
    it('should return TODOs for a specific file', async () => {
      const fileA = path.join(TEST_DIR, 'a.ts');
      const fileB = path.join(TEST_DIR, 'b.ts');
      await fs.writeFile(fileA, '// TODO: in file A');
      await fs.writeFile(fileB, '// TODO: in file B');

      const result = await scanTodos({ root: TEST_DIR });
      
      // Verify both TODOs were found
      expect(result.todos).toHaveLength(2);
      
      const todosA = getTodosForFile(fileA);
      
      expect(todosA).toHaveLength(1);
      expect(todosA[0].text).toBe('in file A');
    });

    it('should return empty array for file with no TODOs', async () => {
      await fs.writeFile(path.join(TEST_DIR, 'test.ts'), '// no todos here');
      
      await scanTodos({ root: TEST_DIR });
      const todos = getTodosForFile(path.join(TEST_DIR, 'test.ts'));
      
      expect(todos).toHaveLength(0);
    });
  });

  describe('groupTodosByTopic', () => {
    it('should group TODOs by ownership', async () => {
      await fs.writeFile(
        path.join(TEST_DIR, 'ownership.ts'),
        `// TODO(owner): Assigned
// TODO: Unassigned
`
      );

      const result = await scanTodos({ root: TEST_DIR });
      
      // Verify TODOs were found before grouping
      expect(result.todos).toHaveLength(2);
      
      const groups = groupTodosByTopic();
      
      expect(groups['with-owner']).toHaveLength(1);
      expect(groups['unassigned']).toHaveLength(1);
    });

    it('should group TODOs by priority', async () => {
      await fs.writeFile(
        path.join(TEST_DIR, 'priority.ts'),
        `// TODO[priority=high]: High priority
// TODO[priority=low]: Low priority
// TODO: No priority
`
      );

      const result = await scanTodos({ root: TEST_DIR });
      
      // Verify TODOs were found
      expect(result.todos).toHaveLength(3);
      
      const groups = groupTodosByTopic();
      
      expect(groups['by-priority']).toHaveLength(2);
      expect(groups['by-priority'][0].meta?.priority).toBe('high');
    });
  });
});
