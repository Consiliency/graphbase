/**
 * Subgraph extraction operations.
 *
 * @module operations/subgraph
 *
 * @remarks
 * Provides functions to extract subsets of the graph as independent graph structures.
 * Useful for:
 * - Extracting local neighborhoods around specific nodes
 * - Creating snapshots of traversal results
 * - Isolating portions of the graph for analysis
 *
 * @example
 * ```typescript
 * import { subgraph } from './operations/subgraph.js';
 * import { traverse } from './operations/traverse.js';
 *
 * // Extract subgraph from traversal
 * const visited = traverse(storage, 'A', { maxDepth: 2 });
 * const sub = subgraph(storage, visited);
 * ```
 */

import type { Storage } from '../storage/index.js';
import type { Node, Edge, GraphData } from '../types/index.js';

/**
 * Extract a subgraph containing only the specified nodes and edges between them.
 *
 * @param storage - The storage instance to extract from
 * @param nodeIds - Array of node IDs to include in the subgraph
 * @returns GraphData containing the nodes and edges within the subgraph
 *
 * @remarks
 * - Only nodes with IDs in the nodeIds array are included
 * - Only edges where both source AND target are in nodeIds are included
 * - Non-existent and repeated node IDs are silently ignored
 * - The returned GraphData is a new object (not a reference to storage data).
 *   Nested arrays, plain objects and dates are copied; other objects, such as
 *   class instances, are shared.
 *
 * @example
 * ```typescript
 * // Extract specific nodes
 * const sub = subgraph(storage, ['A', 'B', 'C']);
 *
 * // Extract from traversal result
 * const visited = traverse(storage, 'A', { maxDepth: 2 });
 * const localGraph = subgraph(storage, visited);
 *
 * // Extract single node (no edges)
 * const isolated = subgraph(storage, ['A']);
 * ```
 */
export function subgraph(storage: Storage, nodeIds: string[]): GraphData {
  // Create a set for O(1) lookup
  const nodeIdSet = new Set(nodeIds);

  // Collect nodes that exist
  const nodes: Node<Record<string, unknown>>[] = [];
  for (const nodeId of nodeIdSet) {
    const node = storage.getNode(nodeId);
    if (node) {
      // Create a copy of the node to avoid mutations
      nodes.push({
        id: node.id,
        type: node.type,
        properties: copyProperties(node.properties ?? {}),
      });
    }
  }

  // Collect edges where both endpoints are in the subgraph
  const edges: Edge<Record<string, unknown>>[] = [];
  const allEdges = storage.getAllEdges();

  for (const edge of allEdges) {
    if (nodeIdSet.has(edge.source) && nodeIdSet.has(edge.target)) {
      // Create a copy of the edge to avoid mutations
      edges.push({
        id: edge.id,
        type: edge.type,
        source: edge.source,
        target: edge.target,
        properties: copyProperties(edge.properties ?? {}),
      });
    }
  }

  return { nodes, edges };
}

/**
 * Copies a properties object, including nested arrays, plain objects and dates.
 *
 * @internal
 */
function copyProperties(properties: Record<string, unknown>): Record<string, unknown> {
  const copies = new Map<object, unknown>();

  const copy = (value: unknown): unknown => {
    if (value === null || typeof value !== 'object') {
      return value;
    }
    if (copies.has(value)) {
      return copies.get(value);
    }
    const prototype = Object.getPrototypeOf(value) as object | null;
    if (prototype === Date.prototype) {
      const date = new Date(value as Date);
      copies.set(value, date);
      return date;
    }
    if (Array.isArray(value) && prototype === Array.prototype) {
      const items: unknown[] = [];
      copies.set(value, items);
      items.length = value.length;
      value.forEach((item, index) => {
        items[index] = copy(item);
      });
      return items;
    }
    return prototype === Object.prototype || prototype === null ? copyObject(value, prototype) : value;
  };

  const copyObject = (value: object, prototype: object | null): Record<string, unknown> => {
    const result = Object.create(prototype) as Record<string, unknown>;
    copies.set(value, result);
    for (const key of Reflect.ownKeys(value)) {
      if (!Object.prototype.propertyIsEnumerable.call(value, key)) {
        continue;
      }
      // Plain assignment would lose a key named __proto__
      Object.defineProperty(result, key, {
        value: copy((value as Record<PropertyKey, unknown>)[key]),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return result;
  };

  return copyObject(properties, Object.prototype);
}
