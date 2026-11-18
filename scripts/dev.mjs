import { cp, mkdir } from 'node:fs/promises';
import { context } from 'esbuild';
import { getBuildOptions, outputDir, projectRoot } from './esbuild-options.mjs';

await mkdir(outputDir, { recursive: true });
await cp(`${projectRoot}/index.html`, `${outputDir}/index.html`);
const ctx = await context(await getBuildOptions({ minify: false, sourcemap: 'inline' }));
await ctx.watch();
const server = await ctx.serve({ servedir: outputDir, host: '127.0.0.1', port: 5173 });
console.log(`Local app: http://${server.host}:${server.port}`);
