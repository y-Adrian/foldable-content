#!/usr/bin/env node
/**
 * Build the installable plugin archives without third-party dependencies.
 * `npm run package` runs the production build first, then this script.
 */
import { deflateRawSync } from "node:zlib";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const releaseDir = path.join(root, "release");
const demoVault = path.join(root, "examples", "demo-vault");
const manifest = JSON.parse(
  await readFile(path.join(root, "manifest.json"), "utf8"),
);
const { id, version } = manifest;
const demoPluginDir = path.join(
  demoVault,
  ".obsidian",
  "plugins",
  id,
);

const pluginFiles = ["main.js", "manifest.json", "styles.css"];

for (const file of pluginFiles) {
  if (!existsSync(path.join(root, file))) {
    throw new Error(`Missing ${file}. Run "npm run build" before packaging.`);
  }
}

await mkdir(releaseDir, { recursive: true });
await mkdir(demoPluginDir, { recursive: true });

// Keep the example vault directly openable, not just the zip.
for (const file of pluginFiles) {
  await copyFile(path.join(root, file), path.join(demoPluginDir, file));
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Minimal portable ZIP writer (deflate, UTF-8 file names). It supports enough
 * of the format for macOS Archive Utility, Windows Explorer, and `unzip`.
 */
function createZip(entries) {
  const now = new Date();
  const dosTime =
    ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) &
    0xffff;
  const dosDate =
    (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) &
    0xffff;
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const fileName = Buffer.from(name, "utf8");
    const compressed = deflateRawSync(data, { level: 9 });
    const checksum = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 file name
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(fileName.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, fileName, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x031e, 4); // made by: Unix, ZIP 3.0
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(fileName.length, 28);
    central.writeUInt16LE(0, 30); // extra length
    central.writeUInt16LE(0, 32); // comment length
    central.writeUInt16LE(0, 34); // disk number
    central.writeUInt16LE(0, 36); // internal attributes
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, fileName);

    offset += local.length + fileName.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, end]);
}

async function collectFiles(dir, prefix) {
  const collected = [];
  const items = await readdir(dir, { withFileTypes: true });
  for (const item of items.sort((a, b) => a.name.localeCompare(b.name))) {
    if (item.name === ".DS_Store") continue;
    const fullPath = path.join(dir, item.name);
    if (item.isDirectory()) {
      collected.push(...(await collectFiles(fullPath, `${prefix}${item.name}/`)));
    } else if (item.isFile()) {
      collected.push({ name: `${prefix}${item.name}`, data: await readFile(fullPath) });
    }
  }
  return collected;
}

const pluginEntries = [];
for (const file of pluginFiles) {
  pluginEntries.push({
    name: `${id}/${file}`,
    data: await readFile(path.join(root, file)),
  });
}
const pluginZipPath = path.join(releaseDir, `${id}-${version}.zip`);
await writeFile(pluginZipPath, createZip(pluginEntries));

const demoEntries = await collectFiles(demoVault, `${id}-demo-vault/`);
const demoZipPath = path.join(releaseDir, `${id}-demo-vault-${version}.zip`);
await writeFile(demoZipPath, createZip(demoEntries));

for (const [label, file] of [
  ["Plugin", pluginZipPath],
  ["Demo vault", demoZipPath],
]) {
  const { size } = await stat(file);
  console.log(`${label}: ${path.relative(root, file)} (${size.toLocaleString()} bytes)`);
}
