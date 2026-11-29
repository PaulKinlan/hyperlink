import fs from 'node:fs/promises';
import path from 'node:path';

const OUTPUT_DIR = path.join(process.cwd(), 'dist', 'wasm');

async function findLocalDistDirs() {
  const roots = [
    path.join(process.cwd(), 'node_modules'),
    path.resolve(process.cwd(), '..', '..', 'node_modules'),
  ];
  const candidates = [];
  for (const root of roots) {
    candidates.push(
      path.join(root, '@huggingface', 'transformers', 'dist'),
      path.join(
        root,
        '@huggingface',
        'transformers',
        'node_modules',
        'onnxruntime-web',
        'dist',
      ),
      path.join(root, 'onnxruntime-web', 'dist'),
    );
  }

  const dirs = [];
  for (const dir of candidates) {
    try {
      const stat = await fs.stat(dir);
      if (stat.isDirectory()) {
        dirs.push(dir);
      }
    } catch {
      // Directory does not exist
    }
  }
  return dirs;
}

async function copyLocalWasmAssets(distDirs) {
  const copiedNames = new Set();
  for (const dir of distDirs) {
    const entries = await fs.readdir(dir);
    for (const entry of entries) {
      if (
        (entry.startsWith('ort-wasm') || entry.startsWith('transformers.')) &&
        !copiedNames.has(entry)
      ) {
        await fs.copyFile(path.join(dir, entry), path.join(OUTPUT_DIR, entry));
        copiedNames.add(entry);
      }
    }
  }
  return copiedNames.size;
}

async function main() {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const localDirs = await findLocalDistDirs();
  const copied = await copyLocalWasmAssets(localDirs);

  if (copied === 0) {
    console.error(
      '❌ No local @huggingface/transformers WASM assets found in node_modules.',
    );
    process.exit(1);
  }

  console.log(
    `✅ Copied ${copied} local Transformers.js / ONNX WASM assets to ${OUTPUT_DIR}`,
  );
}

main();
