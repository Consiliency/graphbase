# Benchmarks

One sample from a shared GitHub Actions runner, not a guarantee. Timings vary between machines and runs, so measure on your own hardware with your own data.

To run it, with Node 20.19+ or 22.12+:

```bash
npm ci
npm run build
npm run benchmark
```

CI runs it on every pull request. It fails on a wrong result, never on a slow one.

## Sample

Node v24.24.0 on an Intel Xeon Platinum 8573C, from [CI run 51710480646](https://github.com/Consiliency/graphbase/actions/runs/51710480646) on 2026-12-25. Times are in milliseconds, as median / maximum of five runs after one warm-up.

| Operation | 1K nodes | 10K nodes | 100K nodes |
| --- | ---: | ---: | ---: |
| Build the graph | 0.798 / 1.362 | 5.366 / 9.417 | 89.4 / 124.4 |
| 1,000 `getNode` calls | 0.069 / 0.123 | 0.066 / 0.070 | 0.089 / 0.202 |
| `findNodes` by type | 0.022 / 0.091 | 0.248 / 0.303 | 1.934 / 5.750 |
| `traverse`, `maxDepth: 3` | 0.112 / 0.167 | 1.187 / 1.230 | 12.1 / 18.5 |
| `traverse`, whole graph | 14.5 / 14.7 | 2560.3 / 2603.5 | not run |
| `export` | 4.576 / 5.137 | 47.4 / 51.4 | 445.4 / 573.9 |
| `import` | 2.218 / 2.339 | 11.0 / 11.4 | 175.8 / 197.4 |

The whole-graph traverse was not run at 100K nodes. Each step scans every edge, so it would need about 2x10^10 edge checks.

## What is measured

- Node `i` has edges to nodes `i + 1` and `7i + 1`, both modulo the number of nodes, so every run uses the same graph. There are two edges for each node.
- Half the nodes have the type that `findNodes` looks for.
- Building adds nodes and edges that already exist as objects. Building and importing start from an empty graph each time.
- Both traversals start at the first node and follow outgoing edges. With `maxDepth: 3` that reaches eight nodes.
- Strict validation is off, so no schemas are checked. `import` still checks the structure of the bundle.

The code is in [scripts/benchmark.mjs](../scripts/benchmark.mjs).
