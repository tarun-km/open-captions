#!/usr/bin/env node
// Command-line runner for the first slice.
//
//   node src/cli.js examples/sample-results.json --glossary examples/glossary.json
//   node src/cli.js examples/sample-results.json --srt
//   node src/cli.js examples/sample-results.json --live
//
// Input is a JSON array of recogniser results (see docs/first-slice.md).
// Transcript goes to stdout; the --live view goes to stderr.

import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { CaptionSession, Glossary } from './caption-session.js';
import { ScriptedEngine, runEngine } from './engine.js';
import { toPlainText, toSrt } from './export.js';

const USAGE = `Usage: node src/cli.js <results.json> [--glossary <glossary.json>] [--srt] [--live]

  --glossary <file>  JSON object of { "wrong": "right" } fixes
  --srt              write SRT subtitles instead of plain text
  --live             also print the on-screen view after each result (stderr)
`;

export function parseArgs(argv) {
  const opts = { input: null, glossary: null, srt: false, live: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--glossary') opts.glossary = argv[++i];
    else if (arg === '--srt') opts.srt = true;
    else if (arg === '--live') opts.live = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.startsWith('--')) throw new Error(`unknown option: ${arg}`);
    else if (opts.input === null) opts.input = arg;
    else throw new Error(`unexpected argument: ${arg}`);
  }
  return opts;
}

function formatView({ lines, partial }) {
  const rows = lines.map((l) => (l.speaker ? `${l.speaker.name}: ` : '') + l.text);
  if (partial) rows.push(`… ${(partial.speaker ? `${partial.speaker.name}: ` : '')}${partial.text}`);
  return rows.join('\n') + '\n---\n';
}

export async function main(argv) {
  const opts = parseArgs(argv);
  if (opts.help || opts.input === null) {
    process.stdout.write(USAGE);
    return opts.help ? 0 : 2;
  }

  const results = JSON.parse(await readFile(opts.input, 'utf8'));
  if (!Array.isArray(results)) throw new Error('results file must contain a JSON array');

  const glossaryEntries = opts.glossary
    ? JSON.parse(await readFile(opts.glossary, 'utf8'))
    : {};
  const session = new CaptionSession({ glossary: new Glossary(glossaryEntries), maxLines: 3 });

  const onView = opts.live ? (view) => process.stderr.write(formatView(view)) : undefined;
  const transcript = await runEngine(new ScriptedEngine(results), session, onView);

  process.stdout.write(opts.srt ? toSrt(transcript) : toPlainText(transcript));
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    (err) => {
      process.stderr.write(`error: ${err.message}\n`);
      process.exitCode = 1;
    },
  );
}
