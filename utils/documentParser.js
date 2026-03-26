const { parseTree, getNodeValue, ParseErrorCode } = require('jsonc-parser');

function parseJRefDocument(fileContent) {
    if (typeof fileContent !== 'string') {
        return {
            success: false,
            content: null,
            errors: [
                {
                    message: 'Input must be a string',
                    range: {
                        start: { line: 0, character: 0 },
                        end: { line: 0, character: 1 }
                    },
                    line: 0,
                    column: 0
                }
            ]
        };
    }

    try {
        const parseErrors = [];
        const astRoot = parseTree(fileContent, parseErrors, {
            allowTrailingComma: false,
            disallowComments: true
        });
        
        if (parseErrors.length > 0) {
            const starts = buildLineStarts(fileContent);
            const errors = [];
            for (const error of parseErrors) {
                const errorRange = offsetLengthToRange(error.offset, error.length || 1, starts);
                const errorPosition = offsetToPosition(error.offset, starts);
                errors.push({
                    message: mapParserErrorToMessage(error.error),
                    range: {
                        start: errorRange.start,
                        end: errorRange.end
                    },
                    line: errorPosition.line,
                    column: errorPosition.character
                });
            }
            return {
                success: false,
                content: null,
                errors
            };
        }

        const finalContent = getNodeValue(astRoot);

        if (!(finalContent !== null && typeof finalContent === 'object')) {
            return {
                success: false,
                content: null,
                errors: [
                    {
                        message: 'Parsed content must be an object or array',
                        range: {
                            start: { line: 0, character: 0 },
                            end: { line: 0, character: 1 }
                        },
                        line: 0,
                        column: 0
                    }
                ]
            };
        }

        return {
            success: true,
            content: finalContent,
            ast: astRoot,
            errors: []
        };
    } catch (error) {
        return {
            success: false,
            content: null,
            errors: [
                {
                    message: error.message,
                    range: {
                        start: { line: 0, character: 0 },
                        end: { line: 0, character: 1 }
                    },
                    line: 0,
                    column: 0
                }
            ]
        };
    }
}

function extractReferencesWithRanges(fileContent, astRoot, fileLocation) {
    const references = [];
    const lineStarts = buildLineStarts(fileContent);

    function traverseNode(node, path = []) {
        if (!node) {
            return;
        }

        if (node.type === 'array') {
            const children = node.children || [];
            children.forEach((child, index) => {
                traverseNode(child, [...path, index]);
            });
            return;
        }

        if (node.type === 'object') {
            const children = node.children || [];
            for (const child of children) {
                traverseNode(child, path);
            }
            return;
        }

        if (node.type === 'property') {
            const keyNode = node.children && node.children[0];
            const valueNode = node.children && node.children[1];
            const key = keyNode ? keyNode.value : null;

            if (key === '$ref' && valueNode && valueNode.type === 'string') {
                const refValue = String(valueNode.value);
                const startOffset = valueNode.offset;
                const rawLength = valueNode.length;
                const endOffset = startOffset + rawLength;

                references.push({
                    refValue,
                    path: [...path, '$ref'],
                    location: fileLocation,
                    range: offsetLengthToRange(startOffset, rawLength, lineStarts),
                    startOffset,
                    endOffset,
                    rawLength,
                    valueLength: refValue.length
                });
            }

            if (valueNode) {
                traverseNode(valueNode, [...path, key]);
            }
        }
    }

    traverseNode(astRoot);
    return references;
}

function findNodeRangeByPointer(fileContent, astRoot, pointerTokens) {
    if (!astRoot || !Array.isArray(pointerTokens)) {
        return null;
    }

    const lineStarts = buildLineStarts(fileContent);
    const targetNode = nodeTraverseByPointer(astRoot, pointerTokens);
    
    if (!targetNode) {
        return null;
    }

    if (pointerTokens.length === 0) {
        const offset = astRoot.offset || 0;
        const length = astRoot.length || 0;
        return offsetLengthToRange(offset, length, lineStarts);
    }

    const offset = targetNode.offset || 0;
    const length = targetNode.length || 0;
    return offsetLengthToRange(offset, length, lineStarts);
}

function nodeTraverseByPointer(astNode, pointerTokens) {
    if (!astNode || pointerTokens.length === 0) {
        return astNode;
    }

    const currentToken = pointerTokens[0];
    const remainingTokens = pointerTokens.slice(1);

    if (astNode.type === 'array') {
        const index = parseInt(currentToken, 10);
        if (isNaN(index) || !astNode.children || index < 0 || index >= astNode.children.length) {
            return null;
        }
        const child = astNode.children[index];
        return nodeTraverseByPointer(child, remainingTokens);
    }

    if (astNode.type === 'object') {
        const children = astNode.children || [];
        for (const child of children) {
            if (child.type === 'property' && child.children && child.children.length >= 2) {
                const keyNode = child.children[0];
                const valueNode = child.children[1];
                const key = keyNode ? keyNode.value : null;

                if (key === currentToken) {
                    return nodeTraverseByPointer(valueNode, remainingTokens);
                }
            }
        }
        return null;
    }

    if (remainingTokens.length === 0) {
        return astNode;
    }

    return null;
}

function mapParserErrorToMessage(errorCode) {
    switch (errorCode) {
        case ParseErrorCode.UnexpectedEndOfComment:
            return 'Unexpected end of comment';

        case ParseErrorCode.UnexpectedEndOfString:
            return 'Unexpected end of string';

        case ParseErrorCode.UnexpectedEndOfNumber:
            return 'Unexpected end of number';

        case ParseErrorCode.InvalidUnicode:
            return 'Invalid unicode sequence';

        case ParseErrorCode.InvalidEscapeCharacter:
            return 'Invalid escape character';

        case ParseErrorCode.InvalidCharacter:
            return 'Invalid character';

        case ParseErrorCode.PropertyNameExpected:
            return 'Property name expected';

        case ParseErrorCode.ValueExpected:
            return 'Value expected';

        case ParseErrorCode.ColonExpected:
            return 'Colon expected';

        case ParseErrorCode.CommaExpected:
            return 'Comma expected';

        case ParseErrorCode.CloseBraceExpected:
            return 'Closing brace expected';

        case ParseErrorCode.CloseBracketExpected:
            return 'Closing bracket expected';

        case ParseErrorCode.EndOfFileExpected:
            return 'End of file expected';

        default:
            return 'Parsing error';
    }
}

function buildLineStarts(text) {
    let lineStarts = [0];
    for (let i = 0; i < text.length; i++) {
        if (text[i] === '\n') {
            lineStarts.push(i + 1);
        }
    }

    return lineStarts;
}

function offsetToPosition(offset, lineStarts) {
    let low = 0;
    let high = lineStarts.length - 1;
    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        if (lineStarts[mid] > offset) {
            high = mid - 1;
        } else {
            low = mid + 1;
        }
    }

    const line = Math.max(0, high);
    const character = offset - lineStarts[line];
    return { line, character };
}

function offsetLengthToRange(offset, length, lineStarts) {
    const start = offsetToPosition(offset, lineStarts);
    const end = offsetToPosition(offset + length, lineStarts);
    return { start, end };
}

module.exports = {
    parseJRefDocument,
    extractReferencesWithRanges,
    findNodeRangeByPointer
};