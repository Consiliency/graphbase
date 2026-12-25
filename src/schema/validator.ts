/**
 * @file Validator class for JSON Schema validation using AJV
 * @description AJV-based validator for node and edge properties
 *
 * @module schema/validator
 */

import Ajv, { type FuncKeywordDefinition, type MissingRefError, type Options } from 'ajv';
import addFormats from 'ajv-formats';
import type { Node, Edge } from '../types/index.js';
import type { SchemaRegistry } from './registry.js';
import type {
  SchemaDefinition,
  ValidationResult,
  ValidationErrorDetail,
  ValidatorOptions,
} from './types.js';
import { ValidationError } from './errors.js';

type CompiledSchema = ReturnType<Ajv['compile']>;
type ResolvedSchema = NonNullable<Ajv['schemas'][string]>;
type KeywordValidator = ReturnType<NonNullable<FuncKeywordDefinition['compile']>>;

/**
 * The target of a reference to another registered schema.
 */
interface Reference {
  /** What a schema that uses the reference compiles in its place */
  standIn: ResolvedSchema;
  /** Set once the target has been compiled */
  validate?: CompiledSchema;
}

/**
 * Keyword that stands in for a referenced schema.
 */
const REFERENCE_KEYWORD = 'graphbase:reference';

/**
 * Validator provides JSON Schema validation for nodes and edges.
 *
 * @remarks
 * The Validator uses AJV (Another JSON Schema Validator) for high-performance
 * schema validation. It integrates with a SchemaRegistry to look up schemas
 * for different entity types.
 *
 * @example
 * ```typescript
 * const registry = new SchemaRegistry();
 * const validator = new Validator(registry);
 *
 * registry.registerNodeSchema('Person', {
 *   type: 'object',
 *   properties: {
 *     name: { type: 'string' }
 *   },
 *   required: ['name']
 * });
 *
 * const result = validator.validateNode({
 *   id: 'person-1',
 *   type: 'Person',
 *   properties: { name: 'Alice' }
 * });
 *
 * if (result.valid) {
 *   console.log('Node is valid!');
 * }
 * ```
 */
export class Validator {
  /**
   * The schema registry to look up schemas from.
   */
  private readonly registry: SchemaRegistry;

  /**
   * The AJV instance that checks schemas against their meta-schema.
   */
  private readonly ajv: Ajv;

  /**
   * Validator options.
   */
  private readonly options: ValidatorOptions;

  /**
   * Cache of compiled validators by schema type.
   */
  private readonly nodeValidators: Map<string, CompiledSchema>;
  private readonly edgeValidators: Map<string, CompiledSchema>;

  /**
   * Compiled targets of references between schemas, by the name AJV looks for.
   */
  private readonly references = new Map<string, Reference>();

  /**
   * Creates a new Validator.
   *
   * @param registry - The schema registry to use for lookups
   * @param options - Validator configuration options
   *
   * @example
   * ```typescript
   * const registry = new SchemaRegistry();
   *
   * // Default permissive mode
   * const validator = new Validator(registry);
   *
   * // Strict mode - requires schemas for all types
   * const strictValidator = new Validator(registry, { strict: true });
   *
   * // With format validation
   * const formatValidator = new Validator(registry, { validateFormats: true });
   * ```
   */
  constructor(registry: SchemaRegistry, options: ValidatorOptions = {}) {
    this.registry = registry;
    this.options = {
      strict: false,
      validateFormats: false,
      removeAdditional: false,
      useDefaults: false,
      coerceTypes: false,
      ...options,
    };

    this.ajv = this.createAjv();

    // Initialize validator caches
    this.nodeValidators = new Map();
    this.edgeValidators = new Map();
  }

  /**
   * Validates a node against its registered schema.
   *
   * @param node - The node to validate
   * @returns Validation result with valid flag and any errors
   *
   * @remarks
   * If no schema is registered for the node type:
   * - In permissive mode (default): returns valid
   * - In strict mode: returns invalid with "No schema registered" error
   *
   * @example
   * ```typescript
   * const result = validator.validateNode(node);
   *
   * if (result.valid) {
   *   console.log('Node is valid');
   * } else {
   *   console.log('Errors:', result.errors);
   * }
   * ```
   */
  validateNode(node: Node<Record<string, unknown>>): ValidationResult {
    const schema = this.registry.getNodeSchema(node.type);

    if (!schema) {
      if (this.options.strict) {
        return {
          valid: false,
          errors: [
            {
              path: '',
              message: `No schema registered for node type: ${node.type}`,
              keyword: 'schema',
            },
          ],
        };
      }
      // Permissive mode: no schema means valid
      return { valid: true, errors: [] };
    }

    return this.validateProperties(node.properties, schema, node.type, 'node');
  }

  /**
   * Validates an edge against its registered schema.
   *
   * @param edge - The edge to validate
   * @returns Validation result with valid flag and any errors
   *
   * @remarks
   * If no schema is registered for the edge type:
   * - In permissive mode (default): returns valid
   * - In strict mode: returns invalid with "No schema registered" error
   *
   * @example
   * ```typescript
   * const result = validator.validateEdge(edge);
   *
   * if (result.valid) {
   *   console.log('Edge is valid');
   * } else {
   *   console.log('Errors:', result.errors);
   * }
   * ```
   */
  validateEdge(edge: Edge<Record<string, unknown>>): ValidationResult {
    const schema = this.registry.getEdgeSchema(edge.type);

    if (!schema) {
      if (this.options.strict) {
        return {
          valid: false,
          errors: [
            {
              path: '',
              message: `No schema registered for edge type: ${edge.type}`,
              keyword: 'schema',
            },
          ],
        };
      }
      // Permissive mode: no schema means valid
      return { valid: true, errors: [] };
    }

    return this.validateProperties(edge.properties, schema, edge.type, 'edge');
  }

  /**
   * Validates a node and throws ValidationError if invalid.
   *
   * @param node - The node to validate
   * @throws ValidationError if the node is invalid
   *
   * @example
   * ```typescript
   * try {
   *   validator.validateNodeOrThrow(node);
   *   console.log('Node is valid!');
   * } catch (error) {
   *   if (error instanceof ValidationError) {
   *     console.log('Validation failed:', error.errors);
   *   }
   * }
   * ```
   */
  validateNodeOrThrow(node: Node<Record<string, unknown>>): void {
    const result = this.validateNode(node);

    if (!result.valid) {
      throw new ValidationError(
        `Validation failed for node '${node.id}' of type '${node.type}'`,
        result.errors,
        node.id,
        node.type
      );
    }
  }

  /**
   * Validates an edge and throws ValidationError if invalid.
   *
   * @param edge - The edge to validate
   * @throws ValidationError if the edge is invalid
   *
   * @example
   * ```typescript
   * try {
   *   validator.validateEdgeOrThrow(edge);
   *   console.log('Edge is valid!');
   * } catch (error) {
   *   if (error instanceof ValidationError) {
   *     console.log('Validation failed:', error.errors);
   *   }
   * }
   * ```
   */
  validateEdgeOrThrow(edge: Edge<Record<string, unknown>>): void {
    const result = this.validateEdge(edge);

    if (!result.valid) {
      throw new ValidationError(
        `Validation failed for edge '${edge.id}' of type '${edge.type}'`,
        result.errors,
        edge.id,
        edge.type
      );
    }
  }

  /**
   * Validates properties against a schema.
   *
   * @param properties - The properties object to validate
   * @param schema - The JSON Schema to validate against
   * @param type - The type name (for caching compiled validators)
   * @param kind - Whether this is for a 'node' or 'edge'
   * @returns Validation result
   */
  private validateProperties(
    properties: Record<string, unknown>,
    schema: SchemaDefinition,
    type: string,
    kind: 'node' | 'edge'
  ): ValidationResult {
    const cache = kind === 'node' ? this.nodeValidators : this.edgeValidators;
    let validate = cache.get(type);

    if (!validate) {
      // Compile and cache the validator
      try {
        validate = this.compile(schema);
        cache.set(type, validate);
      } catch (error) {
        return {
          valid: false,
          errors: [
            {
              path: '',
              message: `Failed to compile schema: ${error instanceof Error ? error.message : String(error)}`,
              keyword: 'schema',
            },
          ],
        };
      }
    }

    const valid = validate(properties);

    if (valid) {
      return { valid: true, errors: [] };
    }

    // Convert AJV errors to our format
    const errors: ValidationErrorDetail[] = (validate.errors ?? []).map((error) => ({
      path: error.instancePath || '/',
      message: this.formatErrorMessage(error),
      keyword: error.keyword,
      params: error.params as Record<string, unknown>,
    }));

    return { valid: false, errors };
  }

  /**
   * Creates an AJV instance with this validator's options.
   */
  private createAjv(overrides: Options = {}): Ajv {
    const ajv = new Ajv({
      allErrors: true,
      verbose: true,
      removeAdditional: this.options.removeAdditional,
      useDefaults: this.options.useDefaults,
      coerceTypes: this.options.coerceTypes,
      strict: false, // AJV's strict mode, not our validation mode
      ...overrides,
    });

    if (this.options.validateFormats) {
      addFormats(ajv);
    }
    return ajv;
  }

  /**
   * Compiles a schema and every registered schema it references.
   *
   * @remarks
   * Each schema is compiled in its own AJV instance, so schemas cannot affect each
   * other through a shared `$id`. References to other schemas compile as stand-ins.
   */
  private compile(schema: SchemaDefinition): CompiledSchema {
    const missing: MissingRefError[] = [];

    const getStandIn = (error: MissingRefError, aliases: string[] = []): ResolvedSchema => {
      const { missingRef } = error;
      let reference = this.references.get(missingRef);
      if (!reference) {
        if (aliases.includes(missingRef)) {
          throw error; // The references only lead back to each other
        }
        const standIn = this.chooseStandIn(error, (alias) => getStandIn(alias, [...aliases, missingRef]));
        reference = { standIn };
        this.references.set(missingRef, reference);
        missing.push(error);
      }
      return reference.standIn;
    };

    try {
      const validate = this.compileAlone(schema, getStandIn);
      // Grows while it runs, as compiling a target can find more references
      for (const error of missing) {
        this.references.get(error.missingRef)!.validate = this.compileTarget(error, getStandIn);
      }
      return validate;
    } catch (error) {
      // Some references may not have been compiled
      this.references.clear();
      throw error;
    }
  }

  /**
   * Chooses what a schema that uses a reference compiles in its place.
   *
   * @remarks
   * AJV replaces a reference with its target if the target is simple enough, and
   * otherwise calls it. The two differ for defaults inside `anyOf` and for checks
   * after type coercion, so this follows what AJV chooses for the target. It must
   * be settled before anything that uses the reference is compiled.
   */
  private chooseStandIn(
    error: MissingRefError,
    getStandIn: (error: MissingRefError) => ResolvedSchema
  ): ResolvedSchema {
    const { missingRef } = error;
    const call = this.createCall(missingRef);
    const inner = new Map<unknown, MissingRefError>();
    const { schemaEnv } = this.compileTarget(error, (innerError) => {
      inner.set(innerError.missingRef, innerError);
      return this.createCall(innerError.missingRef);
    });
    const resolved = schemaEnv.refs[missingRef];
    if (resolved === undefined || resolved instanceof call.constructor) {
      return call;
    }
    // The target can itself be replaced by a reference to another schema
    const next = inner.get((resolved as SchemaDefinition)[REFERENCE_KEYWORD]);
    return next ? getStandIn(next) : ({ ...call, schema: resolved } as ResolvedSchema);
  }

  /**
   * Returns the reference that AJV would follow in place of another, if any.
   *
   * @remarks
   * AJV looks through a part of a schema that is only a reference, unless that
   * reference is an anchor. It cannot do so here if the target is a stand-in.
   */
  private findAlias(ref: string, target: unknown): MissingRefError | undefined {
    const { schema, baseId } = target as ResolvedSchema;
    if (
      !ref.includes('#/') ||
      typeof schema !== 'object' ||
      typeof schema.$ref !== 'string' ||
      Object.keys(schema).some((key) => key !== '$ref' && this.ajv.RULES.all[key])
    ) {
      return undefined;
    }
    const alias = new Ajv.MissingRefError(this.ajv.opts.uriResolver, baseId, schema.$ref);
    return /#[^/]/.test(alias.missingRef) ? undefined : alias;
  }

  /**
   * Compiles the target of a reference inside the registered schema that has it.
   */
  private compileTarget(
    error: MissingRefError,
    getStandIn: (error: MissingRefError) => ResolvedSchema
  ): CompiledSchema {
    const container = this.findSchemaById(error.missingSchema);
    if (!container) {
      throw error;
    }
    return this.compileAlone({ $ref: error.missingRef }, getStandIn, [container, error.missingSchema]);
  }

  /**
   * Compiles one schema, using stand-ins for references to other schemas.
   *
   * @param schema - The schema to compile
   * @param getStandIn - Returns the stand-in for a reference, or throws
   * @param container - A schema that `schema` references, and its name
   */
  private compileAlone(
    schema: SchemaDefinition,
    getStandIn: (error: MissingRefError) => ResolvedSchema,
    container?: [schema: SchemaDefinition, name: string]
  ): CompiledSchema {
    this.ajv.validateSchema(container?.[0] ?? schema, true);
    const standIns: Record<string, ResolvedSchema> = {};

    for (;;) {
      // Start again each time: an instance keeps unfinished code from a failed attempt
      const ajv = this.createReferencingAjv();
      Object.assign(ajv.schemas, standIns);
      if (container) {
        ajv.addSchema(...container);
      }
      try {
        const validate = ajv.compile(schema);
        const roots = [validate.schemaEnv, container && ajv.schemas[container[1]]];
        const aliases = roots.flatMap((root) =>
          Object.entries(root?.refs ?? {}).flatMap(([ref, target]) => {
            const isCalled = !(ref in standIns) && target instanceof validate.schemaEnv.constructor;
            const alias = isCalled ? this.findAlias(ref, target) : undefined;
            return alias && alias.missingRef in standIns ? [[ref, alias] as const] : [];
          })
        );
        if (aliases.length === 0) {
          return validate;
        }
        for (const [ref, alias] of aliases) {
          standIns[ref] = getStandIn(alias);
        }
      } catch (error) {
        if (
          !(error instanceof Ajv.MissingRefError) ||
          error.missingRef in standIns ||
          // The container has no such part
          (container && error.missingRef === schema.$ref)
        ) {
          throw error;
        }
        standIns[error.missingRef] = getStandIn(error);
      }
    }
  }

  /**
   * Creates an AJV instance that can compile stand-ins for references.
   */
  private createReferencingAjv(): Ajv {
    return this.createAjv({ validateSchema: false }).addKeyword({
      keyword: REFERENCE_KEYWORD,
      compile: (name: string) => this.callReference(name),
    });
  }

  /**
   * Creates a stand-in that calls the validator compiled for a reference.
   */
  private createCall(name: string): ResolvedSchema {
    return this.createReferencingAjv().addSchema({ [REFERENCE_KEYWORD]: name }, name).schemas[name]!;
  }

  /**
   * Creates the function that validates data against a referenced schema.
   */
  private callReference(name: string): KeywordValidator {
    // Not yet set while a stand-in is being chosen, but then nothing is validated
    const reference = this.references.get(name);
    const call: KeywordValidator = (data, context) => {
      const validate = reference!.validate!;
      const valid = validate(data, context);
      call.errors = validate.errors ?? undefined;
      return valid;
    };
    return call;
  }

  /**
   * Finds a registered schema by its `$id`, in the normalized form AJV reports.
   */
  private findSchemaById(id: string): SchemaDefinition | undefined {
    const matches = (schema: SchemaDefinition | undefined): boolean => {
      if (typeof schema?.$id !== 'string') {
        return false;
      }
      try {
        return new Ajv.MissingRefError(this.ajv.opts.uriResolver, '', schema.$id).missingSchema === id;
      } catch {
        return false; // Not a valid URI
      }
    };

    return [
      ...this.registry.listNodeTypes().map((type) => this.registry.getNodeSchema(type)),
      ...this.registry.listEdgeTypes().map((type) => this.registry.getEdgeSchema(type)),
    ].find(matches);
  }

  /**
   * Formats an AJV error into a human-readable message.
   *
   * @param error - The AJV error object
   * @returns Formatted error message
   */
  private formatErrorMessage(error: {
    keyword: string;
    message?: string;
    params?: Record<string, unknown>;
    instancePath?: string;
  }): string {
    // AJV always provides error messages, so use them directly
    // Fallback to keyword-based message only if message is missing
    return error.message ?? `failed validation: ${error.keyword}`;
  }

  /**
   * Clears the compiled validator cache.
   *
   * @remarks
   * Call this after modifying schemas in the registry to ensure
   * validators are recompiled with the new schemas.
   *
   * @example
   * ```typescript
   * registry.registerNodeSchema('Person', newSchema);
   * validator.clearCache();
   * ```
   */
  clearCache(): void {
    this.references.clear();
    this.nodeValidators.clear();
    this.edgeValidators.clear();
  }

  /**
   * Clears the cache for a specific type.
   *
   * @remarks
   * Types whose schemas reference this one keep their compiled copy. Use
   * {@link clearCache} if any do.
   *
   * @param type - The type name to clear
   * @param kind - Whether to clear 'node', 'edge', or 'both'
   *
   * @example
   * ```typescript
   * registry.registerNodeSchema('Person', updatedSchema);
   * validator.clearCacheForType('Person', 'node');
   * ```
   */
  clearCacheForType(type: string, kind: 'node' | 'edge' | 'both' = 'both'): void {
    this.references.clear();
    if (kind === 'node' || kind === 'both') {
      this.nodeValidators.delete(type);
    }
    if (kind === 'edge' || kind === 'both') {
      this.edgeValidators.delete(type);
    }
  }
}
