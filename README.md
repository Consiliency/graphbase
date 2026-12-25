# GraphBase

A TypeScript graph database abstraction layer with type-safe node/edge management and schema validation.

## Overview

GraphBase provides a clean, type-safe API for working with graph data structures in TypeScript applications. It supports schema validation, query operations and traversal algorithms on an in-memory store.

Perfect for applications that need to model interconnected data such as knowledge graphs, relationship networks, or dependency graphs.

## Features

- ✅ **Type-safe primitives** - Generic `Node<T>` and `Edge<T>` with full TypeScript support
- ✅ **JSON Schema validation** - Validate node and edge properties against schemas in strict mode
- ✅ **In-memory storage** - Fast Map-based storage for development and testing
- ✅ **Query operations** - Find nodes/edges by ID, type, or property filters
- ✅ **Graph traversal** - BFS traversal and shortest paths
- ✅ **Bundle import/export** - Serialize/deserialize graphs to JSON
- ✅ **Tested** - CI runs the test suite with 80% coverage minimums for each module, and checks the packed package through `import` and `require`

## Installation

GraphBase is not published to npm. With Node 20.19+ or 22.12+, build a package from this repository and install the file:

```bash
npm ci
npm pack
# then, in your project:
npm install /path/to/graphbase-0.1.0.tgz
```

## Quick Start

This is an ES module: use a `.ts` or `.mjs` file, or `"type": "module"`. In CommonJS, load the class with `const { Graph } = require('graphbase')`.

```typescript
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
```

By default (`strictValidation: false`), `addNode`, `addEdge`, `updateNode` and `updateEdge` do not check properties against schemas. In strict mode, `import()` checks bundle properties too. Formats such as `email` are checked only with `validateFormats: true` as well.

## Use Cases

- **Knowledge graphs** - Model concepts and relationships
- **Social networks** - Represent users and connections
- **Dependency graphs** - Track dependencies between components
- **Organizational charts** - Model hierarchies and reporting structures
- **Workflow graphs** - Represent process flows and state machines

## Documentation

- [Quick start](examples/quick-start.ts) - The example above as a file
- [Original specification](plain-english-spec.md) - Requirements as first written; its example predates the final API
- [Demo](demo.ts) - Comprehensive feature demonstration
- [Benchmarks](docs/benchmarks.md) - Sample timings at 1K, 10K and 100K nodes, and how to run them

## Status

**Phase 1 core functionality is complete.** Known limits:
- Data lives in memory only.
- Each traversal step scans every edge, so traversing a large graph is slow. See the [benchmarks](docs/benchmarks.md), and measure with your own data.
- Relationship constraints are recorded but not enforced, and exports leave them out.

See the [roadmap](specs/ROADMAP.md) for the status of each Phase 1 criterion.

## Roadmap

**Phase 2** (planned):
- File-based persistent storage
- Advanced path finding algorithms (Dijkstra, A*)
- Graph algorithms (PageRank, centrality)
- Performance optimization for large graphs

**Phase 3+** (future):
- Visualization support
- GraphQL API layer
- Database backends (Neo4j, ArangoDB)

## License

[MIT](LICENSE)
