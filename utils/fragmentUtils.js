const jsonpointer = require('jsonpointer');

function parseFragment(fragment) {
    if (typeof fragment !== 'string') {
        return {
            status: 'empty',
            kind: 'none',
            pointer: '',
            tokens: []
        };
    }

    const normalized = fragment.trim();
    if (normalized.length === 0) {
        return {
            status: 'empty',
            kind: 'none',
            pointer: '',
            tokens: []
        };
    }

    const value = normalized.startsWith('#') ? normalized.slice(1) : normalized;

    if (value === '') {
        return {
            status: 'ok',
            kind: 'root',
            pointer: '',
            tokens: []
        };
    }

    if (!value.startsWith('/')) {
        return {
            status: 'unsupported',
            kind: 'none',
            pointer: value,
            tokens: [],
            reason: 'fragment_not_json_pointer'
        };
    }

    try {
        const tokens = decodePointer(value);
        return {
            status: 'ok',
            kind: 'pointer',
            pointer: value,
            tokens
        };
    } catch (error) {
        return {
            status: 'invalid',
            kind: 'pointer',
            pointer: value,
            tokens: [],
            reason: error && error.reason ? error.reason : 'invalid_json_pointer'
        };
    }
}

function decodePointer(pointerString) {
    if (pointerString === '') {
        return [];
    }

    if (typeof pointerString !== 'string' || !pointerString.startsWith('/')) {
        const error = new Error('Pointer must start with /');
        error.reason = 'invalid_json_pointer';
        throw error;
    }

    try {
        jsonpointer.compile(pointerString);
    } catch (_error) {
        const error = new Error('Invalid JSON pointer');
        error.reason = 'invalid_json_pointer';
        throw error;
    }

    const rawTokens = pointerString.split('/').slice(1);
    const tokens = rawTokens.map((token) => {
        if (/~(?!0|1)/.test(token)) {
            const error = new Error('Invalid JSON pointer escape sequence');
            error.reason = 'invalid_json_pointer';
            throw error;
        }

        const unescaped = token.replace(/~1/g, '/').replace(/~0/g, '~');

        try {
            return decodeURIComponent(unescaped);
        } catch (_error) {
            const error = new Error('Invalid percent-encoding in pointer token');
            error.reason = 'invalid_json_pointer';
            throw error;
        }
    });

    return tokens;
}

function isSupportedFragment(fragment) {
    const parsed = parseFragment(fragment);
    return parsed.status === 'ok' || parsed.status === 'empty';
}

module.exports = {
    parseFragment,
    decodePointer,
    isSupportedFragment
};