// Downloads the speech engine and the Hindi model once, checks them against
// pinned SHA-256 hashes, and puts them in vendor/. After this the app needs no
// internet.   npm run setup
//
// - vosk-browser 0.0.8 (Apache-2.0): the Vosk recogniser as WebAssembly
// - vosk-model-small-hi-0.22 (Apache-2.0): small Hindi model
//
// The model is published as .zip; the engine reads .tar.gz, so it is repacked
// here with Node built-ins only.

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { gunzipSync, gzipSync, inflateRawSync } from 'node:zlib';

const VENDOR = new URL('../vendor/', import.meta.url);

const ENGINE = {
  url: 'https://registry.npmjs.org/vosk-browser/-/vosk-browser-0.0.8.tgz',
  sha256: 'fd16fc7e64c935d7a79cf07c8f67d84232b6485376a59144af8a234979a9a4b4',
  member: 'package/dist/vosk.js',
  out: 'vosk.js',
};
const MODEL = {
  url: 'https://alphacephei.com/vosk/models/vosk-model-small-hi-0.22.zip',
  sha256: '7c50a10866889f0ac21d912c20537a055a597ed09fc1d3e5bcd798f9f0017e48',
  out: 'model-hi.tar.gz',
};

async function exists(url) {
  return access(url).then(() => true, () => false);
}

async function download({ url, sha256 }) {
  process.stdout.write(`Downloading ${url}\n`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  const got = createHash('sha256').update(data).digest('hex');
  if (got !== sha256) throw new Error(`checksum mismatch for ${url}\n  expected ${sha256}\n  got      ${got}`);
  return data;
}

export function* readZip(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip file');
  let at = buf.readUInt32LE(end + 16);
  for (let n = buf.readUInt16LE(end + 10); n > 0; n--) {
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLength);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw new Error(`unsupported zip method ${method}`);
    yield { name, data: method === 8 ? inflateRawSync(raw) : raw };
    at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
}

export function* readTar(buf) {
  for (let at = 0; at + 512 <= buf.length && buf[at] !== 0;) {
    const name = buf.toString('utf8', at, at + 100).replace(/\0.*$/s, '');
    const size = parseInt(buf.toString('ascii', at + 124, at + 136), 8);
    yield { name, data: buf.subarray(at + 512, at + 512 + size) };
    at += 512 + Math.ceil(size / 512) * 512;
  }
}

export function writeTar(entries) {
  const out = [];
  for (const { name, data } of entries) {
    const dir = name.endsWith('/');
    const h = Buffer.alloc(512);
    h.write(name, 0, 100);
    h.write(dir ? '0000755\0' : '0000644\0', 100);
    h.write('0000000\0', 108);
    h.write('0000000\0', 116);
    h.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
    h.write('00000000000\0', 136);
    h.write('        ', 148);
    h.write(dir ? '5' : '0', 156);
    h.write('ustar\x0000', 257);
    h.write(`${h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0')}\0 `, 148);
    out.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  out.push(Buffer.alloc(1024));
  return Buffer.concat(out);
}

async function main() {
  await mkdir(VENDOR, { recursive: true });

  const engineFile = new URL(ENGINE.out, VENDOR);
  if (!(await exists(engineFile))) {
    const tar = gunzipSync(await download(ENGINE));
    const entry = [...readTar(tar)].find((e) => e.name === ENGINE.member);
    if (!entry) throw new Error(`${ENGINE.member} is missing from the package`);
    await writeFile(engineFile, entry.data);
  }

  const modelFile = new URL(MODEL.out, VENDOR);
  if (!(await exists(modelFile))) {
    const zip = await download(MODEL);
    await writeFile(modelFile, gzipSync(writeTar(readZip(zip))));
  }

  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  process.stdout.write(`Speech engine ready for open-captions ${version}. Next: npm start\n`);
}

if (process.argv[1]?.endsWith('setup.mjs')) {
  main().catch((err) => {
    process.stderr.write(`setup failed: ${err.message}\n`);
    process.exitCode = 1;
  });
}
