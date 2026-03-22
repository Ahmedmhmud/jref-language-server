const { parseTree, getNodeValue } = require('jsonc-parser');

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

function extractReferencesWithRanges(fileContent, fileLocation) {
    const references = [];
    const lineStarts = buildLineStarts(fileContent);

    const parseErrors = [];
    const astRoot = parseTree(fileContent, parseErrors, {
        allowTrailingComma: false,
        disallowComments: true
    });

    if (!astRoot || parseErrors.length > 0) {
        return references;
    }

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

function mapParserErrorToMessage(error) {
    switch (error) {
        case 1:
            return 'Unexpected end of JSON';
        case 2:
            return 'Unexpected token';
        case 3:
            return 'Invalid number format';
        case 4:
            return 'Property name expected';
        case 5:
            return 'Value expected';
        case 6:
            return 'Comma expected';
        case 7:
            return 'Colon expected';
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
};