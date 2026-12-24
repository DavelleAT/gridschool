// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { expect, test } from 'vitest';

test('The engine entry keeps the Play library and all 22 Watch lessons in separate lazy chunks', async () => {
  const entryPath = fileURLToPath(new URL('../index.ts', import.meta.url));
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      lib: { entry: entryPath, formats: ['es'], fileName: 'engine' },
      write: false,
    },
  });
  // The library build has one output per format (ES only).
  if (!Array.isArray(result)) throw new Error('Expected Vite library build outputs');
  const chunks = result.flatMap((item) => item.output).filter((item) => item.type === 'chunk');
  const entry = chunks.find((chunk) => chunk.isEntry);
  if (!entry) throw new Error('Expected an engine entry chunk');
  const dataModules = (id: string) =>
    id.includes('/engine/watch/') ||
    id.endsWith('/engine/play-library.ts') ||
    (id.includes('/engine/steps/') && !/\/(?:index|format|frames)\.ts$/.test(id));
  expect(Object.keys(entry.modules).some(dataModules)).toBe(false);

  const dataChunks = chunks.filter((chunk) => Object.keys(chunk.modules).some(dataModules));
  expect(dataChunks).toHaveLength(23);
  expect(entry.dynamicImports).toEqual(expect.arrayContaining(dataChunks.map((chunk) => chunk.fileName)));
  for (const chunk of dataChunks) {
    expect(chunk.isDynamicEntry).toBe(true);
    expect(Object.keys(chunk.modules).filter(dataModules)).toHaveLength(1);
  }
});
