import { cp, mkdir, rm } from 'node:fs/promises';
import { build } from 'esbuild';
import { getBuildOptions, outputDir, projectRoot } from './esbuild-options.mjs';

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });
await build(await getBuildOptions());
await cp(`${projectRoot}/index.html`, `${outputDir}/index.html`);
console.log('Built Worker static assets in dist/.');
