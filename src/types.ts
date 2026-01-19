export interface TodoMeta {
  owner?: string;
  priority?: 'low' | 'medium' | 'high';
  estimate?: string;
}

export interface TodoItem {
  id: string;
  text: string;
  filePath: string;
  line: number;
  language: string;
  context?: string;
  meta?: TodoMeta;
}

export interface ScanResult {
  todos: TodoItem[];
  meta: {
    scannedAt: string;
    fileCount: number;
  };
}

export interface ScanOptions {
  root: string;
  include?: string[];
  exclude?: string[];
}
