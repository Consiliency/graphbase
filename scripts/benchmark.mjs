/**
 * Times common operations on the built package and prints a Markdown table.
 * Run it with: npm run build && npm run benchmark
 *
 * Nothing here passes or fails on speed. It fails only on a wrong result.
 */

import assert from 'node:assert/strict';
import { cpus } from 'node:os';
import { Graph } from '../dist/index.js';

const SIZES = [1_000, 10_000, 100_000];
const RUNS = 5;
const LOOKUPS = 1_000;
// Each step scans every edge, so 100K nodes would need about 2x10^10 checks.
const FULL_TRAVERSE_LIMIT = 10_000;

/** Every node has two outgoing edges: i to i+1 and i to 7i+1, both modulo the size. */
function createInput(size) {
  const nodes = [];
  const edges = [];
  for (let i = 0; i < size; i++) {
    nodes.push({ id: `n${i}`, type: i % 2 ? 'Company' : 'Person', properties: { index: i } });
    [i + 1, 7 * i + 1].forEach((target, k) => {
      const edge = { type: 'LINKS', source: `n${i}`, target: `n${target % size}`, properties: {} };
      edges.push({ id: `e${i}-${k}`, ...edge });
    });
  }
  return { nodes, edges };
}

function build({ nodes, edges }) {
  const graph = new Graph();
  for (const node of nodes) graph.addNode(node);
  for (const edge of edges) graph.addEdge(edge);
  return graph;
}

/** Runs once to warm up, then returns the median and maximum of the timed runs. */
function measure(run, verify) {
  const times = [];
  for (let i = 0; i <= RUNS; i++) {
    const start = performance.now();
    const result = run();
    const elapsed = performance.now() - start;
    verify(result);
    if (i > 0) times.push(elapsed);
  }
  times.sort((a, b) => a - b);
  return `${format(times[Math.floor(RUNS / 2)])} / ${format(times[RUNS - 1])}`;
}

const format = (ms) => ms.toFixed(ms < 10 ? 3 : 1);

function benchmark(size) {
  const input = createInput(size);
  const graph = build(input);
  const bundle = graph.export();
  // 7919 is prime, so these are spread over the graph without repeats
  const ids = Array.from({ length: LOOKUPS }, (_, i) => `n${(i * 7919) % size}`);
  const isComplete = (g) => assert.deepEqual([g.nodeCount, g.edgeCount], [size, size * 2]);

  return {
    'Build the graph': measure(() => build(input), isComplete),
    '1,000 `getNode` calls': measure(
      () => ids.filter((id) => graph.getNode(id)).length,
      (found) => assert.equal(found, LOOKUPS)
    ),
    '`findNodes` by type': measure(
      () => graph.findNodes({ type: 'Person' }),
      (found) => assert.equal(found.length, size / 2)
    ),
    '`traverse`, `maxDepth: 3`': measure(
      () => graph.traverse('n0', { maxDepth: 3 }),
      (found) => assert.ok(found.length > 3 && found.length <= 15)
    ),
    '`traverse`, whole graph':
      size > FULL_TRAVERSE_LIMIT
        ? 'not run'
        : measure(
            () => graph.traverse('n0'),
            (found) => assert.equal(found.length, size)
          ),
    '`export`': measure(
      () => graph.export(),
      (result) => assert.deepEqual([result.nodes.length, result.edges.length], [size, size * 2])
    ),
    '`import`': measure(() => {
      const target = new Graph();
      target.import(bundle);
      return target;
    }, isComplete),
  };
}

const started = performance.now();
const results = SIZES.map(benchmark);
const row = (cells) => `| ${cells.join(' | ')} |`;

console.log(`Node ${process.version}, ${cpus()[0]?.model ?? 'unknown CPU'}\n`);
console.log(`Milliseconds, median / maximum of ${RUNS} runs after one warm-up. Two edges for each node.\n`);
console.log(row(['Operation', ...SIZES.map((size) => `${size / 1_000}K nodes`)]));
console.log(row(['---', ...SIZES.map(() => '---:')]));
for (const name of Object.keys(results[0])) {
  console.log(row([name, ...results.map((result) => result[name])]));
}
console.log('\nThe whole-graph traverse was not run at 100K nodes: each step scans every edge,');
console.log('so it would need about 2x10^10 edge checks.');
console.log(`\nFinished in ${((performance.now() - started) / 1_000).toFixed(1)} s.`);
