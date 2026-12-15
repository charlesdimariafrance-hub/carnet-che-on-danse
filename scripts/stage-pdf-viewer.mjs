import { cp, mkdir } from 'node:fs/promises';

const source = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const target = new URL('../public/pdfjs/', import.meta.url);
await mkdir(target, { recursive: true });

const build = ['pdf.min.mjs', 'pdf.worker.min.mjs', 'pdf.renderer.min.mjs'];
const resources = ['LICENSE', 'cmaps', 'iccs', 'standard_fonts', 'wasm'];
await Promise.all([
  ...build.map(file => cp(new URL('legacy/build/' + file, source), new URL(file, target))),
  ...resources.map(file => cp(new URL(file, source), new URL(file, target), { recursive: true })),
]);
