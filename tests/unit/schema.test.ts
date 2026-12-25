/**
 * @file Schema validation tests
 * @description Tests for JSON Schema validation using AJV
 *
 * Tests cover:
 * - Schema registration and retrieval
 * - Node validation against registered schemas
 * - Edge validation against registered schemas
 * - Validation error handling and reporting
 * - Custom error classes
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Graph } from '../../src/core/Graph.js';
import {
  SchemaRegistry,
  Validator,
  ValidationError,
  SchemaNotFoundError,
  InvalidSchemaError,
  type SchemaDefinition,
} from '../../src/schema/index.js';
import type { Node, Edge } from '../../src/types/index.js';

describe('SchemaRegistry', () => {
  let registry: SchemaRegistry;

  beforeEach(() => {
    registry = new SchemaRegistry();
  });

  describe('registerNodeSchema', () => {
    it('should register a schema for a node type', () => {
      const personSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          age: { type: 'number' },
        },
        required: ['name'],
      };

      registry.registerNodeSchema('Person', personSchema);

      expect(registry.hasNodeSchema('Person')).toBe(true);
    });

    it('should allow overwriting an existing schema', () => {
      const schemaV1: SchemaDefinition = {
        type: 'object',
        properties: { name: { type: 'string' } },
      };

      const schemaV2: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          email: { type: 'string' },
        },
      };

      registry.registerNodeSchema('Person', schemaV1);
      registry.registerNodeSchema('Person', schemaV2);

      const schema = registry.getNodeSchema('Person');
      expect(schema).toEqual(schemaV2);
    });
  });

  describe('registerEdgeSchema', () => {
    it('should register a schema for an edge type', () => {
      const knowsSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          since: { type: 'string' },
          strength: { type: 'number', minimum: 0, maximum: 1 },
        },
      };

      registry.registerEdgeSchema('KNOWS', knowsSchema);

      expect(registry.hasEdgeSchema('KNOWS')).toBe(true);
    });
  });

  describe('getNodeSchema', () => {
    it('should return the registered schema for a node type', () => {
      const personSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
        },
        required: ['name'],
      };

      registry.registerNodeSchema('Person', personSchema);

      expect(registry.getNodeSchema('Person')).toEqual(personSchema);
    });

    it('should return undefined for unregistered node type', () => {
      expect(registry.getNodeSchema('Unknown')).toBeUndefined();
    });
  });

  describe('getEdgeSchema', () => {
    it('should return the registered schema for an edge type', () => {
      const knowsSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          since: { type: 'string' },
        },
      };

      registry.registerEdgeSchema('KNOWS', knowsSchema);

      expect(registry.getEdgeSchema('KNOWS')).toEqual(knowsSchema);
    });

    it('should return undefined for unregistered edge type', () => {
      expect(registry.getEdgeSchema('UNKNOWN')).toBeUndefined();
    });
  });

  describe('hasNodeSchema', () => {
    it('should return false for unregistered node types', () => {
      expect(registry.hasNodeSchema('Unknown')).toBe(false);
    });
  });

  describe('hasEdgeSchema', () => {
    it('should return false for unregistered edge types', () => {
      expect(registry.hasEdgeSchema('UNKNOWN')).toBe(false);
    });
  });

  describe('removeNodeSchema', () => {
    it('should remove a registered node schema', () => {
      registry.registerNodeSchema('Person', { type: 'object' });
      expect(registry.hasNodeSchema('Person')).toBe(true);

      registry.removeNodeSchema('Person');
      expect(registry.hasNodeSchema('Person')).toBe(false);
    });

    it('should not throw when removing non-existent schema', () => {
      expect(() => registry.removeNodeSchema('Unknown')).not.toThrow();
    });
  });

  describe('removeEdgeSchema', () => {
    it('should remove a registered edge schema', () => {
      registry.registerEdgeSchema('KNOWS', { type: 'object' });
      expect(registry.hasEdgeSchema('KNOWS')).toBe(true);

      registry.removeEdgeSchema('KNOWS');
      expect(registry.hasEdgeSchema('KNOWS')).toBe(false);
    });
  });

  describe('listNodeTypes', () => {
    it('should return all registered node types', () => {
      registry.registerNodeSchema('Person', { type: 'object' });
      registry.registerNodeSchema('Company', { type: 'object' });
      registry.registerNodeSchema('Product', { type: 'object' });

      const types = registry.listNodeTypes();
      expect(types).toHaveLength(3);
      expect(types).toContain('Person');
      expect(types).toContain('Company');
      expect(types).toContain('Product');
    });

    it('should return empty array when no schemas registered', () => {
      expect(registry.listNodeTypes()).toEqual([]);
    });
  });

  describe('listEdgeTypes', () => {
    it('should return all registered edge types', () => {
      registry.registerEdgeSchema('KNOWS', { type: 'object' });
      registry.registerEdgeSchema('WORKS_AT', { type: 'object' });

      const types = registry.listEdgeTypes();
      expect(types).toHaveLength(2);
      expect(types).toContain('KNOWS');
      expect(types).toContain('WORKS_AT');
    });
  });

  describe('clear', () => {
    it('should remove all registered schemas', () => {
      registry.registerNodeSchema('Person', { type: 'object' });
      registry.registerNodeSchema('Company', { type: 'object' });
      registry.registerEdgeSchema('WORKS_AT', { type: 'object' });

      registry.clear();

      expect(registry.listNodeTypes()).toEqual([]);
      expect(registry.listEdgeTypes()).toEqual([]);
    });
  });
});

describe('Validator', () => {
  let registry: SchemaRegistry;
  let validator: Validator;

  beforeEach(() => {
    registry = new SchemaRegistry();
    validator = new Validator(registry);
  });

  describe('validateNode', () => {
    it('should return valid result for node matching schema', () => {
      const personSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          age: { type: 'number' },
        },
        required: ['name'],
        additionalProperties: true,
      };

      registry.registerNodeSchema('Person', personSchema);

      const node: Node<{ name: string; age: number }> = {
        id: 'person-1',
        type: 'Person',
        properties: { name: 'Alice', age: 30 },
      };

      const result = validator.validateNode(node);

      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should return invalid result for node missing required properties', () => {
      const personSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          age: { type: 'number' },
        },
        required: ['name', 'age'],
      };

      registry.registerNodeSchema('Person', personSchema);

      const node: Node<{ name: string }> = {
        id: 'person-1',
        type: 'Person',
        properties: { name: 'Alice' },
      };

      const result = validator.validateNode(node);

      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].path).toBe('/');
      expect(result.errors[0].message).toContain('age');
      expect(result.errors[0].keyword).toBe('required');
    });

    it('should return invalid result for node with wrong property type', () => {
      const personSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          age: { type: 'number' },
        },
      };

      registry.registerNodeSchema('Person', personSchema);

      const node: Node<{ name: string; age: string }> = {
        id: 'person-1',
        type: 'Person',
        properties: { name: 'Alice', age: 'thirty' as unknown as string },
      };

      const result = validator.validateNode(node);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('should pass validation when no schema is registered (permissive mode)', () => {
      const node: Node<{ anything: string }> = {
        id: 'node-1',
        type: 'Unregistered',
        properties: { anything: 'goes' },
      };

      const result = validator.validateNode(node);

      expect(result.valid).toBe(true);
    });

    it('should fail validation when no schema and strict mode is enabled', () => {
      const strictValidator = new Validator(registry, { strict: true });

      const node: Node<{ anything: string }> = {
        id: 'node-1',
        type: 'Unregistered',
        properties: { anything: 'goes' },
      };

      const result = strictValidator.validateNode(node);

      expect(result.valid).toBe(false);
      expect(result.errors[0].message).toContain('No schema registered');
    });

    it('should validate complex nested schemas', () => {
      const personSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          address: {
            type: 'object',
            properties: {
              street: { type: 'string' },
              city: { type: 'string' },
              zipCode: { type: 'string', pattern: '^\\d{5}$' },
            },
            required: ['city'],
          },
        },
        required: ['name'],
      };

      registry.registerNodeSchema('Person', personSchema);

      const validNode: Node = {
        id: 'person-1',
        type: 'Person',
        properties: {
          name: 'Alice',
          address: { city: 'New York', street: '123 Main St', zipCode: '10001' },
        },
      };

      const invalidNode: Node = {
        id: 'person-2',
        type: 'Person',
        properties: {
          name: 'Bob',
          address: { street: '456 Oak Ave', zipCode: 'invalid' },
        },
      };

      expect(validator.validateNode(validNode).valid).toBe(true);

      const result = validator.validateNode(invalidNode);
      expect(result.valid).toBe(false);
    });

    it('should validate array properties', () => {
      const personSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          tags: {
            type: 'array',
            items: { type: 'string' },
            minItems: 1,
          },
        },
        required: ['name', 'tags'],
      };

      registry.registerNodeSchema('Person', personSchema);

      const validNode: Node = {
        id: 'person-1',
        type: 'Person',
        properties: { name: 'Alice', tags: ['developer', 'designer'] },
      };

      const invalidNode: Node = {
        id: 'person-2',
        type: 'Person',
        properties: { name: 'Bob', tags: [] },
      };

      expect(validator.validateNode(validNode).valid).toBe(true);
      expect(validator.validateNode(invalidNode).valid).toBe(false);
    });
  });

  describe('validateEdge', () => {
    it('should return valid result for edge matching schema', () => {
      const knowsSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          since: { type: 'string' },
          strength: { type: 'number', minimum: 0, maximum: 1 },
        },
        required: ['since'],
      };

      registry.registerEdgeSchema('KNOWS', knowsSchema);

      const edge: Edge<{ since: string; strength: number }> = {
        id: 'edge-1',
        type: 'KNOWS',
        source: 'person-1',
        target: 'person-2',
        properties: { since: '2020-01-01', strength: 0.8 },
      };

      const result = validator.validateEdge(edge);

      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should return invalid result for edge missing required properties', () => {
      const knowsSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          since: { type: 'string' },
        },
        required: ['since'],
      };

      registry.registerEdgeSchema('KNOWS', knowsSchema);

      const edge: Edge<Record<string, never>> = {
        id: 'edge-1',
        type: 'KNOWS',
        source: 'person-1',
        target: 'person-2',
        properties: {},
      };

      const result = validator.validateEdge(edge);

      expect(result.valid).toBe(false);
    });

    it('should validate numeric constraints', () => {
      const ratedSchema: SchemaDefinition = {
        type: 'object',
        properties: {
          rating: { type: 'number', minimum: 1, maximum: 5 },
        },
        required: ['rating'],
      };

      registry.registerEdgeSchema('RATED', ratedSchema);

      const validEdge: Edge<{ rating: number }> = {
        id: 'edge-1',
        type: 'RATED',
        source: 'user-1',
        target: 'product-1',
        properties: { rating: 4 },
      };

      const invalidEdge: Edge<{ rating: number }> = {
        id: 'edge-2',
        type: 'RATED',
        source: 'user-1',
        target: 'product-2',
        properties: { rating: 10 },
      };

      expect(validator.validateEdge(validEdge).valid).toBe(true);
      expect(validator.validateEdge(invalidEdge).valid).toBe(false);
    });

    it('should pass validation when no schema is registered (permissive mode)', () => {
      const edge: Edge<{ custom: string }> = {
        id: 'edge-1',
        type: 'UNREGISTERED',
        source: 'a',
        target: 'b',
        properties: { custom: 'value' },
      };

      const result = validator.validateEdge(edge);

      expect(result.valid).toBe(true);
    });
  });

  describe('validateNodeOrThrow', () => {
    it('should not throw for valid node', () => {
      const schema: SchemaDefinition = {
        type: 'object',
        properties: { name: { type: 'string' } },
        required: ['name'],
      };

      registry.registerNodeSchema('Person', schema);

      const node: Node<{ name: string }> = {
        id: 'person-1',
        type: 'Person',
        properties: { name: 'Alice' },
      };

      expect(() => validator.validateNodeOrThrow(node)).not.toThrow();
    });

    it('should include validation details in thrown error', () => {
      const schema: SchemaDefinition = {
        type: 'object',
        properties: { name: { type: 'string' } },
        required: ['name'],
      };

      registry.registerNodeSchema('Person', schema);

      const node: Node<Record<string, never>> = {
        id: 'person-1',
        type: 'Person',
        properties: {},
      };

      try {
        validator.validateNodeOrThrow(node);
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(ValidationError);
        const validationError = error as ValidationError;
        expect(validationError.errors.length).toBeGreaterThan(0);
        expect(validationError.entityId).toBe('person-1');
        expect(validationError.entityType).toBe('Person');
      }
    });
  });

  describe('validateEdgeOrThrow', () => {
    it('should not throw for valid edge', () => {
      const schema: SchemaDefinition = {
        type: 'object',
        properties: { weight: { type: 'number' } },
      };

      registry.registerEdgeSchema('LINKS', schema);

      const edge: Edge<{ weight: number }> = {
        id: 'edge-1',
        type: 'LINKS',
        source: 'a',
        target: 'b',
        properties: { weight: 1.5 },
      };

      expect(() => validator.validateEdgeOrThrow(edge)).not.toThrow();
    });

    it('should throw ValidationError for invalid edge', () => {
      const schema: SchemaDefinition = {
        type: 'object',
        properties: { weight: { type: 'number' } },
        required: ['weight'],
      };

      registry.registerEdgeSchema('LINKS', schema);

      const edge: Edge<Record<string, never>> = {
        id: 'edge-1',
        type: 'LINKS',
        source: 'a',
        target: 'b',
        properties: {},
      };

      expect(() => validator.validateEdgeOrThrow(edge)).toThrow(ValidationError);
    });
  });
});

describe('Error Classes', () => {
  describe('ValidationError', () => {
    it('should have correct error name', () => {
      const error = new ValidationError(
        'Validation failed',
        [{ path: '/name', message: 'required', keyword: 'required' }],
        'node-1',
        'Person'
      );

      expect(error.name).toBe('ValidationError');
      expect(error.message).toBe('Validation failed');
    });

    it('should include validation errors', () => {
      const errors = [
        { path: '/name', message: 'required', keyword: 'required' },
        { path: '/age', message: 'must be number', keyword: 'type' },
      ];

      const error = new ValidationError('Validation failed', errors, 'node-1', 'Person');

      expect(error.errors).toEqual(errors);
      expect(error.errors).toHaveLength(2);
    });

    it('should include entity information', () => {
      const error = new ValidationError(
        'Validation failed',
        [],
        'person-123',
        'Person'
      );

      expect(error.entityId).toBe('person-123');
      expect(error.entityType).toBe('Person');
    });

    it('should be instanceof Error', () => {
      const error = new ValidationError('test', [], 'id', 'type');

      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(ValidationError);
    });
  });

  describe('SchemaNotFoundError', () => {
    it('should have correct error name', () => {
      const error = new SchemaNotFoundError('Person', 'node');

      expect(error.name).toBe('SchemaNotFoundError');
    });

    it('should include schema type and entity kind', () => {
      const error = new SchemaNotFoundError('KNOWS', 'edge');

      expect(error.schemaType).toBe('KNOWS');
      expect(error.entityKind).toBe('edge');
    });

    it('should have descriptive message', () => {
      const error = new SchemaNotFoundError('Person', 'node');

      expect(error.message).toContain('Person');
      expect(error.message).toContain('node');
    });

    it('should be instanceof Error', () => {
      const error = new SchemaNotFoundError('Type', 'node');

      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(SchemaNotFoundError);
    });
  });
});

describe('Schema Definition Types', () => {
  it('should support basic JSON Schema types', () => {
    const registry = new SchemaRegistry();

    const schema: SchemaDefinition = {
      type: 'object',
      properties: {
        stringProp: { type: 'string' },
        numberProp: { type: 'number' },
        booleanProp: { type: 'boolean' },
        nullProp: { type: 'null' },
        arrayProp: { type: 'array', items: { type: 'string' } },
        objectProp: {
          type: 'object',
          properties: {
            nested: { type: 'string' },
          },
        },
      },
    };

    expect(() => registry.registerNodeSchema('Complex', schema)).not.toThrow();
  });

  it('should support JSON Schema formats', () => {
    const registry = new SchemaRegistry();
    const validator = new Validator(registry, { validateFormats: true });

    const schema: SchemaDefinition = {
      type: 'object',
      properties: {
        email: { type: 'string', format: 'email' },
        date: { type: 'string', format: 'date' },
        uri: { type: 'string', format: 'uri' },
      },
    };

    registry.registerNodeSchema('Contact', schema);

    const validNode: Node = {
      id: 'contact-1',
      type: 'Contact',
      properties: {
        email: 'test@example.com',
        date: '2023-12-30',
        uri: 'https://example.com',
      },
    };

    const invalidNode: Node = {
      id: 'contact-2',
      type: 'Contact',
      properties: {
        email: 'not-an-email',
        date: 'not-a-date',
        uri: 'not-a-uri',
      },
    };

    expect(validator.validateNode(validNode).valid).toBe(true);
    expect(validator.validateNode(invalidNode).valid).toBe(false);
  });

  it('should support enum constraints', () => {
    const registry = new SchemaRegistry();
    const validator = new Validator(registry);

    const schema: SchemaDefinition = {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['active', 'inactive', 'pending'] },
      },
      required: ['status'],
    };

    registry.registerNodeSchema('Account', schema);

    const validNode: Node = {
      id: 'account-1',
      type: 'Account',
      properties: { status: 'active' },
    };

    const invalidNode: Node = {
      id: 'account-2',
      type: 'Account',
      properties: { status: 'unknown' },
    };

    expect(validator.validateNode(validNode).valid).toBe(true);
    expect(validator.validateNode(invalidNode).valid).toBe(false);
  });

  it('should support string constraints', () => {
    const registry = new SchemaRegistry();
    const validator = new Validator(registry);

    const schema: SchemaDefinition = {
      type: 'object',
      properties: {
        username: {
          type: 'string',
          minLength: 3,
          maxLength: 20,
          pattern: '^[a-zA-Z0-9_]+$',
        },
      },
      required: ['username'],
    };

    registry.registerNodeSchema('User', schema);

    const validNode: Node = {
      id: 'user-1',
      type: 'User',
      properties: { username: 'alice_123' },
    };

    const tooShort: Node = {
      id: 'user-2',
      type: 'User',
      properties: { username: 'ab' },
    };

    const invalidPattern: Node = {
      id: 'user-3',
      type: 'User',
      properties: { username: 'alice@123' },
    };

    expect(validator.validateNode(validNode).valid).toBe(true);
    expect(validator.validateNode(tooShort).valid).toBe(false);
    expect(validator.validateNode(invalidPattern).valid).toBe(false);
  });
});

describe('Validator Cache Management', () => {
  let registry: SchemaRegistry;
  let validator: Validator;

  beforeEach(() => {
    registry = new SchemaRegistry();
    validator = new Validator(registry);
  });

  describe('clearCache', () => {
    it('should clear all cached validators', () => {
      const initialSchema: SchemaDefinition = {
        type: 'object',
        properties: { name: { type: 'string' } },
      };
      const stricterSchema: SchemaDefinition = {
        type: 'object',
        properties: { name: { type: 'string' }, requiredTag: { type: 'string' } },
        required: ['requiredTag'],
      };

      registry.registerNodeSchema('Person', initialSchema);
      registry.registerEdgeSchema('KNOWS', initialSchema);

      // First validation compiles and caches both validators
      const node: Node = { id: 'n1', type: 'Person', properties: { name: 'Alice' } };
      const edge: Edge = { id: 'e1', type: 'KNOWS', source: 'n1', target: 'n2', properties: { name: 'test' } };

      expect(validator.validateNode(node).valid).toBe(true);
      expect(validator.validateEdge(edge).valid).toBe(true);

      // Replace schemas with stricter ones; cached validators remain warm until cleared
      registry.registerNodeSchema('Person', stricterSchema);
      registry.registerEdgeSchema('KNOWS', stricterSchema);
      expect(validator.validateNode(node).valid).toBe(true);
      expect(validator.validateEdge(edge).valid).toBe(true);

      // Clear all caches and re-validate (must recompile against stricter schemas)
      validator.clearCache();

      expect(validator.validateNode(node).valid).toBe(false);
      expect(validator.validateEdge(edge).valid).toBe(false);
    });
  });

  describe('clearCacheForType', () => {
    it('should clear cache for specific node type', () => {
      const initialSchema: SchemaDefinition = {
        type: 'object',
        properties: { name: { type: 'string' } },
      };
      const stricterSchema: SchemaDefinition = {
        type: 'object',
        properties: { name: { type: 'string' }, requiredTag: { type: 'string' } },
        required: ['requiredTag'],
      };

      registry.registerNodeSchema('Person', initialSchema);
      registry.registerEdgeSchema('Person', initialSchema);

      const node: Node = { id: 'n1', type: 'Person', properties: { name: 'Alice' } };
      const edge: Edge = { id: 'e1', type: 'Person', source: 'n1', target: 'n2', properties: { name: 'Alice' } };
      expect(validator.validateNode(node).valid).toBe(true);
      expect(validator.validateEdge(edge).valid).toBe(true);

      registry.registerNodeSchema('Person', stricterSchema);
      registry.registerEdgeSchema('Person', stricterSchema);

      // Clear only node cache for Person; edge cache of same name stays cached
      validator.clearCacheForType('Person', 'node');

      expect(validator.validateNode(node).valid).toBe(false);
      expect(validator.validateEdge(edge).valid).toBe(true);
    });

    it('should clear cache for specific edge type', () => {
      const initialSchema: SchemaDefinition = {
        type: 'object',
        properties: { weight: { type: 'number' } },
      };
      const stricterSchema: SchemaDefinition = {
        type: 'object',
        properties: { weight: { type: 'number' }, requiredTag: { type: 'string' } },
        required: ['requiredTag'],
      };

      registry.registerNodeSchema('LINKS', initialSchema);
      registry.registerEdgeSchema('LINKS', initialSchema);

      const node: Node = { id: 'n1', type: 'LINKS', properties: { weight: 1 } };
      const edge: Edge = { id: 'e1', type: 'LINKS', source: 'a', target: 'b', properties: { weight: 1 } };
      expect(validator.validateNode(node).valid).toBe(true);
      expect(validator.validateEdge(edge).valid).toBe(true);

      registry.registerNodeSchema('LINKS', stricterSchema);
      registry.registerEdgeSchema('LINKS', stricterSchema);

      // Clear only edge cache for LINKS; node cache of same name stays cached
      validator.clearCacheForType('LINKS', 'edge');

      expect(validator.validateEdge(edge).valid).toBe(false);
      expect(validator.validateNode(node).valid).toBe(true);
    });

    it('should clear cache for both node and edge types by default', () => {
      const initialSchema: SchemaDefinition = {
        type: 'object',
        properties: { data: { type: 'string' } },
      };
      const stricterSchema: SchemaDefinition = {
        type: 'object',
        properties: { data: { type: 'string' }, requiredTag: { type: 'string' } },
        required: ['requiredTag'],
      };

      registry.registerNodeSchema('Item', initialSchema);
      registry.registerEdgeSchema('Item', initialSchema);

      const node: Node = { id: 'n1', type: 'Item', properties: { data: 'test' } };
      const edge: Edge = { id: 'e1', type: 'Item', source: 'a', target: 'b', properties: { data: 'test' } };

      expect(validator.validateNode(node).valid).toBe(true);
      expect(validator.validateEdge(edge).valid).toBe(true);

      registry.registerNodeSchema('Item', stricterSchema);
      registry.registerEdgeSchema('Item', stricterSchema);
      expect(validator.validateNode(node).valid).toBe(true);
      expect(validator.validateEdge(edge).valid).toBe(true);

      // Clear both caches for Item (default behavior)
      validator.clearCacheForType('Item');

      expect(validator.validateNode(node).valid).toBe(false);
      expect(validator.validateEdge(edge).valid).toBe(false);
    });
  });
});

describe('Strict Mode Edge Validation', () => {
  it('should fail validation when no schema and strict mode is enabled for edges', () => {
    const registry = new SchemaRegistry();
    const strictValidator = new Validator(registry, { strict: true });

    const edge: Edge = {
      id: 'edge-1',
      type: 'UNREGISTERED',
      source: 'a',
      target: 'b',
      properties: { anything: 'goes' },
    };

    const result = strictValidator.validateEdge(edge);

    expect(result.valid).toBe(false);
    expect(result.errors[0].message).toContain('No schema registered');
  });
});

describe('ValidationError Advanced', () => {
  describe('toDetailedString', () => {
    it('should return formatted string with all error details', () => {
      const errors = [
        { path: '/name', message: 'is required', keyword: 'required' },
        { path: '/age', message: 'must be number', keyword: 'type' },
      ];

      const error = new ValidationError(
        'Validation failed for Person',
        errors,
        'person-123',
        'Person'
      );

      const detailed = error.toDetailedString();

      expect(detailed).toContain('Validation failed for Person');
      expect(detailed).toContain('Entity ID: person-123');
      expect(detailed).toContain('Entity Type: Person');
      expect(detailed).toContain('/name: is required (required)');
      expect(detailed).toContain('/age: must be number (type)');
    });

    it('should handle empty errors array', () => {
      const error = new ValidationError(
        'Empty validation error',
        [],
        'node-1',
        'Type'
      );

      const detailed = error.toDetailedString();

      expect(detailed).toContain('Empty validation error');
      expect(detailed).toContain('Entity ID: node-1');
      expect(detailed).toContain('Errors:');
    });
  });
});

describe('InvalidSchemaError', () => {
  it('should have correct error name', () => {
    const error = new InvalidSchemaError('Person', 'Invalid JSON Schema syntax');

    expect(error.name).toBe('InvalidSchemaError');
  });

  it('should include schema type and reason', () => {
    const error = new InvalidSchemaError('Address', 'Missing type field');

    expect(error.schemaType).toBe('Address');
    expect(error.reason).toBe('Missing type field');
  });

  it('should have descriptive message', () => {
    const error = new InvalidSchemaError('Person', 'Properties must be an object');

    expect(error.message).toContain('Person');
    expect(error.message).toContain('Properties must be an object');
  });

  it('should be instanceof Error', () => {
    const error = new InvalidSchemaError('Type', 'reason');

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(InvalidSchemaError);
  });
});

describe('SchemaRegistry Size Properties', () => {
  it('should return correct size for combined schemas', () => {
    const registry = new SchemaRegistry();

    expect(registry.size).toBe(0);

    registry.registerNodeSchema('Person', { type: 'object' });
    expect(registry.size).toBe(1);

    registry.registerNodeSchema('Company', { type: 'object' });
    expect(registry.size).toBe(2);

    registry.registerEdgeSchema('KNOWS', { type: 'object' });
    expect(registry.size).toBe(3);
  });

  it('should return correct nodeSchemaCount', () => {
    const registry = new SchemaRegistry();

    expect(registry.nodeSchemaCount).toBe(0);

    registry.registerNodeSchema('Person', { type: 'object' });
    registry.registerNodeSchema('Company', { type: 'object' });

    expect(registry.nodeSchemaCount).toBe(2);
  });

  it('should return correct edgeSchemaCount', () => {
    const registry = new SchemaRegistry();

    expect(registry.edgeSchemaCount).toBe(0);

    registry.registerEdgeSchema('KNOWS', { type: 'object' });
    registry.registerEdgeSchema('WORKS_AT', { type: 'object' });
    registry.registerEdgeSchema('OWNS', { type: 'object' });

    expect(registry.edgeSchemaCount).toBe(3);
  });
});

describe('Schema replacement', () => {
  const node = (type: string, properties: Record<string, unknown> = {}) => ({ id: 'n', type, properties });
  const strictSchema = { $id: 'https://example.com/p.json', type: 'object', required: ['name'] };
  let registry: SchemaRegistry;
  let validator: Validator;

  beforeEach(() => {
    registry = new SchemaRegistry();
    validator = new Validator(registry);
  });

  it('applies a new schema that reuses the same $id', () => {
    registry.registerNodeSchema('P', { ...strictSchema, required: [] });
    expect(validator.validateNode(node('P')).valid).toBe(true);

    registry.registerNodeSchema('P', strictSchema);
    validator.clearCacheForType('P', 'node');

    expect(validator.validateNode(node('P', { name: 'A' }))).toEqual({ valid: true, errors: [] });
    expect(validator.validateNode(node('P')).errors[0].keyword).toBe('required');
  });

  it('applies edits to a schema object that is registered again', () => {
    const schema: Record<string, unknown> = { type: 'object' };
    registry.registerNodeSchema('P', schema);
    expect(validator.validateNode(node('P')).valid).toBe(true);

    schema.required = ['name'];
    registry.registerNodeSchema('P', schema);
    validator.clearCache();

    expect(validator.validateNode(node('P')).valid).toBe(false);
  });

  it('recovers after a schema that cannot compile', () => {
    registry.registerNodeSchema('P', { ...strictSchema, type: 'bogus' });
    expect(validator.validateNode(node('P')).errors[0].message).toContain('Failed to compile schema');

    registry.registerNodeSchema('P', strictSchema);
    expect(validator.validateNode(node('P', { name: 'A' })).valid).toBe(true);
  });

  it('fails every time for an unsupported $schema', () => {
    registry.registerNodeSchema('P', { ...strictSchema, $schema: 'https://json-schema.org/draft/2020-12/schema' });

    for (let i = 0; i < 2; i++) {
      const { valid, errors } = validator.validateNode(node('P', { name: 'A' }));
      expect(valid).toBe(false);
      expect(errors[0].message).toContain('no schema with key or ref');
    }
  });

  it('lets two types use separate copies of a schema with the same $id', () => {
    registry.registerNodeSchema('A', { ...strictSchema });
    registry.registerNodeSchema('B', { ...strictSchema });

    for (const type of ['A', 'B', 'A']) {
      expect(validator.validateNode(node(type, { name: 'x' })).valid).toBe(true);
      expect(validator.validateNode(node(type)).valid).toBe(false);
    }
  });

  it('resolves references between registered schemas in any order', () => {
    const address = { $id: 'https://example.com/address.json', type: 'object', required: ['city'] };
    registry.registerNodeSchema('Person', {
      type: 'object',
      properties: { home: { $ref: 'https://example.com/address.json' } },
    });
    registry.registerEdgeSchema('Address', address);
    registry.registerNodeSchema('Broken', { $id: 'https://example.com/broken.json', type: 'bogus' });

    expect(validator.validateNode(node('Person', { home: { city: 'Oslo' } }))).toEqual({ valid: true, errors: [] });
    expect(validator.validateNode(node('Person', { home: {} })).errors[0].path).toBe('/home');

    registry.registerEdgeSchema('Address', { ...address, required: ['zip'] });
    validator.clearCache();
    expect(validator.validateNode(node('Person', { home: { city: 'Oslo' } })).valid).toBe(false);
  });

  it("does not let a schema replace AJV's own meta-schema", () => {
    registry.registerNodeSchema('Slip', { $id: 'http://json-schema.org/draft-07/schema#', type: 'object' });
    registry.registerNodeSchema('P', strictSchema);

    // Reported every time, not only on the first attempt
    for (let attempt = 0; attempt < 2; attempt++) {
      expect(validator.validateNode(node('Slip')).valid).toBe(false);
    }

    expect(validator.validateNode(node('P', { name: 'A' }))).toEqual({ valid: true, errors: [] });
  });

  it('resolves chained and mutual references', () => {
    const id = (n: number) => `https://example.com/chain-${n}.json`;
    for (let n = 0; n < 5; n++) {
      registry.registerNodeSchema(`T${n}`, {
        $id: id(n),
        type: 'object',
        properties: { name: { type: 'string' }, next: { $ref: id((n + 1) % 5) } },
      });
    }

    for (const type of ['T0', 'T3']) {
      expect(validator.validateNode(node(type, { next: { next: { next: {} } } })).valid).toBe(true);
      expect(validator.validateNode(node(type, { next: { next: { name: 1 } } })).errors[0].path).toBe('/next/next/name');
    }
  });

  it.each([
    'Address',
    'My Type',
    'Endereço',
    'https://example.com/my type.json',
    'https://example.com/endereço.json#',
    'https://example.com:443/address.json',
    'https://example.com',
    'urn:example:address',
  ])('resolves a reference to the $id %s', ($id) => {
    registry.registerNodeSchema('Person', {
      type: 'object',
      properties: { home: { $ref: $id }, city: { $ref: `${$id.replace('#', '')}#/$defs/city` } },
    });
    registry.registerNodeSchema('Address', {
      $id,
      type: 'object',
      required: ['city'],
      $defs: { city: { type: 'string' } },
    });

    const valid = node('Person', { home: { city: 'Oslo' }, city: 'Oslo' });
    expect(validator.validateNode(valid)).toEqual({ valid: true, errors: [] });
    expect(validator.validateNode(node('Person', { home: {} })).errors[0].path).toBe('/home');
    expect(validator.validateNode(node('Person', { city: 1 })).errors[0].path).toBe('/city');
  });

  it('compiles types that share a definition referring back to them', () => {
    const id = (name: string) => `https://example.com/${name}.json`;
    const any = { $ref: `${id('common')}#/definitions/any` };
    const type = (name: string, required: string, schema: object) =>
      registry.registerNodeSchema(name, {
        $id: id(name),
        type: 'object',
        required: [required],
        properties: { [required]: schema, link: any },
      });
    registry.registerNodeSchema('common', {
      $id: id('common'),
      definitions: { any: { anyOf: ['person', 'company', 'place'].map((name) => ({ $ref: id(name) })) } },
    });
    type('person', 'name', { type: 'string' });
    type('company', 'vat', { type: 'string' });
    type('place', 'lat', { type: 'number' });

    const company = (lat: unknown) => node('company', { vat: '1', link: { name: 'Ann', link: { lat } } });
    expect(validator.validateNode(company(1))).toEqual({ valid: true, errors: [] });
    expect(validator.validateNode(company('x')).valid).toBe(false);
  });

  it.each([
    ['the same way', 'https://example.com/x.json', 'https://example.com/x.json'],
    ['differently', 'x.json', 'https://example.com/x.json#'],
  ])('keeps different embedded copies of an $id apart when spelled %s', (_name, first, second) => {
    const copy = (name: string, $id: string, required: string) => ({
      $id: `https://example.com/${name}.json`,
      properties: { x: { $ref: 'https://example.com/x.json' } },
      $defs: { x: { $id, required: [required] } },
    });
    registry.registerNodeSchema('A', copy('a', first, 'one'));
    registry.registerNodeSchema('B', copy('b', second, 'two'));
    registry.registerNodeSchema('C', {
      properties: { a: { $ref: 'https://example.com/a.json' }, b: { $ref: 'https://example.com/b.json' } },
    });

    expect(validator.validateNode(node('C', { a: { x: { one: 1 } }, b: { x: { two: 1 } } })).valid).toBe(true);
    expect(validator.validateNode(node('C', { a: { x: { two: 1 } } })).valid).toBe(false);
    expect(validator.validateNode(node('C', { b: { x: { one: 1 } } })).valid).toBe(false);
  });

  it('reports paths and applies options through a reference', () => {
    const changing = new Validator(registry, { useDefaults: true, coerceTypes: true, removeAdditional: true });
    const age = { $id: 'https://example.com/age.json', type: 'integer', minimum: 0 };
    registry.registerNodeSchema('Age', age);
    registry.registerNodeSchema('Address', {
      $id: 'https://example.com/address.json',
      type: 'object',
      properties: { city: { type: 'string', default: 'Oslo' }, age: { $ref: age.$id } },
      required: ['age'],
      additionalProperties: false,
    });
    registry.registerNodeSchema('Person', {
      type: 'object',
      properties: { homes: { type: 'array', items: { $ref: 'https://example.com/address.json' } } },
    });

    const person = node('Person', { homes: [{ age: '4', extra: true }] });
    expect(changing.validateNode(person)).toEqual({ valid: true, errors: [] });
    expect(person.properties).toEqual({ homes: [{ age: 4, city: 'Oslo' }] });
    const { errors } = changing.validateNode(node('Person', { homes: [{ age: 1 }, { age: -1 }, {}] }));
    expect(errors.map(({ path, keyword }) => [path, keyword])).toEqual([
      ['/homes/1/age', 'minimum'],
      ['/homes/2', 'required'],
    ]);
  });

  it('checks property names against a referenced schema', () => {
    const slug = { $id: 'https://example.com/slug.json', type: 'string', pattern: '^[a-z]+$' };
    registry.registerNodeSchema('Slug', slug);
    registry.registerNodeSchema('Tags', { type: 'object', propertyNames: { $ref: slug.$id } });

    expect(validator.validateNode(node('Tags', { abc: 1 }))).toEqual({ valid: true, errors: [] });
    expect(validator.validateNode(node('Tags', { ABC: 1 })).valid).toBe(false);
  });

  it('reports a reference to a missing part of a registered schema', () => {
    const person = { $id: 'https://example.com/person.json', type: 'object' };
    registry.registerNodeSchema('Person', person);
    registry.registerNodeSchema('Company', { properties: { home: { $ref: `${person.$id}#/$defs/address` } } });

    for (const properties of [{}, { home: {} }, {}]) {
      expect(validator.validateNode(node('Company', properties)).errors[0].message).toContain(
        "can't resolve reference https://example.com/person.json#/$defs/address"
      );
    }
  });

  it.each(['anyOf', 'oneOf'])('does not apply defaults from referenced schemas inside %s', (keyword) => {
    const withDefaults = new Validator(registry, { useDefaults: true });
    const method = (kind: string, properties: object) => {
      const $id = `https://example.com/${kind}.json`;
      registry.registerNodeSchema(kind, {
        $id,
        type: 'object',
        properties: { kind: { const: kind }, ...properties },
        required: ['kind'],
        additionalProperties: false,
      });
      return { $ref: $id };
    };
    const extra = { type: 'object', properties: { currency: { default: 'USD' } } };
    registry.registerNodeSchema('Extra', { $id: 'https://example.com/extra.json', ...extra });
    registry.registerNodeSchema('Payment', {
      properties: {
        extra: { $ref: 'https://example.com/extra.json' },
        method: {
          [keyword]: [
            method('card', { currency: { default: 'USD' } }),
            method('bank', { iban: { type: 'string' } }),
          ],
        },
      },
    });

    const payment = node('Payment', { extra: {}, method: { kind: 'bank', iban: 'x' } });
    expect(withDefaults.validateNode(payment)).toEqual({ valid: true, errors: [] });
    expect(payment.properties).toEqual({
      extra: { currency: 'USD' },
      method: { kind: 'bank', iban: 'x' },
    });
  });

  it('checks the coerced value after a reference', () => {
    const coercing = new Validator(registry, { coerceTypes: true });
    registry.registerNodeSchema('Count', { $id: 'https://example.com/count.json', type: 'integer' });
    registry.registerNodeSchema('Order', {
      properties: { count: { allOf: [{ $ref: 'https://example.com/count.json' }, { enum: [5] }] } },
    });

    const order = node('Order', { count: '5' });
    expect(coercing.validateNode(order)).toEqual({ valid: true, errors: [] });
    expect(order.properties).toEqual({ count: 5 });
  });

  // AJV checks the coerced value, and skips defaults in anyOf, only where it replaces a reference
  it.each([
    ['an alias', '#/$defs/alias'],
    ['an alias of another schema', '#/$defs/far'],
    ['an anchor', '#named'],
    ['a schema with an embedded $id', '#/$defs/embedded'],
    ['a schema with a property named $id', '#/$defs/property'],
  ])('treats a reference to %s as AJV does', (_name, ref) => {
    const changing = new Validator(registry, { coerceTypes: true, useDefaults: true });
    const base = 'https://example.com/shapes.json';
    const shape = { type: ['integer', 'object'], properties: { size: { default: 1 } }, required: ['name'] };
    registry.registerNodeSchema('Other', { $id: 'https://example.com/other.json', $defs: { shape } });
    registry.registerNodeSchema('Shapes', {
      $id: base,
      $defs: {
        shape,
        alias: { $ref: '#/$defs/shape' },
        far: { $ref: 'other.json#/$defs/shape' },
        named: { $anchor: 'named', ...shape },
        embedded: { ...shape, properties: { size: { $id: 'size.json', default: 1 } } },
        property: { ...shape, properties: { ...shape.properties, $id: { type: 'string' } } },
      },
    });
    registry.registerNodeSchema('Order', {
      properties: {
        count: { $ref: base + ref, minimum: 10 },
        item: { anyOf: [{ $ref: base + ref }, { type: 'object' }] },
      },
    });

    const order = node('Order', { count: '12', item: {} });
    expect(changing.validateNode(order)).toEqual({ valid: true, errors: [] });
    expect(order.properties).toEqual({ count: 12, item: {} });
    expect(changing.validateNode(node('Order', { count: '5' })).errors[0].keyword).toBe('minimum');
  });

  it.each([[['Person', 'Company']], [['Company', 'Person']], [['Deal', 'Person', 'Company', 'Deal']]])(
    'treats shared parts of schemas that reference each other the same way in the order %s',
    (order) => {
      const changing = new Validator(registry, { coerceTypes: true, useDefaults: true });
      const part = (name: string) => ({ $ref: `https://example.com/company.json#/$defs/${name}` });
      const person = { $ref: 'https://example.com/person.json' };
      registry.registerNodeSchema('Person', {
        $id: person.$ref,
        type: 'object',
        properties: {
          contact: { anyOf: [part('phone'), part('email')] },
          level: { ...part('level'), enum: [7] },
        },
      });
      registry.registerNodeSchema('Company', {
        $id: 'https://example.com/company.json',
        type: 'object',
        properties: { buyer: person },
        $defs: {
          phone: { type: 'object', properties: { country: { default: 'US' } }, required: ['number'] },
          email: { type: 'object', properties: { address: {} }, additionalProperties: false },
          level: { type: 'integer' },
        },
      });
      registry.registerNodeSchema('Deal', { properties: { support: part('phone'), buyer: person } });

      for (const type of order) {
        const data = { contact: { address: 'a@x' }, level: '7' };
        const checked = node(type, type === 'Person' ? data : { buyer: data });
        expect(changing.validateNode(checked)).toEqual({ valid: true, errors: [] });
        expect(data).toEqual({ contact: { address: 'a@x' }, level: 7 });
      }
    }
  );

  it("treats a schema's own alias of another schema as AJV does", () => {
    const changing = new Validator(registry, { coerceTypes: true });
    registry.registerNodeSchema('Count', { $id: 'https://example.com/count.json', $defs: { n: { type: 'integer' } } });
    registry.registerNodeSchema('Order', {
      $id: 'https://example.com/order.json',
      $defs: { count: { $ref: 'count.json#/$defs/n' } },
      properties: { count: { $ref: '#/$defs/count', enum: [7] } },
    });
    registry.registerNodeSchema('Basket', { properties: { order: { $ref: 'https://example.com/order.json' } } });

    expect(changing.validateNode(node('Order', { count: '7' })).errors).toEqual([]);
    expect(changing.validateNode(node('Basket', { order: { count: '7' } })).errors).toEqual([]);
  });

  it('applies a replaced edge schema to types that reference it', () => {
    const since = { $id: 'https://example.com/since.json', type: 'object' };
    const graph = new Graph({ strictValidation: true });
    graph.registerEdgeSchema('SINCE', since);
    graph.registerSchema('Person', { properties: { since: { $ref: since.$id } } });
    graph.addNode(node('Person', { since: {} }));

    graph.registerEdgeSchema('SINCE', { ...since, required: ['year'] });

    expect(() => graph.addNode({ ...node('Person', { since: {} }), id: 'other' })).toThrow('Validation failed');
  });

  it('reports references that only lead back to each other', () => {
    const alias = (name: string, target: string) =>
      registry.registerNodeSchema(name, {
        $id: `https://example.com/${name}.json`,
        $defs: { a: { $ref: `${target}.json#/$defs/a` } },
      });
    alias('one', 'two');
    alias('two', 'three');
    alias('three', 'one');
    registry.registerNodeSchema('Person', {
      properties: { x: { $ref: 'https://example.com/one.json#/$defs/a' } },
    });

    expect(validator.validateNode(node('Person', { x: 1 })).errors[0].message).toContain("can't resolve reference");
  });

  it('fails every time when a referenced schema cannot compile', () => {
    registry.registerNodeSchema('Broken', { $id: 'https://example.com/broken.json', $ref: 'missing' });
    registry.registerNodeSchema('Person', { properties: { x: { $ref: 'https://example.com/broken.json' } } });

    for (const type of ['Person', 'Person', 'Broken', 'Person']) {
      expect(validator.validateNode(node(type, {})).errors[0].message).toContain("can't resolve reference");
    }
  });

  it('stops resolving an $id that is no longer registered', () => {
    const address = { $id: 'https://example.com/v1.json', type: 'object' };
    registry.registerNodeSchema('Address', address);
    registry.registerNodeSchema('Person', { type: 'object', properties: { home: { $ref: address.$id } } });
    expect(validator.validateNode(node('Person')).valid).toBe(true);

    registry.registerNodeSchema('Address', { ...address, $id: 'https://example.com/v2.json' });
    validator.clearCache();

    expect(validator.validateNode(node('Person')).errors[0].message).toContain("can't resolve reference");
  });

  it('is not affected by schemas that a type does not reference', () => {
    const x = (required: string) => ({ $id: 'https://example.com/x.json', type: 'object', required: [required] });
    const embeds = (schema: object) => ({
      type: 'object',
      properties: { x: { $ref: 'https://example.com/x.json' } },
      $defs: { x: schema },
    });
    registry.registerNodeSchema('A', embeds(x('a')));
    registry.registerNodeSchema('B', embeds(x('b')));
    registry.registerNodeSchema('X', x('other'));

    for (const type of ['X', 'A', 'B', 'A']) {
      validator.validateNode(node(type));
    }

    expect(validator.validateNode(node('A', { x: { a: 1 } }))).toEqual({ valid: true, errors: [] });
    expect(validator.validateNode(node('A', { x: { b: 1 } })).valid).toBe(false);
    expect(validator.validateNode(node('B', { x: { b: 1 } }))).toEqual({ valid: true, errors: [] });
  });
});
