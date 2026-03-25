const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const { resolveReference } = require('../utils/referenceResolver');

const workspaceRoot = path.resolve(__dirname, '..');
const examplesRoot = path.join(workspaceRoot, 'examples');
const currentDocumentUri = 'file://' + path.join(examplesRoot, 'person.jref');

test('resolveReference resolves relative in-workspace ref', () => {
    const result = resolveReference('address.jref', currentDocumentUri, [workspaceRoot]);

    assert.equal(result.ok, true);
    assert.equal(result.reason, 'ok');
    assert.equal(result.warningReason, null);
    assert.equal(path.basename(result.targetPath), 'address.jref');
});

test('resolveReference returns not_found for missing file', () => {
    const result = resolveReference('missing.jref', currentDocumentUri, [workspaceRoot]);

    assert.equal(result.ok, false);
    assert.equal(result.reason, 'not_found');
});

test('resolveReference blocks outside examples root when examples is workspace root', () => {
    const result = resolveReference('../README.md', currentDocumentUri, [examplesRoot]);

    assert.equal(result.ok, false);
    assert.equal(result.reason, 'outside_allowed_root');
});

test('resolveReference blocks raw absolute path strings', () => {
    const result = resolveReference('/etc/hosts', currentDocumentUri, [workspaceRoot]);

    assert.equal(result.ok, false);
    assert.equal(result.reason, 'absolute_ref_blocked');
});

test('resolveReference marks http references as unsupported', () => {
    const result = resolveReference('https://example.com/data.jref', currentDocumentUri, [workspaceRoot]);

    assert.equal(result.ok, false);
    assert.equal(result.reason, 'scheme_not_supported');
});

test('resolveReference allows explicit file URI and marks it discouraged', () => {
    const targetUri = 'file://' + path.join(examplesRoot, 'address.jref');
    const result = resolveReference(targetUri, currentDocumentUri, [workspaceRoot]);

    assert.equal(result.ok, true);
    assert.equal(result.reason, 'ok');
    assert.equal(result.warningReason, 'file_uri_discouraged');
});
