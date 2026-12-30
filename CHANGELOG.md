# Changelog

## Unreleased

### Added

- `Graph.updateNode` and `Graph.updateEdge` replace the whole node or edge that
  has the same ID. Properties are not merged. A node keeps its edges, and an edge
  may change its type, source and target. With `strictValidation`, the new
  properties are checked first.
- `Graph.neighbors`, `Graph.degree` and `Graph.subgraph`. The functions of the same
  names need a `Storage`, which `Graph` does not expose. Add a `version` to the
  result of `subgraph` to import it as a bundle.
- Added the MIT `LICENSE` file, with Consiliency as the copyright holder.
- Marked the package as private, so that `npm publish` refuses to run. `npm pack`
  still works.

### Fixed

- Canonicalization now preserves an own JSON `__proto__` key as an enumerable
  data property without changing the result object's ordinary prototype.
  Nested cloning, sorted object keys, array order and omission of undefined
  object values are preserved. Consumers storing canonical strings or hashes
  for objects with this key should regenerate those values: earlier versions
  could omit the key from serialized output.

- A graph with `strictValidation` now checks bundle properties on `import()`,
  before changing any data. Bundles with invalid properties, or with a type that
  has no schema or one that cannot compile, were accepted before and are now
  rejected. `skipValidation: true` skips this and the structure checks.
- Importing schemas now takes effect at once. Types that had already been
  validated kept their old rules.
- Replacing a schema that has the same `$id`, or editing and re-registering the
  same schema object, now works. Registering a schema recompiles every type on
  its next use, so register schemas before adding data.
- A schema can reference another registered schema by `$id`, whichever type is
  validated first, and picks up a replacement of that schema. An `$id` that is
  only embedded in another type's schema no longer resolves on its own. It did if
  that type was validated first. Reference it through the registered schema, as in
  `https://example.com/person.json#/$defs/address`. Nor can `$schema` name
  another registered schema.
- A schema that fails its own check now fails every time. Some, such as those with
  an unsupported `$schema`, failed only on the first validation before. Others
  already failed every time.
- Export now writes values with a `toJSON` method, such as dates, as
  `JSON.stringify` does. Dates were exported as `{}`, so their contents were
  lost. Other such values were exported as their raw fields. Stored bundles and
  hashes that contain any of them will differ. Schemas checked on import see the
  exported form, so store and describe a date as a string.
- With `merge: true`, bundle edges can reference nodes already in the graph.
- `subgraph` ignores repeated IDs and no longer shares nested arrays, plain
  objects or dates with the stored graph.
- Any failure to add a node during import is now reported as `BundleImportError`,
  as most edge failures already were. With validation skipped, so are missing `nodes`
  or `edges` arrays.
- A schema for a type named `__proto__` is no longer lost on export.

### Documentation

- Replaced the README Quick Start, which did not compile or run, and added it as
  `examples/quick-start.ts`. Tests now run it and the demo, and CI compiles both
  against the built package.
- Corrected installation, validation and relationship documentation:
  properties are checked only with `strictValidation: true`, and relationships
  are recorded but not enforced.
- Updated the roadmap to show which Phase 1 criteria are still open.
- Documented that `Graph` keeps the caller's objects, that property filters
  compare with `===`, and that importing a bundle without `schemas` keeps the
  registered schemas.

### Security

- Raised the `ajv` floor to `^8.18.0` and refreshed the locked `fast-uri`, the
  two runtime packages with published advisories. The `fast-uri` refresh covers
  this repository only: consumers with an older lockfile should update it to
  3.1.9 or later themselves.
- Upgraded the test runner to Vitest 4 and removed the unused ESLint packages.
  Development now needs Node 20.19+ or 22.12+, required by the locked Vite 8.
- Pinned GitHub Actions to full commit SHAs with read-only workflow permissions.
- CI now runs the Vitest suite with the existing 80% coverage thresholds.

### Tests

- Added dependency-free canonicalization regression tests, including nested
  prototype-like keys, descriptors, nonmutation and JSON compatibility.
  Run `npm run test:canonicalize` with Node 24 or later (native TypeScript
  loading). This focused command does not change the package's runtime support
  policy or replace the existing Vitest suite.
