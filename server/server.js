const {
    createConnection,
    TextDocuments,
    ProposedFeatures,
    TextDocumentSyncKind
} = require('vscode-languageserver/node');
const { TextDocument } = require('vscode-languageserver-textdocument');
const { parseJRefDocument, extractReferences, findReferencePosition } = require('../utils/documentParser');
const { resolveReference } = require('../utils/referenceResolver');
const { cache } = require('../utils/cache');

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments(TextDocument);
let rootPaths = [];

connection.onInitialize((params) => {
    if (params.workspaceFolders && params.workspaceFolders.length > 0) {
        rootPaths = params.workspaceFolders
            .map((folder) => folder.uri)
            .filter((uri) => typeof uri === 'string' && uri.startsWith('file://'))
            .map((uri) => uri.replace('file://', ''));
    } else if (typeof params.rootUri === 'string' && params.rootUri.startsWith('file://')) {
        rootPaths = [params.rootUri.replace('file://', '')];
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

    const currentDocPath = uri.replace('file://', '');
    const references = cache.getReferences(uri);
    if (!Array.isArray(references) || references.length === 0) {
        return null;
    }

    const docText = currentDoc.getText();
    const cursorOffset = currentDoc.offsetAt(params.position);

    const matchingRef = references.find((ref) => {
        if (!ref || typeof ref.refValue !== 'string') {
            return false;
        }

        const refPosition = findReferencePosition(docText, ref.refValue);
        if (!refPosition) {
            return false;
        }

        const startOffset = currentDoc.offsetAt({
            line: refPosition.line,
            character: refPosition.character
        });

        const tokenLength = ref.refValue.length + 2;
        const endOffset = startOffset + tokenLength;

        return cursorOffset >= startOffset && cursorOffset < endOffset;
    });

    if (!matchingRef) {
        return null;
    }

    const resolutionResult = resolveReference(matchingRef.refValue, currentDocPath, rootPaths);
    if (!resolutionResult.ok || !resolutionResult.targetPath) {
        return null;
    }

    return {
        uri: 'file://' + resolutionResult.targetPath,
        range: {
            start: { line: 0, character: 0 },
            end: { line: 0, character: 0 }
        }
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
    cache.setDocument(uri, parsedDoc);
    const references = extractReferences(parsedDoc, uri);
    cache.setReferences(uri, references);

    const currentDocPath = uri.replace('file://', '');
    const diagnostics = validateReferences(fileContent, references, currentDocPath, rootPaths);
    sendDiagnostics(uri, diagnostics);
}

function sendDiagnostics(uri, diagnostics = []) {
    connection.sendDiagnostics({
        uri,
        diagnostics
    });
}

function validateReferences(fileContent, references, currentDocPath, allowedRoots) {
    const diagnostics = [];

    for (const ref of references) {
        const resolutionResult = resolveReference(ref.refValue, currentDocPath, allowedRoots);
        if (resolutionResult.ok) {
            continue;
        }

        const refPosition = findReferencePosition(fileContent, ref.refValue);
        const line = refPosition ? refPosition.line : 0;
        const character = refPosition
            ? (typeof refPosition.character === 'number' ? refPosition.character : refPosition.column)
            : 0;

        diagnostics.push({
            severity: 1,
            range: {
                start: { line, character },
                end: { line, character: character + 1 }
            },
            message: mapResolutionReasonToMessage(resolutionResult.reason, ref.refValue),
            source: 'jref-ls'
        });
    }

    return diagnostics;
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

    if (reason === 'scheme_not_allowed') {
        return `URI schemes in $ref are not allowed: ${refValue}`;
    }

    if (reason === 'invalid_ref') {
        return `Invalid reference: ${refValue}`;
    }

    return `Cannot resolve reference: ${refValue}`;
}

function mapParseErrorsToDiagnostics(uri, errors) {
    const diagnostics = errors.map((error) => ({
        severity: 1,
        range: {
            start: { line: error.line, character: error.column },
            end: { line: error.line, character: error.column + 1 }
        },
        message: error.message,
        source: 'jref-ls'
    }));

    sendDiagnostics(uri, diagnostics);
}

documents.listen(connection);
connection.listen();