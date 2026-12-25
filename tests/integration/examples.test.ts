/**
 * Runs the documented examples so they cannot drift from the public API.
 * `npm run typecheck:public-api` also compiles them against the built package.
 */

import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('documented examples', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('README Quick Start matches examples/quick-start.ts', () => {
    const quickStart = read('README.md').match(/## Quick Start\n[\s\S]*?```typescript\n([\s\S]*?)```/);

    expect(quickStart?.[1]).toBe(read('examples/quick-start.ts'));
  });

  it('Quick Start runs and returns the documented results', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    await import('../../examples/quick-start.js');

    expect(log).toHaveBeenCalledWith({
      people: 2,
      friends: ['bob'],
      reachable: ['alice', 'bob'],
      path: ['alice', 'bob'],
      version: '1.0.0',
    });
  });

  it('demo runs to completion without a failed check', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    await import('../../demo.js');

    const output = log.mock.calls.flat().join('\n');
    expect(output).toContain('Validation correctly rejected invalid node');
    expect(output).toContain('Demo Complete!');
    expect(output).not.toContain('❌');
  });
});
