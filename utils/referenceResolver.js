const fs = require('fs');
const path = require('path');

function resolveReference(refValue, currentDocumentPath, allowedRoots) {
    if (typeof refValue !== 'string' || typeof currentDocumentPath !== 'string' || !Array.isArray(allowedRoots) || allowedRoots.length === 0) {
        return makeFailResult('invalid_ref');
    }

    const trimmedRefValue = refValue.trim();
    if (trimmedRefValue.length === 0) {
        return makeFailResult('invalid_ref');
    }

    const refParts = trimmedRefValue.split('#', 2);
    const rawRefPath = refParts[0];
    const rawFragment = refParts[1] || '';
    const refPath = rawRefPath.trim();

    if (refPath.length === 0) {
        return makeFailResult('invalid_ref');
    }

    const securityCheckResult = securePath(refPath);
    if (!securityCheckResult.ok) {
        return makeFailResult(securityCheckResult.reason);
    }

    const currentFileDirectory = path.dirname(path.normalize(currentDocumentPath));
    const resolvedTargetPath = path.normalize(path.resolve(currentFileDirectory, refPath));

    const validRoots = allowedRoots
        .filter((rootPath) => typeof rootPath === 'string' && rootPath.trim().length > 0)
        .map((rootPath) => path.normalize(rootPath));

    if (validRoots.length === 0) {
        return makeFailResult('invalid_ref');
    }

    const isInAllowedRoot = validRoots.some((rootPath) => isInsideRoot(resolvedTargetPath, rootPath));
    if (!isInAllowedRoot) {
        return makeFailResult('outside_allowed_root');
    }

    if (!fs.existsSync(resolvedTargetPath)) {
        return makeFailResult('not_found');
    }

    return {
        ok: true,
        reason: 'ok',
        targetPath: resolvedTargetPath,
        fragment: rawFragment || null
    };
}

function securePath(refPath) {
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(refPath)) {
        return {
            ok: false,
            reason: 'scheme_not_allowed'
        };
    }

    if (path.isAbsolute(refPath)) {
        return {
            ok: false,
            reason: 'absolute_ref_blocked'
        };
    }

    return {
        ok: true,
        reason: 'ok'
    };
}

function isInsideRoot(targetPath, rootPath) {
    const relativePath = path.relative(rootPath, targetPath);

    return relativePath === '' || (!relativePath.startsWith('..') && !path.isAbsolute(relativePath));
}

function makeFailResult(reason) {
    return {
        ok: false,
        reason,
        targetPath: null,
        fragment: null
    };
}

module.exports = {
    resolveReference
};