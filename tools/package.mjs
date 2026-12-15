#!/usr/bin/env node
// Builds mrsealhh.review-nav-<version>.octoplugin (a plain zip) with no external dependencies.
// Usage: node tools/package.mjs
import { readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const RUNTIME = ['plugin.json', 'main.js', 'README.md'];

const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
        let c = n;
        for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
}

const DOS_DATE = (2026 - 1980) << 9 | 1 << 5 | 1;
const DOS_TIME = 0;

function localHeader(entry) {
    const name = Buffer.from(entry.name, 'utf8');
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034B50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(0, 8);
    header.writeUInt16LE(DOS_TIME, 10);
    header.writeUInt16LE(DOS_DATE, 12);
    header.writeUInt32LE(entry.crc, 14);
    header.writeUInt32LE(entry.data.length, 18);
    header.writeUInt32LE(entry.data.length, 22);
    header.writeUInt16LE(name.length, 26);
    header.writeUInt16LE(0, 28);
    return Buffer.concat([header, name, entry.data]);
}

function centralHeader(entry) {
    const name = Buffer.from(entry.name, 'utf8');
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014B50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(0x0800, 8);
    header.writeUInt16LE(0, 10);
    header.writeUInt16LE(DOS_TIME, 12);
    header.writeUInt16LE(DOS_DATE, 14);
    header.writeUInt32LE(entry.crc, 16);
    header.writeUInt32LE(entry.data.length, 20);
    header.writeUInt32LE(entry.data.length, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt16LE(0, 30);
    header.writeUInt16LE(0, 32);
    header.writeUInt16LE(0, 34);
    header.writeUInt16LE(0, 36);
    header.writeUInt32LE(0, 38);
    header.writeUInt32LE(entry.offset, 42);
    return Buffer.concat([header, name]);
}

async function main() {
    const manifest = JSON.parse(await readFile(path.join(root, 'plugin.json'), 'utf8'));
    const entries = [];
    let offset = 0;
    const chunks = [];
    for (const name of RUNTIME) {
        const data = await readFile(path.join(root, name));
        const entry = { name, data, crc: crc32(data), offset };
        const local = localHeader(entry);
        entries.push(entry);
        chunks.push(local);
        offset += local.length;
    }
    const central = entries.map(centralHeader);
    const centralSize = central.reduce((sum, buffer) => sum + buffer.length, 0);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054B50, 0);
    end.writeUInt16LE(0, 4);
    end.writeUInt16LE(0, 6);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(centralSize, 12);
    end.writeUInt32LE(offset, 16);
    end.writeUInt16LE(0, 20);

    const archive = Buffer.concat([...chunks, ...central, end]);
    const output = path.join(root, `${manifest.id}-${manifest.version}.octoplugin`);
    await writeFile(output, archive);
    console.log(`packed ${entries.length} files (${(archive.length / 1024).toFixed(1)} KiB) -> ${path.relative(process.cwd(), output)}`);
    if (archive.length > 16 * 1024 * 1024) {
        console.error('archive exceeds the 16 MiB marketplace limit');
        process.exitCode = 1;
    }
}

await main();
