# Changelog

## Unreleased

### Fixed

- Canonicalization now preserves an own JSON `__proto__` key as an enumerable
  data property without changing the result object's ordinary prototype.
  Nested cloning, sorted object keys, array order and omission of undefined
  object values are preserved. Consumers storing canonical strings or hashes
  for objects with this key should regenerate those values: earlier versions
  could omit the key from serialized output.

### Documentation

- Replaced the README Quick Start, which did not compile or run, and added it as
  `examples/quick-start.ts`. Tests now run it and the demo, and CI compiles both
  against the built package.
- Corrected installation, validation and relationship documentation:
  properties are checked only with `strictValidation: true`, and relationships
  are recorded but not enforced. Behavior is unchanged.
- Updated the roadmap to show which Phase 1 criteria are still open.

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
