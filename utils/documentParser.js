function parseJRefDocument(fileContent) {
    if (typeof fileContent !== 'string') {
        return {
            success: false,
            content: null,
            errors: [
                {
                    message: 'Input must be a string',
                    line: 0,
                    column: 0
                }
            ]
        };
    }

    const trimmed = fileContent.trim();
    if (trimmed.length === 0) {
        return {
            success: false,
            content: null,
            errors: [
                {
                    message: 'Document is empty',
                    line: 0,
                    column: 0
                }
            ]
        };
    }

    try {
        const finalContent = JSON.parse(trimmed);
        const isValidRoot = finalContent !== null && typeof finalContent === 'object';

        if (!isValidRoot) {
            return {
                success: false,
                content: null,
                errors: [
                    {
                        message: 'JRef document root must be a JSON object or array',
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
                    line: 0,
                    column: 0
                }
            ]
        };
    }
}

function extractReferences(parsedContent, fileLocation) {
    const references = [];
    traverse(parsedContent, [], references, fileLocation);
    return references;
}

function traverse(node, currentPath, references, fileLocation) {
    if (node === null || typeof node !== 'object') {
        return;
    }

    if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
            traverse(node[i], [...currentPath, i], references, fileLocation);
        }
        return;
    }

    for (const [key, value] of Object.entries(node)) {
        if (key === '$ref' && typeof value === 'string') {
            references.push({
                refValue: value,
                path: [...currentPath, key],
                location: fileLocation
            });
        }

        traverse(value, [...currentPath, key], references, fileLocation);
    }
}

function findReferencePosition(fileContent, refValue) {
    if (typeof fileContent !== 'string' || typeof refValue !== 'string') {
        return null;
    }

    const lines = fileContent.split('\n');
    const target = '"' + refValue + '"';

    for (let line = 0; line < lines.length; line++) {
        const character = lines[line].indexOf(target);
        if (character !== -1) {
            return { line, character };
        }
    }

    return null;
}

module.exports = {
    parseJRefDocument,
    extractReferences,
    findReferencePosition
};