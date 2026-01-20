MCP Server Spec: TODO Scanner

Purpose

Expose TODO comments from a local codebase to an LLM so it can:
	•	Inspect outstanding work
	•	Propose fixes or implementations
	•	Prioritise or batch related TODOs
	•	Optionally generate patches

This server is read-only by default.


Scope
	•	Recursively scan a project directory
	•	Detect TODO-style comments across common languages
	•	Normalise results into structured, queryable data
	•	Expose TODOs via MCP resources and tools


Tech Stack
	•	Node.js 22+
	•	TypeScript
	•	@modelcontextprotocol/sdk
	•	No external parsers required (regex-based v1)


High-level Architecture

mcp-todo-server
├── src/
│   ├── index.ts          # MCP server entry
│   ├── scanner.ts        # Filesystem + TODO extraction
│   ├── languages.ts     # Comment syntax registry
│   ├── types.ts
│   └── utils.ts
└── package.json



TODO Detection Rules

Supported Comment Styles (v1)

Language	Pattern examples
JS / TS / JSX	// TODO:  /* TODO */
Python	# TODO:
Ruby	# TODO:
Go	// TODO:
Rust	// TODO:
Java / Kotlin	// TODO:  /* TODO */
YAML / Shell	# TODO:

Regex (simplified):

/\bTODO\b[:]??\s*(.*)$/i

Multiline block comments are supported but flattened.


Data Model

interface TodoItem {
  id: string;
  text: string;
  filePath: string;
  line: number;
  language: string;
  context?: string; // surrounding lines
}



MCP Resources

todo://list

Returns all TODOs in the project.

{
  todos: TodoItem[],
  meta: {
    scannedAt: string,
    fileCount: number
  }
}



todo://file/{path}

Returns TODOs for a single file.


MCP Tools

scan_todos

Description

Scan the codebase for TODO comments.

Input

{
  root?: string;        // default: workspace root
  include?: string[];  // glob patterns
  exclude?: string[];  // glob patterns
}

Output

{
  todos: TodoItem[]
}



explain_todo

Allows the LLM to ask for more context.

Input

{
  id: string,
  contextLines?: number // default: 5
}

Output

{
  todo: TodoItem,
  context: string
}



Server Behaviour
	•	Scans lazily on first request
	•	Caches results in-memory
	•	Invalidates cache on:
	•	Explicit re-scan
	•	File timestamp changes (optional v2)


Error Handling
	•	Binary files skipped
	•	Files over size threshold (default: 1MB) skipped
	•	Permission errors reported but non-fatal


Security
	•	Read-only filesystem access
	•	Root directory must be explicitly provided or preconfigured
	•	No network access


Example LLM Workflow
	1.	LLM calls scan_todos
	2.	MCP returns structured TODO list
	3.	LLM groups TODOs by theme or file
	4.	LLM asks explain_todo for context
	5.	LLM proposes code changes (separate write-capable MCP)


Implementation Notes
	•	Use Server from the MCP SDK
	•	Register resources for browsing
	•	Register tools for scanning and context expansion
	•	Keep scanner pure and deterministic


Extensions Worth Adding

1. TODO Metadata Convention

Support structured TODOs:

// TODO(perfleaf): replace O(n²) loop
// TODO[@ash][priority=high][est=2h]

Parsed as:

meta: {
  owner?: string;
  priority?: 'low' | 'medium' | 'high';
  estimate?: string;
}



2. Semantic Grouping

Add a tool:

group_todos_by_topic

Returns TODOs clustered by keywords and file paths.
