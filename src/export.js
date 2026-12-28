// Export a transcript as plain text or as SRT subtitles (save/export is a v1 feature).

import { lineText } from './caption-session.js';

export function formatSrtTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    throw new RangeError('time must be a non-negative number of seconds');
  }
  const ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(r, 3)}`;
}

export function toPlainText(lines, mode) {
  if (lines.length === 0) return '';
  return lines.map((l) => (l.speaker ? `${l.speaker.name}: ` : '') + lineText(l, mode)).join('\n') + '\n';
}

// Lines without timing cannot go into SRT, so they are skipped.
export function toSrt(lines, mode) {
  return lines
    .filter((l) => l.start != null && l.end != null)
    .map((l, i) => {
      const who = l.speaker ? `${l.speaker.name}: ` : '';
      return `${i + 1}\n${formatSrtTime(l.start)} --> ${formatSrtTime(l.end)}\n${who}${lineText(l, mode)}\n`;
    })
    .join('\n');
}
