import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');
const MAX_FILE_BYTES = 500 * 1024; // 500 KiB budget per deployed file

function walk(dir) {
    const files = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            files.push(...walk(fullPath));
        } else if (entry.isFile()) {
            files.push(fullPath);
        }
    }
    return files;
}

if (!fs.existsSync(distDir)) {
    console.error(`dist directory not found at ${distDir}. Run "npm run build" first.`);
    process.exit(1);
}

const files = walk(distDir);
const oversized = [];
let largest = { relPath: '', size: 0 };

for (const filePath of files) {
    const { size } = fs.statSync(filePath);
    const relPath = path.relative(distDir, filePath);
    if (size > largest.size) {
        largest = { relPath, size };
    }
    if (size > MAX_FILE_BYTES) {
        oversized.push({ relPath, size });
    }
}

if (oversized.length > 0) {
    console.error(`Bundle size check failed (${oversized.length} file(s) exceed ${MAX_FILE_BYTES / 1024} KiB):`);
    for (const item of oversized) {
        console.error(`  - ${item.relPath}: ${(item.size / 1024).toFixed(1)} KiB`);
    }
    process.exit(1);
}

console.log(
    `Bundle size check passed: ${files.length} files, largest is ${largest.relPath} (${(largest.size / 1024).toFixed(1)} KiB / ${MAX_FILE_BYTES / 1024} KiB limit).`,
);
