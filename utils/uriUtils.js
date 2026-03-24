const path = require('path');
const { fileURLToPath, pathToFileURL } = require('url');

function uriToFilePath(uri) {
    if (typeof uri !== 'string' || uri.trim().length === 0) {
        return null;
    }

    try {
        const parsed = new URL(uri);
        if (parsed.protocol !== 'file:') {
            return null;
        }

        return path.normalize(fileURLToPath(parsed));
    } catch (_error) {
        return null;
    }
}

function filePathToUri(filePath) {
    if (typeof filePath !== 'string' || filePath.trim().length === 0) {
        return null;
    }

    try {
        return pathToFileURL(path.resolve(filePath)).toString();
    } catch (_error) {
        return null;
    }
}

module.exports = {
    uriToFilePath,
    filePathToUri
};
