import { TodoItem, TodoMeta, ScanResult, ScanOptions } from './types.js';
import { getLanguageFromPath, getCommentSyntax } from './languages.js';
import { walkDirectory, readFileContent, generateId, getContextLines, validateDirectory } from './utils.js';

const TODO_REGEX = /\bTODO\b[:]?\s*(.*)$/i;
const TODO_META_REGEX = /^(?:\(([^)]+)\))?(?:\[@([^\]]+)\])?(?:\[priority=([^\]]+)\])?(?:\[est=([^\]]+)\])?\s*(.*)$/;

let cachedResult: ScanResult | null = null;
let todoMap: Map<string, { todo: TodoItem; lines: string[] }> = new Map();

function parseTodoMeta(text: string): { cleanText: string; meta?: TodoMeta } {
  const match = text.match(TODO_META_REGEX);
  if (!match) {
    return { cleanText: text.trim() };
  }

  const [, owner1, owner2, priority, estimate, remainingText] = match;
  const owner = owner1 || owner2;
  
  const meta: TodoMeta = {};
  if (owner) meta.owner = owner;
  if (priority && ['low', 'medium', 'high'].includes(priority.toLowerCase())) {
    meta.priority = priority.toLowerCase() as 'low' | 'medium' | 'high';
  }
  if (estimate) meta.estimate = estimate;

  const hasMeta = owner || priority || estimate;
  
  return {
    cleanText: (remainingText || text).trim(),
    meta: hasMeta ? meta : undefined,
  };
}

function extractTodosFromContent(
  content: string,
  filePath: string,
  language: string
): TodoItem[] {
  const todos: TodoItem[] = [];
  const lines = content.split('\n');
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(TODO_REGEX);
    
    if (match) {
      const lineNumber = i + 1;
      const rawText = match[1] || '';
      const { cleanText, meta } = parseTodoMeta(rawText);
      
      const todo: TodoItem = {
        id: generateId(filePath, lineNumber),
        text: cleanText,
        filePath,
        line: lineNumber,
        language,
        meta,
      };
      
      todos.push(todo);
      todoMap.set(todo.id, { todo, lines });
    }
  }
  
  return todos;
}

export async function scanTodos(options: ScanOptions): Promise<ScanResult> {
  const { root, include = [], exclude = [] } = options;
  
  // Validate directory before scanning
  const validation = await validateDirectory(root);
  if (!validation.valid) {
    throw new Error(validation.error || `Invalid directory: ${root}`);
  }
  
  const files = await walkDirectory(root, include, exclude);
  const allTodos: TodoItem[] = [];
  
  todoMap.clear();
  
  for (const filePath of files) {
    const language = getLanguageFromPath(filePath);
    if (!language) continue;
    
    const syntax = getCommentSyntax(language);
    if (!syntax) continue;
    
    const content = await readFileContent(filePath);
    if (!content) continue;
    
    const todos = extractTodosFromContent(content, filePath, language);
    allTodos.push(...todos);
  }
  
  cachedResult = {
    todos: allTodos,
    meta: {
      scannedAt: new Date().toISOString(),
      fileCount: files.length,
    },
  };
  
  return cachedResult;
}

export function getCachedResult(): ScanResult | null {
  return cachedResult;
}

export function clearCache(): void {
  cachedResult = null;
  todoMap.clear();
}

export function getTodoById(id: string): { todo: TodoItem; lines: string[] } | null {
  return todoMap.get(id) || null;
}

export function getTodoContext(id: string, contextLines: number = 5): { todo: TodoItem; context: string } | null {
  const entry = todoMap.get(id);
  if (!entry) return null;
  
  const { todo, lines } = entry;
  const context = getContextLines(lines, todo.line, contextLines);
  
  return { todo, context };
}

export function getTodosForFile(filePath: string): TodoItem[] {
  const todos: TodoItem[] = [];
  
  for (const entry of todoMap.values()) {
    if (entry.todo.filePath === filePath) {
      todos.push(entry.todo);
    }
  }
  
  return todos.sort((a, b) => a.line - b.line);
}

export function groupTodosByTopic(): Record<string, TodoItem[]> {
  const groups: Record<string, TodoItem[]> = {
    'by-file': [],
    'by-priority': [],
    'with-owner': [],
    'unassigned': [],
  };
  
  const fileGroups: Record<string, TodoItem[]> = {};
  
  for (const entry of todoMap.values()) {
    const { todo } = entry;
    
    const dir = todo.filePath.split('/').slice(0, -1).join('/');
    if (!fileGroups[dir]) {
      fileGroups[dir] = [];
    }
    fileGroups[dir].push(todo);
    
    if (todo.meta?.owner) {
      groups['with-owner'].push(todo);
    } else {
      groups['unassigned'].push(todo);
    }
    
    if (todo.meta?.priority) {
      groups['by-priority'].push(todo);
    }
  }
  
  groups['by-priority'].sort((a, b) => {
    const priorityOrder = { high: 0, medium: 1, low: 2 };
    const aPriority = a.meta?.priority || 'low';
    const bPriority = b.meta?.priority || 'low';
    return priorityOrder[aPriority] - priorityOrder[bPriority];
  });
  
  return { ...groups, ...fileGroups };
}
