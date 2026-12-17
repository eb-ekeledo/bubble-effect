// node build.mjs: compiles BubbleLens.jsx to react.js (plain JS, keeps its 'use client', imports ./bubble-lens.js)
// and copies its types to react.d.ts. bubble-lens.js ships as written, no build needed.
import { build } from 'esbuild';
import fs from 'node:fs';

await build({
  entryPoints: ['BubbleLens.jsx'],
  outfile: 'react.js',
  format: 'esm',
  jsx: 'automatic',
  bundle: true,
  external: ['react', 'react-dom', 'react/jsx-runtime', './bubble-lens.js'],
  target: 'es2020',
  logLevel: 'info',
});
fs.writeFileSync('react.d.ts', fs.readFileSync('BubbleLens.d.ts', 'utf8'));
