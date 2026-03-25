const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const { uriToFilePath, filePathToUri } = require('../utils/uriUtils');

test('uriToFilePath converts file URI to normalized path', () => {
    const sourcePath = path.resolve(__dirname, '..', 'examples', 'address.jref');
    const uri = filePathToUri(sourcePath);

    const converted = uriToFilePath(uri);
    assert.equal(converted, sourcePath);
});

test('uriToFilePath returns null for non-file scheme', () => {
    assert.equal(uriToFilePath('https://example.com/x.jref'), null);
});

test('filePathToUri returns file URI and supports roundtrip', () => {
    const sourcePath = path.resolve(__dirname, '..', 'examples', 'person.jref');
    const uri = filePathToUri(sourcePath);

    assert.ok(typeof uri === 'string');
    assert.ok(uri.startsWith('file://'));
    assert.equal(uriToFilePath(uri), sourcePath);
});
