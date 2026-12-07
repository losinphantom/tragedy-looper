import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { expect, it } from 'vitest';

it('生产网页 JavaScript 不携带官方机密剧本目录', async () => {
  const result = await build({
    root: fileURLToPath(new URL('../../web', import.meta.url)),
    build: { write: false },
    logLevel: 'silent',
  });
  const bundles = Array.isArray(result) ? result : [result];
  const chunks = bundles.flatMap((bundle) => 'output' in bundle
    ? bundle.output.flatMap((item) => item.type === 'chunk' ? [item.code] : [])
    : []);
  expect(chunks.length).toBeGreaterThan(0);
  for (const code of chunks) {
    expect(code).not.toMatch(/mastermindHintsZh|一名女学生意外知晓了某个不可告人的秘密/);
  }
});
