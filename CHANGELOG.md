# Changelog

## Unreleased

### Fixed

- Canonicalization now preserves an own JSON `__proto__` key as an enumerable
  data property without changing the result object's ordinary prototype.
  Nested cloning, sorted object keys, array order and omission of undefined
  object values are preserved. Consumers storing canonical strings or hashes
  for objects with this key should regenerate those values: earlier versions
  could omit the key from serialized output.

### Security

- Raised the `ajv` floor to `^8.18.0` and refreshed the locked `fast-uri`, the
  two runtime packages with published advisories.
- Upgraded the test runner to Vitest 4, which needs Node 20.19+ or 22.12+ for
  development, and removed the unused ESLint packages.
- Pinned GitHub Actions to full commit SHAs with read-only workflow permissions.

### Tests

- Added dependency-free canonicalization regression tests, including nested
  prototype-like keys, descriptors, nonmutation and JSON compatibility.
  Run `npm run test:canonicalize` with Node 24 or later (native TypeScript
  loading). This focused command does not change the package's runtime support
  policy or replace the existing Vitest suite.
