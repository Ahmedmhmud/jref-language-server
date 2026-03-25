const test = require('node:test');
const assert = require('node:assert/strict');

const { parseJRefDocument, extractReferencesWithRanges } = require('../utils/documentParser');

test('parseJRefDocument returns AST on valid JSON', () => {
    const text = '{"name":"Jason","address":{"$ref":"address.jref"}}';
    const result = parseJRefDocument(text);

    assert.equal(result.success, true);
    assert.ok(result.ast);
    assert.equal(result.content.name, 'Jason');
});

test('parseJRefDocument reports syntax errors', () => {
    const text = '{"name": "Jason"';
    const result = parseJRefDocument(text);

    assert.equal(result.success, false);
    assert.ok(Array.isArray(result.errors));
    assert.ok(result.errors.length > 0);
});

test('extractReferencesWithRanges tracks duplicate refs by distinct offsets', () => {
    const text = '{\n  "a":{"$ref":"address.jref"},\n  "b":{"$ref":"address.jref"}\n}';
    const parseResult = parseJRefDocument(text);

    assert.equal(parseResult.success, true);

    const refs = extractReferencesWithRanges(text, parseResult.ast, 'person.jref');
    assert.equal(refs.length, 2);
    assert.notEqual(refs[0].startOffset, refs[1].startOffset);
    assert.equal(refs[0].refValue, 'address.jref');
    assert.equal(refs[1].refValue, 'address.jref');
});
