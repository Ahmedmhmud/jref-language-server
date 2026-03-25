const test = require('node:test');
const assert = require('node:assert/strict');

const { parseJRefDocument, extractReferencesWithRanges, findNodeRangeByPointer } = require('../utils/documentParser');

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

test('findNodeRangeByPointer returns root node for empty tokens', () => {
    const text = '{"name":"Jason"}';
    const parseResult = parseJRefDocument(text);

    assert.equal(parseResult.success, true);

    const range = findNodeRangeByPointer(text, parseResult.ast, []);
    assert.ok(range);
    assert.equal(range.start.line, 0);
    assert.equal(range.start.character, 0);
});

test('findNodeRangeByPointer navigates object property by pointer token', () => {
    const text = '{"name":"Jason","age":30}';
    const parseResult = parseJRefDocument(text);

    assert.equal(parseResult.success, true);

    const range = findNodeRangeByPointer(text, parseResult.ast, ['name']);
    assert.ok(range);
    assert.ok(range.start.character >= 0);
});

test('findNodeRangeByPointer navigates array element by index', () => {
    const text = '["first","second","third"]';
    const parseResult = parseJRefDocument(text);

    assert.equal(parseResult.success, true);

    const range = findNodeRangeByPointer(text, parseResult.ast, ['1']);
    assert.ok(range);
});

test('findNodeRangeByPointer returns null for invalid object key', () => {
    const text = '{"name":"Jason"}';
    const parseResult = parseJRefDocument(text);

    assert.equal(parseResult.success, true);

    const range = findNodeRangeByPointer(text, parseResult.ast, ['invalid']);
    assert.equal(range, null);
});

test('findNodeRangeByPointer returns null for out of bounds array index', () => {
    const text = '["first","second"]';
    const parseResult = parseJRefDocument(text);

    assert.equal(parseResult.success, true);

    const range = findNodeRangeByPointer(text, parseResult.ast, ['10']);
    assert.equal(range, null);
});

test('findNodeRangeByPointer navigates nested paths', () => {
    const text = '{"person":{"address":{"city":"NYC"}}}';
    const parseResult = parseJRefDocument(text);

    assert.equal(parseResult.success, true);

    const range = findNodeRangeByPointer(text, parseResult.ast, ['person', 'address', 'city']);
    assert.ok(range);
});