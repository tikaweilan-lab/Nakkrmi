import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const ROOT_FILES = [
  "package.json",
  "bun.lock",
  "tsconfig.json",
  "next.config.mjs",
  "tailwind.config.ts",
  "postcss.config.mjs",
  "components.json",
  "eslint.config.mjs",
  "bunfig.toml",
  ".gitignore",
  ".node-version",
  ".npmrc",
  "next-env.d.ts",
];

const ROOT_DIRS = ["src", "public"];

const SKIP_DIRS = new Set(["node_modules", ".next", ".git"]);

// Fixed DOS timestamp (2026-01-01 00:00) keeps the archive deterministic.
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

const crc32 = (data: Uint8Array) => {
  let crc = 0xffffffff;
  for (let index = 0; index < data.length; index += 1) {
    crc = CRC_TABLE[(crc ^ data[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const u16 = (value: number) => {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return bytes;
};

const u32 = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return bytes;
};

type ArchiveFile = { name: string; data: Uint8Array };

const collectFiles = async (): Promise<ArchiveFile[]> => {
  const root = process.cwd();
  const files: ArchiveFile[] = [];

  const add = async (absolutePath: string, name: string) => {
    files.push({ name, data: await readFile(absolutePath) });
  };

  for (const name of ROOT_FILES) {
    try {
      await add(path.join(root, name), name);
    } catch {
      // Optional config file; the archive still works without it.
    }
  }

  const walk = async (relativeDir: string): Promise<void> => {
    const entries = await readdir(path.join(root, relativeDir), {
      withFileTypes: true,
    });
    for (const entry of entries) {
      const relativePath = `${relativeDir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) {
          await walk(relativePath);
        }
      } else if (
        entry.isFile() &&
        entry.name !== ".DS_Store" &&
        !entry.name.endsWith(".zip")
      ) {
        await add(path.join(root, relativePath), relativePath);
      }
    }
  };

  for (const dir of ROOT_DIRS) {
    await walk(dir);
  }

  return files;
};

export async function buildGameArchive(): Promise<Uint8Array> {
  const files = await collectFiles();
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    const size = file.data.byteLength;
    const crc = crc32(file.data);

    localParts.push(
      u32(0x04034b50),
      u16(20),
      u16(0x0800),
      u16(0),
      u16(DOS_TIME),
      u16(DOS_DATE),
      u32(crc),
      u32(size),
      u32(size),
      u16(name.byteLength),
      u16(0),
      name,
      file.data
    );

    centralParts.push(
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0x0800),
      u16(0),
      u16(DOS_TIME),
      u16(DOS_DATE),
      u32(crc),
      u32(size),
      u32(size),
      u16(name.byteLength),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      name
    );

    offset += 30 + name.byteLength + size;
  }

  const centralOffset = offset;
  const centralSize = centralParts.reduce(
    (sum, part) => sum + part.byteLength,
    0
  );

  const parts = [
    ...localParts,
    ...centralParts,
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(centralSize),
    u32(centralOffset),
    u16(0),
  ];

  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const archive = new Uint8Array(total);
  let cursor = 0;
  for (const part of parts) {
    archive.set(part, cursor);
    cursor += part.byteLength;
  }
  return archive;
}
