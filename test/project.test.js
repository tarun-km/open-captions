// Checks that keep the app's separate files in step with each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { deflateRawSync } from 'node:zlib';
import { STRINGS, translator } from '../app/strings.js';
import { readTar, readZip, writeTar } from '../tools/setup.mjs';

const APP = new URL('../app/', import.meta.url);
const read = (path) => readFile(new URL(path, APP), 'utf8');

test('every language has every string, with the same {placeholders}', () => {
  const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const [language, strings] of Object.entries(STRINGS)) {
    assert.deepEqual(Object.keys(strings), Object.keys(STRINGS.en), language);
    for (const key of Object.keys(strings)) assert.equal(holes(strings[key]), holes(STRINGS.en[key]), `${language}.${key}`);
  }
  assert.equal(translator('hi')('minutes', { n: 5 }), '5 मिनट');
});

test('every string the page asks for exists', async () => {
  const keys = [...(await read('index.html')).matchAll(/data-t(?:-label)?="(\w+)"/g)].map((m) => m[1]);
  const used = [...(await read('app.js')).matchAll(/\bt\('(\w+)'|setStatus\('(\w+)'|confirmDelete\('(\w+)', '(\w+)'/g)].flatMap((m) => m.slice(1).filter(Boolean));
  assert.ok(keys.length > 40 && used.length > 20);
  for (const key of [...keys, ...used]) assert.ok(STRINGS.en[key], key);
});

test('offline copy covers every file the app loads', async () => {
  const shell = [...(await read('sw.js')).match(/SHELL = \[(.*?)\];/s)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const path of shell.filter((p) => p !== './')) await access(new URL(path, APP));
  const kept = new Set(shell.map((p) => new URL(p, APP).href));
  const seen = new Set();
  async function visit(url) {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    assert.ok(kept.has(url.href), `${url.href} is not in sw.js`);
    for (const [, path] of (await readFile(url, 'utf8')).matchAll(/from '(\.[^']+)'/g)) await visit(new URL(path, url));
  }
  await visit(new URL('app.js', APP));
});

test('setup repacks a zip as a tar without changing the files', () => {
  const name = Buffer.from('model/conf');
  const data = Buffer.from('hello '.repeat(200));
  const packed = deflateRawSync(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(packed.length, 20); central.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + packed.length, 16);
  const zip = Buffer.concat([local, name, packed, central, name, end]);
  const [file] = readTar(writeTar(readZip(zip)));
  assert.equal(file.name, 'model/conf');
  assert.ok(file.data.equals(data));
});
