import { Graph } from 'graphbase';

// Strict mode checks every added node and edge against its registered schema
const graph = new Graph({ strictValidation: true });

graph.registerSchema('Person', {
  type: 'object',
  properties: {
    name: { type: 'string', minLength: 1 },
    age: { type: 'number', minimum: 0 }
  },
  required: ['name']
});
graph.registerEdgeSchema('KNOWS', {
  type: 'object',
  properties: { since: { type: 'string' } }
});

// Add nodes and edges. You choose the IDs.
graph.addNode({ id: 'alice', type: 'Person', properties: { name: 'Alice', age: 30 } });
graph.addNode({ id: 'bob', type: 'Person', properties: { name: 'Bob', age: 25 } });
graph.addEdge({
  id: 'e1',
  type: 'KNOWS',
  source: 'alice',
  target: 'bob',
  properties: { since: '2020-01-15' }
});

// Query
const people = graph.findNodes({ type: 'Person' });
const friends = graph.findEdges({ source: 'alice', type: 'KNOWS' }).map((edge) => edge.target);

// Traverse
const reachable = graph.traverse('alice'); // ['alice', 'bob']
const path = graph.findPath('alice', 'bob'); // ['alice', 'bob']

// Export
const bundle = graph.export({ includeSchemas: true });

console.log({ people: people.length, friends, reachable, path, version: bundle.version });
