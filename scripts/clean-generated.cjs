// Usage: node scripts/clean-generated.js

const fs = require('fs');
const path = require('path');

/**
 * Recursively walk a directory and return all .ts files (excluding .d.ts)
 */
function findTsFiles(dir) {
    let results = [];
    const list = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of list) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results = results.concat(findTsFiles(fullPath));
        } else if (
            entry.isFile() &&
            entry.name.endsWith('.ts') &&
            !entry.name.endsWith('.d.ts')
        ) {
            results.push(fullPath);
        }
    }
    return results;
}

/**
 * Delete generated files for a given .ts file
 */
function deleteGeneratedFiles(tsFile) {
    const base = tsFile.replace(/\.ts$/, '');
    const generated = [
        base + '.js',
        base + '.js.map',
        base + '.d.ts',
        base + '.d.ts.map',
    ];
    for (const file of generated) {
        if (fs.existsSync(file)) {
            fs.unlinkSync(file);
            console.log(`Deleted: ${file}`);
        }
    }
}

// Find all src directories recursively from the workspace root
function findSrcDirs(root) {
    let srcDirs = [];
    const entries = fs.readdirSync(root, { withFileTypes: true });
    for (const entry of entries) {
        const fullPath = path.join(root, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'src') {
                srcDirs.push(fullPath);
            } else {
                srcDirs = srcDirs.concat(findSrcDirs(fullPath));
            }
        }
    }
    return srcDirs;
}

// Main
const rootDir = process.cwd();
const srcDirs = findSrcDirs(rootDir);

for (const srcDir of srcDirs) {
    const tsFiles = findTsFiles(srcDir);
    for (const tsFile of tsFiles) {
        deleteGeneratedFiles(tsFile);
    }
}
console.log('Cleanup complete.');
