# JRef Language Server

A simple Language Server implementation for `.jref` documents.

The server validates JSON syntax, resolves `$ref` values, reports diagnostics, and supports go-to-definition for both file references and JSON Pointer fragments.

## Highlights

- Incremental document sync via LSP.
- Syntax diagnostics for invalid JSON.
- Reference validation with workspace-root safety checks.
- Go-to-definition for:
	- relative references such as `"address.jref"`
	- explicit file URIs such as `"file:address.jref"`
	- in-document fragments such as `"#/path/to/node"`
	- cross-file pointer fragments such as `"address.jref#/city"`
- Duplicate diagnostics are deduplicated by source, message, and range.

## What This Project Contains

- A Node.js language server (`server/server.js`) using `vscode-languageserver`.
- A minimal VS Code client wrapper (`extension.js`) using `vscode-languageclient`.
- Parser, resolver, fragment, and cache utilities in `utils/`.
- Unit tests in `test/`.
- Sample reference files in `examples/`.

## Requirements

- Node.js 18+ (recommended)
- npm
- VS Code 1.85+

## Installation

```bash
npm install
```

## Run Tests

```bash
npm test
```

## Run In VS Code (Extension Development Host)

1. Open this repository in VS Code.
2. Press `F5` to launch an Extension Development Host window.
3. Open a `.jref` file in that window.

When a `.jref` document is opened, the extension activates on `onLanguage:jref` and starts the language server over stdio.

## Language Features

### 1. Syntax Validation

The server parses `.jref` files with `jsonc-parser` configured to:

- disallow comments
- disallow trailing commas

Invalid syntax is reported as LSP diagnostics with source `jref-ls`.

### 2. `$ref` Validation

For each `$ref` string found in the document, the resolver:

- resolves against the current document URI
- ensures the target remains inside the allowed workspace roots
- blocks raw absolute paths
- rejects unsupported schemes (`http`, `https`, non-`file`)
- checks target existence

Diagnostics are emitted for invalid references and for discouraged usage of explicit `file:` references.

### 3. Go-To-Definition

Definition behavior depends on the resolved reference:

- No fragment (or root fragment `#`): jump to top of target file.
- JSON Pointer fragment (for example `#/city`): jump to the exact AST node range.
- Invalid or unsupported fragment: no definition result.

If the target file is currently open, content is read from the in-memory document. Otherwise, the server reads from disk.

## Example

Given:

```json
{
	"address": {
		"$ref": "address.jref#/city"
	}
}
```

Go-to-definition on the `$ref` value navigates directly to the `city` node inside `address.jref`.

## Diagnostics Reference

Possible resolver messages include:

- `Reference escapes allowed workspace root`
- `Referenced file not found`
- `Absolute reference paths are blocked`
- `URI scheme is valid but not supported by this server yet`
- `Using file: URIs in references is discouraged; prefer relative references`
- `Invalid reference`

## Project Structure

```text
.
├── extension.js
├── language-configuration.json
├── server/
│   └── server.js
├── utils/
│   ├── cache.js
│   ├── documentParser.js
│   ├── fragmentUtils.js
│   ├── referenceResolver.js
│   └── uriUtils.js
├── test/
│   ├── documentParser.test.js
│   ├── referenceResolver.test.js
│   └── uriUtils.test.js
└── examples/
		├── person.jref
		├── address.jref
		└── phone.json
```

## Development Notes

- The server keeps parsed references in a simple in-memory cache keyed by document URI.
- Diagnostics are deduplicated to prevent repeated warnings for the same location/message pair.
- The extension intentionally remains minimal; most logic is in the language server.

## Limitations (Current Scope)

- No code completion, hover, or rename support yet.
- Remote URI resolution is intentionally unsupported.

They might be mandatory to add in the future.