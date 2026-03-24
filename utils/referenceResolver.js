const fs = require('fs');
const path = require('path');
const { fileURLToPath } = require('url');

function resolveReference(refValue, currentDocumentUri, allowedRoots) {
    if (typeof refValue !== 'string' || typeof currentDocumentUri !== 'string' || !Array.isArray(allowedRoots) || allowedRoots.length === 0) {
        return makeFailResult('invalid_ref');
    }

    const trimmedRefValue = refValue.trim();
    if (trimmedRefValue.length === 0) {
        return makeFailResult('invalid_ref');
    }

    const securityCheckResult = securePath(trimmedRefValue);
    if (!securityCheckResult.ok) {
        return makeFailResult(securityCheckResult.reason);
    }

    let baseUrl;
    try {
        baseUrl = new URL(currentDocumentUri);
    } catch (_error) {
        return makeFailResult('invalid_ref');
    }

    let resolvedUrl;
    try {
        resolvedUrl = new URL(trimmedRefValue, baseUrl);
    } catch (_error) {
        return makeFailResult('invalid_ref');
    }

    const scheme = resolvedUrl.protocol.replace(':', '').toLowerCase();
    if (scheme === 'http' || scheme === 'https') {
        return makeFailResult('scheme_not_supported');
    }

    if (scheme !== 'file') {
        return makeFailResult('scheme_not_supported');
    }

    let resolvedTargetPath;
    try {
        resolvedTargetPath = path.normalize(fileURLToPath(resolvedUrl));
    } catch (_error) {
        return makeFailResult('invalid_ref');
    }

    const explicitFileSchemeInput = /^file:/i.test(trimmedRefValue);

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

    const rawFragment = resolvedUrl.hash && resolvedUrl.hash.startsWith('#')
        ? resolvedUrl.hash.slice(1)
        : null;

    return {
        ok: true,
        reason: 'ok',
        targetPath: resolvedTargetPath,
        fragment: rawFragment,
        warningReason: explicitFileSchemeInput ? 'file_uri_discouraged' : null
    };
}

function securePath(refInput) {
    if (typeof refInput !== 'string') {
        return {
            ok: false,
            reason: 'invalid_ref'
        };
    }

    if (path.isAbsolute(refInput) || /^[a-zA-Z]:[\\/]/.test(refInput)) {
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
        fragment: null,
        warningReason: null
    };
}

module.exports = {
    resolveReference
};