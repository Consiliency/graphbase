/**
 * @file Graph class - main API facade for the graph database abstraction layer
 * @description High-level Graph class that integrates storage, schema, operations, and bundle modules
 *
 * @module core/Graph
 */

import type { Node, Edge, GraphData, Relationship, NodeFilter, EdgeFilter } from '../types/index.js';
import type { SchemaDefinition, ValidationResult, ValidatorOptions } from '../schema/index.js';
import { SchemaRegistry, Validator } from '../schema/index.js';
import type { Storage } from '../storage/index.js';
import { createStorage, StorageBackend } from '../storage/index.js';
import {
  findNodes as opsFindNodes,
  findEdges as opsFindEdges,
  traverse as opsTraverse,
  neighbors as opsNeighbors,
  degree as opsDegree,
  findPath as opsFindPath,
  subgraph as opsSubgraph,
} from '../operations/index.js';
import type { TraverseDirection, TraverseOptions, FindPathOptions } from '../operations/index.js';
import type { Bundle, BundleSchemas, ExportOptions as BundleExportOptions, ImportOptions as BundleImportOptions, ImportResult } from '../bundle/index.js';
import { BundleImportError, exportBundle, importBundle } from '../bundle/index.js';
import { assertValidBundle } from '../bundle/importer.js';

/**
 * Options for configuring the Graph instance.
 *
 * @example
 * ```typescript
 * const graph = new Graph({
 *   strictValidation: true,
 *   validateFormats: true,
 * });
 * ```
 */
export interface GraphOptions {
  /**
   * When true, `addNode`, `addEdge`, `updateNode`, `updateEdge` and `import`
   * throw if a type has no registered schema or the properties do not match it.
   * When false (default), they do not check properties, even for types that
   * have a schema.
   * @default false
   */
  strictValidation?: boolean;

  /**
   * When true, validates string formats (email, date, uri, etc.).
   * Takes effect only with `strictValidation`.
   * @default false
   */
  validateFormats?: boolean;

  /**
   * Storage backend to use.
   * @default StorageBackend.Memory
   */
  storageBackend?: StorageBackend;
}

/**
 * Options for exporting the graph to a bundle.
 *
 * @example
 * ```typescript
 * const bundle = graph.export({
 *   includeSchemas: true,
 *   metadata: { name: 'My Graph' }
 * });
 * ```
 */
export interface ExportOptions {
  /**
   * Include registered schemas in the bundle.
   * @default false
   */
  includeSchemas?: boolean;

  /**
   * Metadata to include in the bundle.
   */
  metadata?: {
    name?: string;
    description?: string;
    createdAt?: string;
    custom?: Record<string, unknown>;
  };
}

/**
 * Options for importing a bundle into the graph.
 *
 * @example
 * ```typescript
 * graph.import(bundle, {
 *   importSchemas: true,
 *   merge: false
 * });
 * ```
 */
export interface ImportOptions {
  /**
   * Import schemas from the bundle into the graph's registry.
   * Without `merge`, they replace all registered schemas. A bundle with no
   * `schemas` field keeps the registered ones, because `export()` omits schemas
   * by default. Without `merge`, `schemas: {}` clears them.
   * @default false
   */
  importSchemas?: boolean;

  /**
   * Merge with existing data instead of replacing. Edges in the bundle may then
   * reference nodes already in the graph.
   * @default false
   */
  merge?: boolean;

  /**
   * Skip bundle validation before import, including the property checks that
   * `strictValidation` adds.
   * @default false
   */
  skipValidation?: boolean;
}

/**
 * Graph provides a high-level API for working with graph data.
 *
 * @remarks
 * The Graph class serves as the main entry point for the graph database abstraction layer.
 * It integrates all underlying modules:
 * - Storage: Persistence of nodes and edges
 * - Schema: JSON Schema validation for properties
 * - Operations: Graph traversal and path finding
 * - Bundle: Import/export to JSON format
 *
 * Graph keeps the objects you add or import, not copies, and returns those same
 * objects. Do not edit `id`, `type`, `source` or `target` in place, and note that
 * editing `properties` in place skips strict validation. Pass a new object to
 * `updateNode` or `updateEdge` instead.
 *
 * @example
 * ```typescript
 * import { Graph } from './core/Graph.js';
 *
 * // Create a graph
 * const graph = new Graph();
 *
 * // Register schemas
 * graph.registerSchema('Person', {
 *   type: 'object',
 *   properties: {
 *     name: { type: 'string' },
 *     age: { type: 'number' }
 *   },
 *   required: ['name']
 * });
 *
 * // Add nodes and edges
 * graph.addNode({ id: 'p1', type: 'Person', properties: { name: 'Alice', age: 30 } });
 * graph.addNode({ id: 'p2', type: 'Person', properties: { name: 'Bob', age: 25 } });
 * graph.addEdge({ id: 'e1', type: 'KNOWS', source: 'p1', target: 'p2', properties: {} });
 *
 * // Query and traverse
 * const people = graph.findNodes({ type: 'Person' });
 * const path = graph.findPath('p1', 'p2');
 *
 * // Export to bundle
 * const bundle = graph.export({ includeSchemas: true });
 * ```
 */
export class Graph {
  /**
   * The storage backend for nodes and edges.
   */
  private readonly storage: Storage;

  /**
   * The schema registry for node and edge type schemas.
   */
  private readonly schemaRegistry: SchemaRegistry;

  /**
   * The validator for schema validation.
   */
  private readonly validator: Validator;

  /**
   * Options for this graph's validators.
   */
  private readonly validatorOptions: ValidatorOptions;

  /**
   * Whether strict validation mode is enabled.
   */
  private readonly strictValidation: boolean;

  /**
   * Map of relationship types to their definitions.
   */
  private readonly relationships: Map<string, Relationship>;

  /**
   * Creates a new Graph instance.
   *
   * @param options - Configuration options for the graph
   *
   * @example
   * ```typescript
   * // Create with default options
   * const graph = new Graph();
   *
   * // Create with strict validation
   * const strictGraph = new Graph({ strictValidation: true });
   * ```
   */
  constructor(options: GraphOptions = {}) {
    const {
      strictValidation = false,
      validateFormats = false,
      storageBackend = StorageBackend.Memory,
    } = options;

    this.strictValidation = strictValidation;
    this.storage = createStorage({ backend: storageBackend });
    this.schemaRegistry = new SchemaRegistry();

    this.validatorOptions = {
      strict: strictValidation,
      validateFormats,
    };
    this.validator = new Validator(this.schemaRegistry, this.validatorOptions);

    this.relationships = new Map();
  }

  // ============================================================
  // Node Operations
  // ============================================================

  /**
   * Adds a node to the graph.
   *
   * @param node - The node to add
   * @throws Error if node ID already exists
   * @throws Error if validation fails in strict mode
   *
   * @example
   * ```typescript
   * graph.addNode({
   *   id: 'person-1',
   *   type: 'Person',
   *   properties: { name: 'Alice', age: 30 }
   * });
   * ```
   */
  addNode<T extends Record<string, unknown>>(node: Node<T>): void {
    // Validate if strict mode is enabled
    if (this.strictValidation) {
      this.validator.validateNodeOrThrow(node as Node<Record<string, unknown>>);
    }

    this.storage.addNode(node);
  }

  /**
   * Gets a node by its ID.
   *
   * @param id - The node ID to look up
   * @returns The node if found, undefined otherwise
   *
   * @remarks
   * This is the stored object, not a copy. To change it, pass a new object to
   * `updateNode`.
   *
   * @example
   * ```typescript
   * const node = graph.getNode('person-1');
   * if (node) {
   *   console.log(node.properties.name);
   * }
   * ```
   */
  getNode(id: string): Node<Record<string, unknown>> | undefined {
    return this.storage.getNode(id);
  }

  /**
   * Replaces the node that has the same ID.
   *
   * @param node - The new node
   * @throws Error if the node doesn't exist
   * @throws ValidationError if validation fails in strict mode
   *
   * @remarks
   * The whole node is replaced: properties are not merged. The node keeps its
   * edges, even if its type changes. If this throws, the stored node is not
   * replaced.
   *
   * Pass a new object, as in the example. Editing the object from `getNode`
   * changes the graph at once, even if validation then rejects it.
   *
   * @example
   * ```typescript
   * const node = graph.getNode('person-1');
   * if (node) {
   *   graph.updateNode({ ...node, properties: { ...node.properties, age: 31 } });
   * }
   * ```
   */
  updateNode<T extends Record<string, unknown>>(node: Node<T>): void {
    // Validate if strict mode is enabled
    if (this.strictValidation) {
      this.validator.validateNodeOrThrow(node as Node<Record<string, unknown>>);
    }

    this.storage.updateNode(node);
  }

  /**
   * Removes a node from the graph.
   *
   * @param id - The ID of the node to remove
   * @returns True if the node was removed, false if it didn't exist
   *
   * @remarks
   * Removing a node also removes all edges connected to it.
   *
   * @example
   * ```typescript
   * if (graph.removeNode('person-1')) {
   *   console.log('Node removed');
   * }
   * ```
   */
  removeNode(id: string): boolean {
    return this.storage.deleteNode(id);
  }

  /**
   * Finds nodes matching the given filter criteria.
   *
   * @param filter - Optional filter criteria
   * @returns Array of matching nodes
   *
   * @remarks
   * Property values are compared with `===`, so arrays and objects match only by
   * reference.
   *
   * @example
   * ```typescript
   * // Find all Person nodes
   * const people = graph.findNodes({ type: 'Person' });
   *
   * // Find nodes with specific properties
   * const adults = graph.findNodes({
   *   type: 'Person',
   *   properties: { isAdult: true }
   * });
   * ```
   */
  findNodes(filter?: NodeFilter): Node<Record<string, unknown>>[] {
    return opsFindNodes(this.storage, filter);
  }

  /**
   * Checks if a node with the given ID exists.
   *
   * @param id - The node ID to check
   * @returns True if the node exists
   */
  hasNode(id: string): boolean {
    return this.storage.hasNode(id);
  }

  /**
   * Gets the total number of nodes in the graph.
   */
  get nodeCount(): number {
    return this.storage.nodeCount();
  }

  // ============================================================
  // Edge Operations
  // ============================================================

  /**
   * Adds an edge to the graph.
   *
   * @param edge - The edge to add
   * @throws Error if edge ID already exists
   * @throws Error if source or target node doesn't exist
   * @throws Error if validation fails in strict mode
   *
   * @example
   * ```typescript
   * graph.addEdge({
   *   id: 'edge-1',
   *   type: 'KNOWS',
   *   source: 'person-1',
   *   target: 'person-2',
   *   properties: { since: '2020-01-01' }
   * });
   * ```
   */
  addEdge<T extends Record<string, unknown>>(edge: Edge<T>): void {
    // Validate edge properties if strict mode is enabled
    if (this.strictValidation) {
      this.validator.validateEdgeOrThrow(edge as Edge<Record<string, unknown>>);
    }

    // Registered relationships are not enforced.
    // The storage layer will throw if source/target nodes don't exist
    this.storage.addEdge(edge);
  }

  /**
   * Gets an edge by its ID.
   *
   * @param id - The edge ID to look up
   * @returns The edge if found, undefined otherwise
   *
   * @remarks
   * This is the stored object, not a copy. To change it, pass a new object to
   * `updateEdge`.
   *
   * @example
   * ```typescript
   * const edge = graph.getEdge('edge-1');
   * if (edge) {
   *   console.log(`${edge.source} -> ${edge.target}`);
   * }
   * ```
   */
  getEdge(id: string): Edge<Record<string, unknown>> | undefined {
    return this.storage.getEdge(id);
  }

  /**
   * Replaces the edge that has the same ID.
   *
   * @param edge - The new edge
   * @throws Error if the edge doesn't exist
   * @throws Error if source or target node doesn't exist
   * @throws ValidationError if validation fails in strict mode
   *
   * @remarks
   * The whole edge is replaced: properties are not merged. Its type, source and
   * target may change. If this throws, the stored edge is not replaced.
   *
   * Pass a new object, as in the example. Editing the object from `getEdge`
   * changes the graph at once, even if validation then rejects it.
   *
   * @example
   * ```typescript
   * const edge = graph.getEdge('edge-1');
   * if (edge) {
   *   graph.updateEdge({ ...edge, target: 'person-3' });
   * }
   * ```
   */
  updateEdge<T extends Record<string, unknown>>(edge: Edge<T>): void {
    // Validate edge properties if strict mode is enabled
    if (this.strictValidation) {
      this.validator.validateEdgeOrThrow(edge as Edge<Record<string, unknown>>);
    }

    // The storage layer will throw if the edge or its source/target nodes don't exist
    this.storage.updateEdge(edge);
  }

  /**
   * Removes an edge from the graph.
   *
   * @param id - The ID of the edge to remove
   * @returns True if the edge was removed, false if it didn't exist
   *
   * @example
   * ```typescript
   * if (graph.removeEdge('edge-1')) {
   *   console.log('Edge removed');
   * }
   * ```
   */
  removeEdge(id: string): boolean {
    return this.storage.deleteEdge(id);
  }

  /**
   * Finds edges matching the given filter criteria.
   *
   * @param filter - Optional filter criteria
   * @returns Array of matching edges
   *
   * @remarks
   * Property values are compared with `===`, so arrays and objects match only by
   * reference.
   *
   * @example
   * ```typescript
   * // Find all KNOWS edges
   * const knows = graph.findEdges({ type: 'KNOWS' });
   *
   * // Find edges from a specific node
   * const outgoing = graph.findEdges({ source: 'person-1' });
   * ```
   */
  findEdges(filter?: EdgeFilter): Edge<Record<string, unknown>>[] {
    return opsFindEdges(this.storage, filter);
  }

  /**
   * Checks if an edge with the given ID exists.
   *
   * @param id - The edge ID to check
   * @returns True if the edge exists
   */
  hasEdge(id: string): boolean {
    return this.storage.hasEdge(id);
  }

  /**
   * Gets the total number of edges in the graph.
   */
  get edgeCount(): number {
    return this.storage.edgeCount();
  }

  // ============================================================
  // Schema Operations
  // ============================================================

  /**
   * Registers a JSON Schema for a node type.
   *
   * @param nodeType - The node type name
   * @param schema - The JSON Schema definition
   *
   * @example
   * ```typescript
   * graph.registerSchema('Person', {
   *   type: 'object',
   *   properties: {
   *     name: { type: 'string', minLength: 1 },
   *     age: { type: 'number', minimum: 0 }
   *   },
   *   required: ['name']
   * });
   * ```
   */
  registerSchema(nodeType: string, schema: SchemaDefinition): void {
    this.schemaRegistry.registerNodeSchema(nodeType, schema);
    // Other schemas may reference this one, so recompile them all
    this.validator.clearCache();
  }

  /**
   * Registers a JSON Schema for an edge type.
   *
   * @param edgeType - The edge type name
   * @param schema - The JSON Schema definition
   *
   * @example
   * ```typescript
   * graph.registerEdgeSchema('KNOWS', {
   *   type: 'object',
   *   properties: {
   *     since: { type: 'string' },
   *     strength: { type: 'number', minimum: 0, maximum: 1 }
   *   }
   * });
   * ```
   */
  registerEdgeSchema(edgeType: string, schema: SchemaDefinition): void {
    this.schemaRegistry.registerEdgeSchema(edgeType, schema);
    // Other schemas may reference this one, so recompile them all
    this.validator.clearCache();
  }

  /**
   * Records a relationship definition.
   *
   * @param relationship - The relationship definition
   *
   * @remarks
   * Relationships describe which node types an edge type connects.
   * They are recorded for `hasRelationship` only. Edges that do not match are
   * accepted in both permissive and strict mode.
   *
   * @example
   * ```typescript
   * graph.registerRelationship({
   *   type: 'KNOWS',
   *   sourceType: 'Person',
   *   targetType: 'Person'
   * });
   * ```
   */
  registerRelationship(relationship: Relationship): void {
    this.relationships.set(relationship.type, relationship);
  }

  /**
   * Checks if a schema is registered for a node type.
   *
   * @param nodeType - The node type to check
   * @returns True if a schema is registered
   */
  hasSchema(nodeType: string): boolean {
    return this.schemaRegistry.hasNodeSchema(nodeType);
  }

  /**
   * Checks if a schema is registered for an edge type.
   *
   * @param edgeType - The edge type to check
   * @returns True if a schema is registered
   */
  hasEdgeSchema(edgeType: string): boolean {
    return this.schemaRegistry.hasEdgeSchema(edgeType);
  }

  /**
   * Checks if a relationship is registered for an edge type.
   *
   * @param edgeType - The edge type to check
   * @returns True if a relationship is registered
   */
  hasRelationship(edgeType: string): boolean {
    return this.relationships.has(edgeType);
  }

  // ============================================================
  // Graph Operations
  // ============================================================

  /**
   * Traverses the graph starting from a given node.
   *
   * @param startNodeId - The ID of the node to start from
   * @param options - Traversal options
   * @returns Array of visited node IDs in BFS order
   * @throws Error if the start node doesn't exist
   *
   * @example
   * ```typescript
   * // Traverse all reachable nodes
   * const visited = graph.traverse('person-1');
   *
   * // Traverse with depth limit
   * const nearby = graph.traverse('person-1', { maxDepth: 2 });
   *
   * // Traverse in both directions
   * const connected = graph.traverse('person-1', {
   *   direction: TraverseDirection.Both
   * });
   * ```
   */
  traverse(startNodeId: string, options?: TraverseOptions): string[] {
    return opsTraverse(this.storage, startNodeId, options);
  }

  /**
   * Finds the nodes that share an edge with a node.
   *
   * @param nodeId - The node ID
   * @param direction - Which edges to follow (default: outgoing)
   * @returns Array of node IDs without repeats. A node with an edge to itself is
   * its own neighbor
   * @throws Error if the node doesn't exist
   *
   * @example
   * ```typescript
   * const follows = graph.neighbors('person-1');
   * const followers = graph.neighbors('person-1', TraverseDirection.Incoming);
   * ```
   */
  neighbors(nodeId: string, direction?: TraverseDirection): string[] {
    return opsNeighbors(this.storage, nodeId, direction);
  }

  /**
   * Counts the edges of a node.
   *
   * @param nodeId - The node ID
   * @param direction - Which edges to count (default: outgoing)
   * @returns The number of edges
   * @throws Error if the node doesn't exist
   *
   * @remarks
   * With `TraverseDirection.Both`, an edge from a node to itself counts twice.
   *
   * @example
   * ```typescript
   * const connections = graph.degree('person-1', TraverseDirection.Both);
   * ```
   */
  degree(nodeId: string, direction?: TraverseDirection): number {
    return opsDegree(this.storage, nodeId, direction);
  }

  /**
   * Finds the shortest path between two nodes.
   *
   * @param sourceId - The source node ID
   * @param targetId - The target node ID
   * @param options - Path finding options
   * @returns Array of node IDs representing the path, or null if no path exists
   * @throws Error if source or target node doesn't exist
   *
   * @example
   * ```typescript
   * const path = graph.findPath('person-1', 'person-3');
   * if (path) {
   *   console.log('Path:', path.join(' -> '));
   * } else {
   *   console.log('No path found');
   * }
   * ```
   */
  findPath(sourceId: string, targetId: string, options?: FindPathOptions): string[] | null {
    return opsFindPath(this.storage, sourceId, targetId, options);
  }

  /**
   * Copies some of the nodes, and the edges between them.
   *
   * @param nodeIds - The IDs of the nodes to include. Unknown IDs are ignored
   * @returns The copied nodes and edges
   *
   * @remarks
   * Class instances in properties are shared, not copied.
   *
   * Add a `version` to import the result as a bundle, as in the example. It has no
   * schemas, and it is not in the canonical form that `export()` writes. For that,
   * import it into a new graph and export that graph.
   *
   * @example
   * ```typescript
   * const nearby = graph.subgraph(graph.traverse('person-1', { maxDepth: 2 }));
   * const other = new Graph();
   * other.import({ version: BUNDLE_VERSION, ...nearby });
   * ```
   */
  subgraph(nodeIds: string[]): GraphData {
    return opsSubgraph(this.storage, nodeIds);
  }

  // ============================================================
  // Bundle Operations
  // ============================================================

  /**
   * Exports the graph to a bundle.
   *
   * @param options - Export options
   * @returns A bundle containing all graph data
   *
   * @example
   * ```typescript
   * const bundle = graph.export({
   *   includeSchemas: true,
   *   metadata: { name: 'My Graph' }
   * });
   *
   * // Serialize to JSON
   * const json = JSON.stringify(bundle, null, 2);
   * ```
   */
  export(options: ExportOptions = {}): Bundle {
    const { includeSchemas = false, metadata } = options;

    const bundleOptions: BundleExportOptions = {
      metadata,
    };

    if (includeSchemas) {
      bundleOptions.schemaRegistry = this.schemaRegistry;
    }

    return exportBundle(this.storage, bundleOptions);
  }

  /**
   * Imports a bundle into the graph.
   *
   * @param bundle - The bundle to import
   * @param options - Import options
   * @returns Import result with counts
   * @throws BundleImportError if import fails
   *
   * @remarks
   * With `strictValidation`, every node and edge is checked before the graph is
   * changed, using the schemas that will apply after the import.
   * A merge can still fail part-way if an ID is already in the graph.
   *
   * @example
   * ```typescript
   * const bundle = JSON.parse(jsonString) as Bundle;
   *
   * const result = graph.import(bundle, {
   *   importSchemas: true,
   *   merge: false
   * });
   *
   * console.log(`Imported ${result.nodesImported} nodes`);
   * ```
   */
  import(bundle: Bundle, options: ImportOptions = {}): ImportResult {
    const { importSchemas = false, merge = false, skipValidation = false } = options;

    const bundleOptions: BundleImportOptions = {
      merge,
      skipValidation,
    };

    if (importSchemas) {
      bundleOptions.schemaRegistry = this.schemaRegistry;
    }

    if (this.strictValidation && !skipValidation) {
      assertValidBundle(this.storage, bundle, merge);
      this.assertBundleMatchesSchemas(bundle, importSchemas, merge);
      bundleOptions.skipValidation = true;
    }

    try {
      return importBundle(this.storage, bundle, bundleOptions);
    } finally {
      // Even a failed import may have replaced schemas
      if (importSchemas) {
        this.validator.clearCache();
      }
    }
  }

  /**
   * Checks bundle properties against the schemas that will apply after import.
   *
   * @throws BundleImportError describing the first node or edge that does not match
   */
  private assertBundleMatchesSchemas(bundle: Bundle, importSchemas: boolean, merge: boolean): void {
    const schemas = importSchemas ? bundle.schemas : undefined;
    const validator = schemas ? this.createImportValidator(schemas, merge) : this.validator;
    const check = (kind: 'node' | 'edge', index: number, id: string, result: ValidationResult) => {
      if (!result.valid) {
        const [{ path, message }] = result.errors;
        throw new BundleImportError(
          `Bundle validation failed: ${kind} '${id}': ${path ? `${path} ` : ''}${message}`,
          `${kind}s[${index}]`
        );
      }
    };
    bundle.nodes.forEach((node, i) => check('node', i, node.id, validator.validateNode(node)));
    bundle.edges.forEach((edge, i) => check('edge', i, edge.id, validator.validateEdge(edge)));
  }

  /**
   * Creates a validator for the schemas that will be registered after an import.
   */
  private createImportValidator(schemas: BundleSchemas, merge: boolean): Validator {
    const registry = new SchemaRegistry();

    // Without merge, imported schemas replace the registered ones
    if (merge) {
      for (const type of this.schemaRegistry.listNodeTypes()) {
        registry.registerNodeSchema(type, this.schemaRegistry.getNodeSchema(type)!);
      }
      for (const type of this.schemaRegistry.listEdgeTypes()) {
        registry.registerEdgeSchema(type, this.schemaRegistry.getEdgeSchema(type)!);
      }
    }
    for (const [type, schema] of Object.entries(schemas.nodes ?? {})) {
      registry.registerNodeSchema(type, schema);
    }
    for (const [type, schema] of Object.entries(schemas.edges ?? {})) {
      registry.registerEdgeSchema(type, schema);
    }

    return new Validator(registry, this.validatorOptions);
  }

  // ============================================================
  // Utility Methods
  // ============================================================

  /**
   * Clears all nodes and edges from the graph.
   *
   * @remarks
   * This does not clear registered schemas or relationships.
   *
   * @example
   * ```typescript
   * graph.clear();
   * console.log(graph.nodeCount); // 0
   * ```
   */
  clear(): void {
    this.storage.clear();
  }
}
