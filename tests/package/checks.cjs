/**
 * Checks shared by import.mjs and require.cjs. CI copies this folder into an
 * empty project that has the packed package installed, and runs both there.
 */

const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = function check({ Graph, ValidationError }, loadedFrom, entryPoint) {
  // Not the checkout, which could resolve the package to itself
  assert.equal(loadedFrom, path.join(__dirname, 'node_modules', 'graphbase', 'dist', entryPoint));

  const graph = new Graph();
  for (const id of ['a', 'b', 'c']) {
    graph.addNode({ id, type: 'Place', properties: {} });
  }
  graph.addEdge({ id: 'ab', type: 'ROAD', source: 'a', target: 'b', properties: {} });
  graph.addEdge({ id: 'bc', type: 'ROAD', source: 'b', target: 'c', properties: {} });
  assert.deepEqual(graph.findPath('a', 'c'), ['a', 'b', 'c']);

  const strict = new Graph({ strictValidation: true, validateFormats: true });
  strict.registerSchema('Address', {
    $id: 'https://example.com/address.json',
    type: 'object',
    properties: { city: { type: 'string' } },
    required: ['city'],
  });
  strict.registerSchema('Person', {
    type: 'object',
    properties: {
      email: { type: 'string', format: 'email' },
      home: { $ref: 'https://example.com/address.json' },
    },
  });

  const add = (id, properties) => strict.addNode({ id, type: 'Person', properties });
  const rejects = (id, properties, keyword, at) =>
    assert.throws(
      () => add(id, properties),
      (error) => {
        assert.ok(error instanceof ValidationError, String(error));
        assert.deepEqual(error.errors.map((e) => [e.keyword, e.path]), [[keyword, at]]);
        return true;
      }
    );

  add('good', { email: 'alice@example.com', home: { city: 'Oslo' } });
  rejects('bad-reference', { home: {} }, 'required', '/home');
  rejects('bad-email', { email: 'not an email' }, 'format', '/email');
  assert.equal(strict.nodeCount, 1);

  console.log(`Package checks passed: ${loadedFrom}`);
};
