/**
 * Strict consumer type-contract checks against the emitted public package-root
 * declarations (`dist/index.d.ts` via package.json `"exports"`).
 *
 * Replaces the 31 runtime literal type examples formerly in:
 * - tests/unit/types.test.ts (25 cases)
 * - tests/unit/bundle.test.ts (4 Bundle literal cases)
 * - tests/unit/schema.test.ts (2 ValidationResult literal cases)
 */

import { BUNDLE_VERSION, TraverseDirection } from 'graphbase';
import type {
  Bundle,
  BundleMetadata,
  BundleSchemas,
  BundleVersion,
  Edge,
  EdgeFilter,
  Graph,
  GraphData,
  Node,
  NodeFilter,
  Relationship,
  SchemaDefinition,
  ValidationErrorDetail,
  ValidationResult,
} from 'graphbase';

type Assert<T extends true> = T;
type IsExact<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

// --- Node<T> ---
interface PersonProps { name: string; age: number; }
interface EmptyProps {}
interface BasicProps { value: string; }
interface StrictProps { required: string; }

const personNode: Node<PersonProps> = { id: 'person-1', type: 'Person', properties: { name: 'Alice', age: 30 } };
const emptyPropsNode: Node<EmptyProps> = { id: 'test-1', type: 'Test', properties: {} };
const strictNode: Node<StrictProps> = { id: 'strict-1', type: 'Strict', properties: { required: 'value' } };
// Consumer extension via local intersection
const nodeWithMetadata: Node<BasicProps> & { metadata?: Record<string, unknown> } = {
  id: 'node-1',
  type: 'Basic',
  properties: { value: 'test' },
  metadata: { createdAt: '2025-12-30' },
};

type _NodeChecks = [
  Assert<IsExact<typeof personNode.id, string>>,
  Assert<IsExact<typeof personNode.type, string>>,
  Assert<IsExact<typeof personNode.properties.name, string>>,
  Assert<IsExact<typeof personNode.properties.age, number>>,
  Assert<IsExact<typeof strictNode.properties.required, string>>,
  Assert<IsExact<Node['properties'], Record<string, unknown>>>,
  Assert<IsExact<typeof nodeWithMetadata.metadata, Record<string, unknown> | undefined>>,
];

// @ts-expect-error Node requires id
const _nodeMissingId: Node<EmptyProps> = { type: 'Test', properties: {} };
// @ts-expect-error Node requires type
const _nodeMissingType: Node<EmptyProps> = { id: 'n1', properties: {} };
// @ts-expect-error Node requires properties
const _nodeMissingProps: Node<EmptyProps> = { id: 'n1', type: 'Test' };
// @ts-expect-error Node id must be string
const _nodeBadId: Node<EmptyProps> = { id: 123, type: 'Test', properties: {} };
// @ts-expect-error Node<StrictProps> requires properties.required
const _nodeMissingGenericProp: Node<StrictProps> = { id: 'strict-2', type: 'Strict', properties: {} };
// @ts-expect-error PersonProps.age must be number
const _nodeWrongGenericProp: Node<PersonProps> = { id: 'p2', type: 'Person', properties: { name: 'Alice', age: 'thirty' } };

// --- Edge<T> ---
interface EdgeProps { weight: number; label: string; }
interface StrictEdgeProps { weight: number; }

const typedEdge: Edge<EdgeProps> = {
  id: 'edge-1',
  type: 'CONNECTS',
  source: 'node-1',
  target: 'node-2',
  properties: { weight: 1.5, label: 'connection' },
};
const emptyPropsEdge: Edge<EmptyProps> = { id: 'edge-1', type: 'LINKS', source: 'a', target: 'b', properties: {} };
const strictEdge: Edge<StrictEdgeProps> = { id: 'edge-1', type: 'WEIGHTED', source: 'a', target: 'b', properties: { weight: 2.5 } };

type _EdgeChecks = [
  Assert<IsExact<typeof typedEdge.id, string>>,
  Assert<IsExact<typeof typedEdge.type, string>>,
  Assert<IsExact<typeof typedEdge.source, string>>,
  Assert<IsExact<typeof typedEdge.target, string>>,
  Assert<IsExact<typeof typedEdge.properties.weight, number>>,
  Assert<IsExact<typeof typedEdge.properties.label, string>>,
  Assert<IsExact<typeof strictEdge.properties.weight, number>>,
  Assert<IsExact<Edge['properties'], Record<string, unknown>>>,
];

// @ts-expect-error Edge requires id
const _edgeMissingId: Edge<EmptyProps> = { type: 'L', source: 'a', target: 'b', properties: {} };
// @ts-expect-error Edge requires type
const _edgeMissingType: Edge<EmptyProps> = { id: 'e1', source: 'a', target: 'b', properties: {} };
// @ts-expect-error Edge requires source
const _edgeMissingSource: Edge<EmptyProps> = { id: 'e1', type: 'L', target: 'b', properties: {} };
// @ts-expect-error Edge requires target
const _edgeMissingTarget: Edge<EmptyProps> = { id: 'e1', type: 'L', source: 'a', properties: {} };
// @ts-expect-error Edge requires properties
const _edgeMissingProps: Edge<EmptyProps> = { id: 'e1', type: 'L', source: 'a', target: 'b' };
// @ts-expect-error Edge source must be string
const _edgeBadSource: Edge<EmptyProps> = { id: 'e1', type: 'L', source: 42, target: 'b', properties: {} };
// @ts-expect-error Edge<StrictEdgeProps> requires properties.weight
const _edgeMissingGenericProp: Edge<StrictEdgeProps> = { id: 'e2', type: 'WEIGHTED', source: 'a', target: 'b', properties: {} };
// @ts-expect-error StrictEdgeProps.weight must be number
const _edgeWrongGenericProp: Edge<StrictEdgeProps> = { id: 'e3', type: 'WEIGHTED', source: 'a', target: 'b', properties: { weight: 'heavy' } };

// --- Relationship ---
const sameTypeRel: Relationship = { type: 'KNOWS', sourceType: 'Person', targetType: 'Person' };
const crossTypeRel: Relationship = { type: 'AUTHORED', sourceType: 'Person', targetType: 'Book' };
// Consumer extension via local intersection
const relWithDesc: Relationship & { description?: string } = {
  type: 'MANAGES',
  sourceType: 'Manager',
  targetType: 'Employee',
  description: 'Management hierarchy',
};

type _RelChecks = [
  Assert<IsExact<Relationship['type'], string>>,
  Assert<IsExact<Relationship['sourceType'], string>>,
  Assert<IsExact<Relationship['targetType'], string>>,
  Assert<IsExact<typeof relWithDesc.description, string | undefined>>,
];

// @ts-expect-error Relationship requires type
const _relMissingType: Relationship = { sourceType: 'Person', targetType: 'Person' };
// @ts-expect-error Relationship requires sourceType
const _relMissingSource: Relationship = { type: 'KNOWS', targetType: 'Person' };
// @ts-expect-error Relationship requires targetType
const _relMissingTarget: Relationship = { type: 'KNOWS', sourceType: 'Person' };
// @ts-expect-error Relationship sourceType must be string
const _relBadSource: Relationship = { type: 'KNOWS', sourceType: 123, targetType: 'Person' };

// --- GraphData ---
const populatedGraph: GraphData = {
  nodes: [{ id: 'n1', type: 'A', properties: {} }, { id: 'n2', type: 'B', properties: {} }],
  edges: [{ id: 'e1', type: 'LINKS', source: 'n1', target: 'n2', properties: {} }],
};
const emptyGraph: GraphData = { nodes: [], edges: [] };

// Heterogeneous typed nodes assigned directly to GraphData without casts
type HeterogeneousPerson = { name: string };
type HeterogeneousBook = { title: string };
const heterogeneousPerson: Node<HeterogeneousPerson> = { id: 'p1', type: 'Person', properties: { name: 'Alice' } };
const heterogeneousBook: Node<HeterogeneousBook> = { id: 'b1', type: 'Book', properties: { title: '1984' } };
const heterogeneousGraph: GraphData = { nodes: [heterogeneousPerson, heterogeneousBook], edges: [] };

type _GraphChecks = [
  Assert<IsExact<GraphData['nodes'], Node<Record<string, unknown>>[]>>,
  Assert<IsExact<GraphData['edges'], Edge<Record<string, unknown>>[]>>,
];

// @ts-expect-error GraphData requires nodes
const _graphMissingNodes: GraphData = { edges: [] };
// @ts-expect-error GraphData requires edges
const _graphMissingEdges: GraphData = { nodes: [] };
// @ts-expect-error GraphData nodes elements require properties
const _graphBadNode: GraphData = { nodes: [{ id: 'n1', type: 'A' }], edges: [] };
// @ts-expect-error GraphData edges elements require target
const _graphBadEdge: GraphData = { nodes: [], edges: [{ id: 'e1', type: 'L', source: 'n1', properties: {} }] };

// --- Graph.updateNode & Graph.updateEdge ---
declare const graph: Graph;
const heterogeneousEdge: Edge<{ year: number }> = {
  id: 'e1', type: 'WROTE', source: 'p1', target: 'b1', properties: { year: 1949 },
};
graph.updateNode(heterogeneousPerson);
graph.updateNode<HeterogeneousPerson>({ id: 'p1', type: 'Person', properties: { name: 'Alice' } });
graph.updateEdge(heterogeneousEdge);

type _GraphUpdateChecks = [
  Assert<IsExact<Parameters<Graph['updateNode']>, [node: Node<Record<string, unknown>>]>>,
  Assert<IsExact<Parameters<Graph['updateEdge']>, [edge: Edge<Record<string, unknown>>]>>,
  Assert<IsExact<ReturnType<Graph['updateNode']>, void>>,
  Assert<IsExact<ReturnType<Graph['updateEdge']>, void>>,
];

// @ts-expect-error updateNode requires properties
graph.updateNode({ id: 'p1', type: 'Person' });
// @ts-expect-error HeterogeneousPerson requires properties.name
graph.updateNode<HeterogeneousPerson>({ id: 'p1', type: 'Person', properties: {} });
// @ts-expect-error updateEdge requires target
graph.updateEdge({ id: 'e1', type: 'WROTE', source: 'p1', properties: {} });

// --- Graph.neighbors, Graph.degree & Graph.subgraph ---
const partialBundle: Bundle = { version: BUNDLE_VERSION, ...graph.subgraph(['p1']) };
graph.neighbors('p1', TraverseDirection.Both);

type _GraphNeighborhoodChecks = [
  Assert<IsExact<Parameters<Graph['neighbors']>, [nodeId: string, direction?: TraverseDirection]>>,
  Assert<IsExact<Parameters<Graph['degree']>, [nodeId: string, direction?: TraverseDirection]>>,
  Assert<IsExact<Parameters<Graph['subgraph']>, [nodeIds: string[]]>>,
  Assert<IsExact<ReturnType<Graph['neighbors']>, string[]>>,
  Assert<IsExact<ReturnType<Graph['degree']>, number>>,
  Assert<IsExact<ReturnType<Graph['subgraph']>, GraphData>>,
];

// --- NodeFilter & EdgeFilter ---
const nodeFilters: NodeFilter[] = [
  { id: 'node-1' },
  { type: 'Person' },
  { properties: { name: 'Alice', age: 30 } },
  { type: 'Person', properties: { active: true } },
  {},
  {
    properties: {
      stringProp: 'text',
      numberProp: 42,
      boolProp: true,
      arrayProp: [1, 2, 3],
      objectProp: { nested: 'value' },
    },
  },
];

const edgeFilters: EdgeFilter[] = [
  { id: 'edge-1' },
  { type: 'KNOWS' },
  { source: 'node-1' },
  { target: 'node-2' },
  { properties: { weight: 1.0 } },
  { type: 'KNOWS', source: 'person-1', properties: { since: '2020' } },
  {},
];

type _FilterChecks = [
  Assert<IsExact<NodeFilter['id'], string | undefined>>,
  Assert<IsExact<NodeFilter['type'], string | undefined>>,
  Assert<IsExact<NodeFilter['properties'], Record<string, unknown> | undefined>>,
  Assert<IsExact<EdgeFilter['id'], string | undefined>>,
  Assert<IsExact<EdgeFilter['type'], string | undefined>>,
  Assert<IsExact<EdgeFilter['source'], string | undefined>>,
  Assert<IsExact<EdgeFilter['target'], string | undefined>>,
  Assert<IsExact<EdgeFilter['properties'], Record<string, unknown> | undefined>>,
];

// @ts-expect-error NodeFilter id must be string
const _nfBadId: NodeFilter = { id: 123 };
// @ts-expect-error NodeFilter type must be string
const _nfBadType: NodeFilter = { type: true };
// @ts-expect-error NodeFilter properties must be record object
const _nfBadProps: NodeFilter = { properties: 'invalid' };
// @ts-expect-error NodeFilter rejects unknown fields
const _nfExcess: NodeFilter = { unknownField: 'x' };

// @ts-expect-error EdgeFilter id must be string
const _efBadId: EdgeFilter = { id: 123 };
// @ts-expect-error EdgeFilter source must be string
const _efBadSource: EdgeFilter = { source: 123 };
// @ts-expect-error EdgeFilter target must be string
const _efBadTarget: EdgeFilter = { target: false };
// @ts-expect-error EdgeFilter properties must be record object
const _efBadProps: EdgeFilter = { properties: 42 };
// @ts-expect-error EdgeFilter rejects unknown fields
const _efExcess: EdgeFilter = { unknownField: 'x' };

// --- Bundle, BundleVersion, BundleSchemas, BundleMetadata ---
const minimalBundle: Bundle = { version: '1.0.0', nodes: [], edges: [] };
const populatedBundle: Bundle = {
  version: BUNDLE_VERSION,
  nodes: [{ id: 'n1', type: 'Person', properties: { name: 'Alice' } }],
  edges: [{ id: 'e1', type: 'KNOWS', source: 'n1', target: 'n2', properties: {} }],
};
const bundleWithSchemas: Bundle = {
  version: '1.0.0',
  nodes: [],
  edges: [],
  schemas: {
    nodes: { Person: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] } },
    edges: { KNOWS: { type: 'object', properties: { since: { type: 'string' } } } },
  },
};
const bundleWithMetadata: Bundle = {
  version: '1.0.0',
  nodes: [],
  edges: [],
  metadata: {
    createdAt: '2025-12-30T00:00:00Z',
    name: 'Test Bundle',
    description: 'A test bundle',
    custom: { author: 'Test' },
  },
};

type _BundleChecks = [
  Assert<IsExact<BundleVersion, '1.0.0'>>,
  Assert<IsExact<typeof BUNDLE_VERSION, '1.0.0'>>,
  Assert<IsExact<Bundle['version'], BundleVersion>>,
  Assert<IsExact<Bundle['nodes'], Node<Record<string, unknown>>[]>>,
  Assert<IsExact<Bundle['edges'], Edge<Record<string, unknown>>[]>>,
  Assert<IsExact<Bundle['schemas'], BundleSchemas | undefined>>,
  Assert<IsExact<BundleSchemas['nodes'], Record<string, SchemaDefinition> | undefined>>,
  Assert<IsExact<BundleSchemas['edges'], Record<string, SchemaDefinition> | undefined>>,
  Assert<IsExact<Bundle['metadata'], BundleMetadata | undefined>>,
  Assert<IsExact<BundleMetadata['name'], string | undefined>>,
  Assert<IsExact<BundleMetadata['description'], string | undefined>>,
  Assert<IsExact<BundleMetadata['createdAt'], string | undefined>>,
  Assert<IsExact<BundleMetadata['custom'], Record<string, unknown> | undefined>>,
];

// @ts-expect-error Bundle version must match supported BundleVersion ('1.0.0')
const _bundleBadVersion: Bundle = { version: '2.0.0', nodes: [], edges: [] };
// @ts-expect-error Bundle requires version
const _bundleMissingVersion: Bundle = { nodes: [], edges: [] };
// @ts-expect-error Bundle requires nodes
const _bundleMissingNodes: Bundle = { version: '1.0.0', edges: [] };
// @ts-expect-error Bundle requires edges
const _bundleMissingEdges: Bundle = { version: '1.0.0', nodes: [] };
// @ts-expect-error BundleMetadata.name must be string
const _bundleBadMeta: Bundle = { version: '1.0.0', nodes: [], edges: [], metadata: { name: 123 } };
// @ts-expect-error SchemaDefinition.type must be a valid JSON Schema type
const _bundleBadSchema: Bundle = { version: '1.0.0', nodes: [], edges: [], schemas: { nodes: { Person: { type: 'invalid' } } } };

// --- ValidationResult & ValidationErrorDetail ---
const validResult: ValidationResult = { valid: true, errors: [] };
const detailWithoutParams: ValidationErrorDetail = {
  path: '/', message: "must have required property 'age'", keyword: 'required',
};
const invalidResult: ValidationResult = {
  valid: false,
  errors: [{ path: '/', message: "must have required property 'age'", keyword: 'required', params: { missingProperty: 'age' } }],
};

type _ValidationChecks = [
  Assert<IsExact<ValidationResult['valid'], boolean>>,
  Assert<IsExact<ValidationResult['errors'], ValidationErrorDetail[]>>,
  Assert<IsExact<ValidationErrorDetail['path'], string>>,
  Assert<IsExact<ValidationErrorDetail['message'], string>>,
  Assert<IsExact<ValidationErrorDetail['keyword'], string>>,
  Assert<IsExact<ValidationErrorDetail['params'], Record<string, unknown> | undefined>>,
];

// @ts-expect-error ValidationResult requires valid
const _valMissingValid: ValidationResult = { errors: [] };
// @ts-expect-error ValidationResult requires errors
const _valMissingErrors: ValidationResult = { valid: true };
// @ts-expect-error ValidationResult.valid must be boolean
const _valBadValid: ValidationResult = { valid: 'true', errors: [] };
// @ts-expect-error ValidationErrorDetail requires path
const _valDetailMissingPath: ValidationErrorDetail = { message: 'required', keyword: 'required' };
// @ts-expect-error ValidationErrorDetail requires message
const _valDetailMissingMsg: ValidationErrorDetail = { path: '/', keyword: 'required' };
// @ts-expect-error ValidationErrorDetail requires keyword
const _valDetailMissingKeyword: ValidationErrorDetail = { path: '/', message: 'required' };
// @ts-expect-error ValidationErrorDetail.path must be string
const _valDetailBadPath: ValidationErrorDetail = { path: 42, message: 'required', keyword: 'required' };
