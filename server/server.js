const {
    createConnection,
    TextDocuments,
    ProposedFeatures,
    TextDocumentSyncKind
} = require('vscode-languageserver/node');
const fs = require('fs');
const { TextDocument } = require('vscode-languageserver-textdocument');
const { parseJRefDocument, extractReferencesWithRanges, findNodeRangeByPointer } = require('../utils/documentParser');
const { resolveReference } = require('../utils/referenceResolver');
const { uriToFilePath, filePathToUri } = require('../utils/uriUtils');
const { cache } = require('../utils/cache');
const { parseFragment } = require('../utils/fragmentUtils');

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments(TextDocument);
let rootPaths = [];

connection.onInitialize((params) => {
    if (params.workspaceFolders && params.workspaceFolders.length > 0) {
        rootPaths = params.workspaceFolders
            .map((folder) => folder.uri)
            .map((uri) => uriToFilePath(uri))
            .filter((filePath) => typeof filePath === 'string');
    } else if (typeof params.rootUri === 'string') {
        const rootPath = uriToFilePath(params.rootUri);
        rootPaths = rootPath ? [rootPath] : [];
    } else {
        rootPaths = [];
    }

    return {
        capabilities: {
            textDocumentSync: TextDocumentSyncKind.Incremental,
            definitionProvider: true
        }
    };
});

documents.onDidOpen((event) => {
    if (event.document.languageId === "jref") {
        const fileContent = event.document.getText();
        const uri = event.document.uri;
        processDocument(fileContent, uri);
    }
});

documents.onDidChangeContent((event) => {
    if (event.document.languageId === "jref") {
        const fileContent = event.document.getText();
        const uri = event.document.uri;
        processDocument(fileContent, uri);
    }
});

connection.onDefinition((params) => {
    const uri = params.textDocument.uri;
    const currentDoc = documents.get(uri);
    if (!currentDoc) {
        return null;
    }

    const references = cache.getReferences(uri);
    if (!Array.isArray(references) || references.length === 0) {
        return null;
    }

    const cursorOffset = currentDoc.offsetAt(params.position);
    const matchingRef = references.find((ref) => {
        if (!ref || typeof ref.refValue !== 'string') {
            return false;
        }

        return cursorOffset >= ref.startOffset && cursorOffset < ref.endOffset;
    });

    if (!matchingRef) {
        return null;
    }

    const resolutionResult = resolveReference(matchingRef.refValue, uri, rootPaths);
    if (!resolutionResult.ok || !resolutionResult.targetPath) {
        return null;
    }

    const targetUri = filePathToUri(resolutionResult.targetPath);
    if (!targetUri) {
        return null;
    }

    const fragmentParsed = parseFragment(resolutionResult.fragment || '');
    if (fragmentParsed.status === 'empty' || (fragmentParsed.status === 'ok' && fragmentParsed.kind === 'root')) {
        return {
            uri: targetUri,
            range: {
                start: { line: 0, character: 0 },
                end: { line: 0, character: 0 }
            }
        };
    }

    if (fragmentParsed.status !== 'ok' || fragmentParsed.kind !== 'pointer') {
        return null;
    }

    const targetContent = getTargetContent(targetUri, resolutionResult.targetPath);
    if (typeof targetContent !== 'string') {
        return null;
    }

    const targetParsed = parseJRefDocument(targetContent);
    if (!targetParsed.success || !targetParsed.ast) {
        return null;
    }

    const pointerRange = findNodeRangeByPointer(targetContent, targetParsed.ast, fragmentParsed.tokens);
    if (!pointerRange) {
        return null;
    }

    return {
        uri: targetUri,
        range: pointerRange
    };
});

documents.onDidClose((event) => {
    cache.delete(event.document.uri);
    sendDiagnostics(event.document.uri, []);
});

function processDocument(fileContent, uri) {
    const parseResult = parseJRefDocument(fileContent);
    if (!parseResult.success) {
        cache.delete(uri);
        mapParseErrorsToDiagnostics(uri, parseResult.errors);
        return;
    }

    const parsedDoc = parseResult.content;
    const parsedAst = parseResult.ast;
    cache.setDocument(uri, parsedDoc);
    const references = extractReferencesWithRanges(fileContent, parsedAst, uri);
    cache.setReferences(uri, references);
    const diagnostics = validateReferences(references, uri, rootPaths);
    sendDiagnostics(uri, diagnostics);
}

function sendDiagnostics(uri, diagnostics = []) {
    connection.sendDiagnostics({
        uri,
        diagnostics
    });
}

function validateReferences(references, currentDocUri, allowedRoots) {
    const diagnostics = [];

    for (const ref of references) {
        const resolutionResult = resolveReference(ref.refValue, currentDocUri, allowedRoots);

        if (!resolutionResult.ok) {
            diagnostics.push({
                severity: 1,
                range: ref.range,
                message: mapResolutionReasonToMessage(resolutionResult.reason, ref.refValue),
                source: 'jref-ls'
            });
            continue;
        }

        if (resolutionResult.warningReason === 'file_uri_discouraged') {
            diagnostics.push({
                severity: 2,
                range: ref.range,
                message: mapResolutionReasonToMessage(resolutionResult.warningReason, ref.refValue),
                source: 'jref-ls'
            });
        }
    }

    return deduplicateDiagnostics(diagnostics);
}

function deduplicateDiagnostics(diagnostics) {
    const byKey = new Map();

    for (const d of diagnostics) {
        const key = [
            d.source || '',
            d.message || '',
            d.range?.start?.line ?? -1,
            d.range?.start?.character ?? -1,
            d.range?.end?.line ?? -1,
            d.range?.end?.character ?? -1
        ].join('|');

        const existing = byKey.get(key);

        if (!existing) {
            byKey.set(key, d);
            continue;
        }

        const existingSeverity = existing.severity ?? 4;
        const nextSeverity = d.severity ?? 4;
        if (nextSeverity < existingSeverity) {
            byKey.set(key, d);
        }
    }

    return Array.from(byKey.values());
}

function mapResolutionReasonToMessage(reason, refValue) {
    if (reason === 'outside_allowed_root') {
        return `Reference escapes allowed workspace root: ${refValue}`;
    }

    if (reason === 'not_found') {
        return `Referenced file not found: ${refValue}`;
    }

    if (reason === 'absolute_ref_blocked') {
        return `Absolute reference paths are blocked: ${refValue}`;
    }

    if (reason === 'scheme_not_supported') {
        return `URI scheme is valid but not supported by this server yet: ${refValue}`;
    }

    if (reason === 'file_uri_discouraged') {
        return `Using file: URIs in references is discouraged; prefer relative references: ${refValue}`;
    }

    if (reason === 'invalid_ref') {
        return `Invalid reference: ${refValue}`;
    }

    if (reason === 'target_type_not_allowed') {
        return `Referenced target must be a .jref document (only .jref files are allowed): ${refValue}`;
    }

    return `Cannot resolve reference: ${refValue}`;
}

function mapParseErrorsToDiagnostics(uri, errors) {
    const diagnostics = errors.map((error) => ({
        severity: 1,
        range: error.range,
        message: error.message,
        source: 'jref-ls'
    }));

    sendDiagnostics(uri, diagnostics);
}

function getTargetContent(targetUri, targetPath) {
    const openDoc = documents.get(targetUri);
    if (openDoc) {
        return openDoc.getText();
    }

    try {
        return fs.readFileSync(targetPath, 'utf8');
    } catch (_error) {
        return null;
    }
}

documents.listen(connection);
connection.listen();