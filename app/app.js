import { CaptionSession, Glossary, UNSURE_BELOW, lineText } from '../src/caption-session.js';
import { toPlainText, toSrt } from '../src/export.js';
import { Store, TEXT_SIZES } from '../src/store.js';
import { SCRIPT_MODES, writeWord } from '../src/script.js';
import { PACKS } from '../src/packs.js';
import { SpeakerGuesser, voicePrint } from '../src/speakers.js';
import { AudioHistory } from '../src/audio-history.js';
import { VoskStream, loadModel } from '../src/vosk-engine.js';
import { MAX_FILE_MB, loudness, openMicrophone, readAudioFile } from './audio.js';
import { LANGUAGES, translator } from './strings.js';
import { DEMO_GLOSSARY, demoResults, seedData } from './demo-data.js';

const $ = (id) => document.getElementById(id);
const store = new Store(localStorage);
let settings = store.settings;
let t = translator(settings.language);

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

const icon = (d) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
};
const PENCIL = 'M5 19l1-4L16 5l3 3L9 18z';
const CROSS = 'M7 7l10 10M17 7 7 17';

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 5000);
}

function confirmDelete(title, body) {
  const dialog = $('confirm');
  $('confirm-title').textContent = t(title);
  $('confirm-body').textContent = t(body);
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
  });
}

// ---------- Look and language ----------

function applySettings() {
  t = translator(settings.language);
  const root = document.documentElement;
  root.lang = settings.language;
  root.dataset.theme = settings.theme;
  root.style.setProperty('--caption', `${settings.textSize}px`);
  document.querySelector('meta[name=theme-color]').content = settings.theme === 'dark' ? '#0e1110' : '#ffffff';
  for (const node of document.querySelectorAll('[data-t]')) node.textContent = t(node.dataset.t);
  for (const node of document.querySelectorAll('[data-t-label]')) node.setAttribute('aria-label', t(node.dataset.tLabel));
  $('smaller').disabled = settings.textSize === TEXT_SIZES[0];
  $('larger').disabled = settings.textSize === TEXT_SIZES.at(-1);
  $('text-size').value = TEXT_SIZES.indexOf(settings.textSize);
  $('text-size').setAttribute('aria-valuetext', `${settings.textSize}`);
  renderDock();
}

function change(changes) {
  settings = store.updateSettings(changes);
  applySettings();
}

function stepText(by) {
  const at = TEXT_SIZES.indexOf(settings.textSize) + by;
  if (TEXT_SIZES[at]) change({ textSize: TEXT_SIZES[at] });
  if (following) scrollToLatest();
}

// ---------- Moving between screens ----------

let view = 'captions';
const TITLES = { captions: 'navCaptions', saved: 'navSaved', words: 'navWords', settings: 'navSettings', transcript: 'navSaved' };

function go(name, { focus = true } = {}) {
  view = name;
  for (const section of document.querySelectorAll('[data-view]')) section.hidden = section.dataset.view !== name;
  for (const button of document.querySelectorAll('[data-go]')) {
    if (TITLES[button.dataset.go] === TITLES[name]) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  document.title = `${t(TITLES[name])} · ${t('appName')}`;
  if (name === 'saved') renderSaved();
  if (name === 'words') renderWords();
  if (name === 'settings') renderSettings();
  if (name === 'captions') { renderLines(); scrollToLatest(); }
  window.scrollTo(0, 0);
  $('toast').textContent = '';
  if (focus) document.querySelector(`[data-view="${name}"] h1:not([hidden], [hidden] *)`)?.focus({ preventScroll: true });
}

// ---------- Caption lines ----------

function captionWords(words) {
  return words.flatMap((w, i) => {
    const text = writeWord(w.word, settings.script);
    const node = (w.conf ?? 1) < UNSURE_BELOW ? el('span', { className: 'unsure' }, text) : text;
    return i ? [' ', node] : [node];
  });
}

function lineNode(line, previous, onFix) {
  const same = previous && previous.speaker?.id === line.speaker?.id;
  const node = el('li', { className: same ? 'same' : '' });
  if (line.speaker) {
    node.dataset.person = line.speaker.index % 4;
    // Kept for screen readers on every line, shown only when the speaker changes.
    node.append(el('span', { className: same ? 'who sr-only' : 'who' }, line.speaker.name));
  }
  node.append(el('p', { lang: settings.script === 'roman' ? 'hi-Latn' : 'hi' }, ...captionWords(line.words)));
  if (onFix) {
    const button = el('button', { type: 'button', className: 'fix', ariaLabel: t('fixLine', { text: lineText(line, settings.script) }) }, icon(PENCIL));
    button.addEventListener('click', () => onFix(line.id));
    node.append(button);
  }
  return node;
}

// ---------- Live captions ----------

// The current or last run: { kind, session, active, ... }
let run = null;
let following = true;

function makeGlossary() {
  const packs = (settings.packs ?? []).map((name) => PACKS[name]);
  return new Glossary(Object.assign({}, ...packs, store.glossary));
}

function newRun(kind, title) {
  run = {
    kind, title, active: true, preparing: true,
    id: `${Date.now()}`,
    createdAt: Date.now(),
    session: new CaptionSession({ glossary: makeGlossary(), speakerName: (n) => t('speaker', { n }) }),
    guesser: settings.people > 1 && kind !== 'demo' ? new SpeakerGuesser({ maxSpeakers: settings.people }) : null,
    prints: new Map(),
    stop: null,
  };
  following = true;
  renderLines();
  renderDock();
  return run;
}

function setStatus(key, values, tone = '') {
  const text = key ? t(key, values) : '';
  if ($('status').textContent !== text) $('status').textContent = text;
  $('status').dataset.tone = tone;
}

function renderDock() {
  const active = Boolean(run?.active);
  document.body.classList.toggle('live', active);
  $('toggle').textContent = t(active ? 'stop' : run && run.kind !== 'demo' ? 'startAgain' : 'start');
  $('toggle').classList.toggle('stop', active);
  $('more').hidden = active;
  $('now').hidden = !run;
  $('level').hidden = !(active && run.kind === 'mic' && !run.preparing);
  $('progress').hidden = !(active && run.kind === 'file' && !run.preparing);
  $('intro').hidden = Boolean(run);
  $('scroller').hidden = !run;
  $('run-title').hidden = !run;
}

function renderLines() {
  const lines = run?.session.transcript ?? [];
  $('lines').replaceChildren(...lines.map((line, i) => lineNode(line, lines[i - 1], openFix)));
  renderPartial();
}

function renderPartial() {
  const partial = run?.active ? run.session.view().partial : null;
  $('partial').replaceChildren(...(partial ? captionWords(partial.words) : []));
}

function scrollToLatest() {
  const box = $('scroller');
  box.scrollTop = box.scrollHeight;
}

// Takes one recogniser result for a run and puts it on screen.
function onResult(mine, result, audio) {
  if (mine !== run) return;
  if (result.final && result.words?.length && audio && mine.guesser) {
    const print = voicePrint(audio.slice(result.start, result.end), audio.sampleRate);
    result.speaker = mine.guesser.guessPrint(print);
    if (!result.speaker) result.speaker = 'voice-1';
    result.print = print;
  }
  const before = mine.session.transcript;
  const line = mine.session.push(result);
  if (result.final && line.words.length) {
    if (result.print) mine.prints.set(line.id, result.print);
    $('lines').append(lineNode(line, before.at(-1), openFix));
    persist(mine);
  }
  renderPartial();
  if (following) scrollToLatest();
}

function duration(mine) {
  return mine.session.transcript.at(-1)?.end ?? 0;
}

// Saved after every line, so a dead battery does not lose the conversation.
function persist(mine) {
  if (mine.kind === 'demo' || !settings.keepTranscripts || mine.session.transcript.length === 0) return false;
  try {
    store.saveTranscript({
      id: mine.id, kind: mine.kind, title: mine.title ?? '', createdAt: mine.createdAt, duration: duration(mine),
      lines: mine.session.transcript.map(({ id, words, start, end, speaker }) => ({ id, words, start, end, speaker })),
    });
    return true;
  } catch {
    toast(t('errStorage'));
    return false;
  }
}

function endRun(mine, key, values, tone) {
  if (mine !== run) return;
  mine.active = false;
  mine.wakeLock?.release().catch(() => {});
  const kept = persist(mine);
  if (key) setStatus(key, values, tone);
  else if (mine.session.transcript.length === 0) setStatus('nothingHeard');
  else setStatus(kept ? 'saved' : 'stopped');
  renderDock();
  renderPartial();
}

const MIC_ERRORS = { NotAllowedError: 'errMicDenied', NotFoundError: 'errMicNone' };

async function keepScreenOn(mine) {
  try {
    const lock = await navigator.wakeLock?.request('screen');
    if (mine.active) mine.wakeLock = lock;
    else await lock?.release();
  } catch { /* Not allowed, for example on low battery. Captions still work. */ }
}

async function getModel(mine) {
  setStatus('gettingReady');
  try {
    return await loadModel();
  } catch (err) {
    endRun(mine, err.message === 'engine-missing' ? 'errMissing' : 'errEngine', {}, 'error');
    return null;
  }
}

async function startMicrophone() {
  const mine = newRun('mic');
  mine.stop = () => endRun(mine);
  const model = await getModel(mine);
  if (!model || !mine.active) return;

  let stream = null;
  let audio = null;
  let heardAt = Date.now();
  const onBlock = (samples) => {
    if (!mine.active || !stream) return;
    audio.push(samples);
    stream.push(samples);
    const loud = loudness(samples);
    if (loud > 0.004) heardAt = Date.now();
    showLevel(loud);
    if (stream.pending > 20) setStatus('behind', {}, 'warn');
    else if (Date.now() - heardAt > 6000) setStatus('tooQuiet', {}, 'warn');
    else setStatus('listening');
  };

  let mic;
  try {
    mic = await openMicrophone(onBlock, () => finish('errMicLost'));
  } catch (err) {
    endRun(mine, MIC_ERRORS[err.name] ?? 'errMicBusy', {}, 'error');
    return;
  }
  if (!mine.active) { await mic.stop(); return; }

  audio = new AudioHistory(mic.sampleRate);
  audio.sampleRate = mic.sampleRate;
  stream = new VoskStream(model, mic.sampleRate, (result) => onResult(mine, result, audio));

  let finishing = false;
  async function finish(error) {
    if (finishing) return;
    finishing = true;
    const last = stream;
    stream = null;
    $('toggle').disabled = true;
    await mic.stop();
    await last.finish(); // the words still being recognised
    $('toggle').disabled = false;
    endRun(mine, error, {}, error ? 'error' : '');
  }
  mine.stop = () => finish();
  mine.preparing = false;
  setStatus('listening');
  renderDock();
  keepScreenOn(mine);
}

async function startFile(file) {
  const mine = newRun('file', file.name);
  mine.stop = () => endRun(mine);
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    endRun(mine, 'errFileLarge', { mb: MAX_FILE_MB }, 'error');
    return;
  }
  const model = await getModel(mine);
  if (!model || !mine.active) return;

  let sound;
  try {
    sound = await readAudioFile(file);
  } catch {
    endRun(mine, 'errFile', {}, 'error');
    return;
  }
  if (!mine.active) return;

  const { samples, sampleRate } = sound;
  const audio = { sampleRate, slice: (a, b) => samples.subarray(Math.round(a * sampleRate), Math.round(b * sampleRate)) };
  const stream = new VoskStream(model, sampleRate, (result) => onResult(mine, result, audio));
  let stopped = false;
  mine.stop = () => { stopped = true; };
  mine.preparing = false;
  setStatus('readingFile', { name: file.name });
  $('progress').value = 0;
  renderDock();
  keepScreenOn(mine);

  const block = sampleRate / 4;
  for (let at = 0; at < samples.length && !stopped; at += block) {
    stream.push(samples.slice(at, at + block));
    await stream.drain(3);
    $('progress').value = at / samples.length;
  }
  await stream.finish();
  if (stopped || mine.session.transcript.length === 0) endRun(mine);
  else endRun(mine, 'fileDone', { name: file.name });
}

function startDemo() {
  const mine = newRun('demo');
  mine.session.glossary = new Glossary({ ...PACKS.science, ...DEMO_GLOSSARY });
  mine.preparing = false;
  setStatus('demoTag');
  renderDock();
  const timers = [];
  const results = demoResults();
  for (const { at, result } of results) timers.push(setTimeout(() => onResult(mine, result), at * 1000));
  const end = () => { timers.forEach(clearTimeout); endRun(mine, 'demoTag'); };
  timers.push(setTimeout(end, results.at(-1).at * 1000 + 200));
  mine.stop = end;
}

const BARS = 24;
$('level').append(...Array.from({ length: BARS }, () => el('i')));
function showLevel(value) {
  // Decibels, so that quiet speech still moves the bar.
  const share = Math.min(1, Math.max(0, (20 * Math.log10(value + 1e-6) + 55) / 45));
  const lit = Math.round(share * BARS);
  [...$('level').children].forEach((bar, i) => bar.classList.toggle('on', i < lit));
}

$('toggle').addEventListener('click', () => (run?.active ? run.stop() : startMicrophone()));
$('demo').addEventListener('click', startDemo);
$('open-file').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', () => {
  const [file] = $('file').files;
  $('file').value = '';
  if (file) startFile(file);
});
$('smaller').addEventListener('click', () => stepText(-1));
$('larger').addEventListener('click', () => stepText(1));
$('latest').addEventListener('click', () => { following = true; $('latest').hidden = true; scrollToLatest(); $('scroller').focus(); });
let lastTop = 0;
$('scroller').addEventListener('scroll', () => {
  const box = $('scroller');
  const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  // Only a scroll upwards by the reader stops the captions from following.
  if (atEnd) following = true;
  else if (box.scrollTop < lastTop) following = false;
  lastTop = box.scrollTop;
  $('latest').hidden = following;
});
// The caption area changes height when the controls change or the phone turns.
new ResizeObserver(() => { if (following) scrollToLatest(); }).observe($('scroller'));

// ---------- Fixing a line ----------

let fixing = null; // { run, line, word }

function choice(name, value, label, checked) {
  return el('label', { className: 'choice' }, el('input', { type: 'radio', name, value, checked }), el('span', {}, label));
}

function openFix(lineId) {
  const line = run.session.transcript.find((l) => l.id === lineId);
  fixing = { run, line, word: null };
  const { speakers } = run.session;
  const choices = speakers.map((s) => choice('fix-person', s.id, s.name, s.id === line.speaker?.id));
  if (speakers.length < 8) choices.push(choice('fix-person', '', t('someoneNew'), false));
  $('fix-people').querySelector('.choices').replaceChildren(...choices);
  $('fix-people').hidden = !line.speaker;
  $('fix-name-row').hidden = !line.speaker;
  $('fix-name').value = line.speaker?.name ?? '';
  $('fix-words').replaceChildren(...line.words.map((w, i) => {
    const chip = el('button', { type: 'button', ariaPressed: 'false', className: (w.conf ?? 1) < UNSURE_BELOW ? 'unsure' : '' }, writeWord(w.word, settings.script));
    chip.addEventListener('click', () => pickWord(i));
    return chip;
  }));
  $('fix-word-row').hidden = true;
  $('fix').returnValue = '';
  $('fix').showModal();
}

function pickWord(index) {
  fixing.word = index;
  [...$('fix-words').children].forEach((chip, i) => { chip.ariaPressed = String(i === index); });
  $('fix-word-row').hidden = false;
  $('fix-word').value = writeWord(fixing.line.words[index].word, settings.script);
  $('fix-word').focus();
  $('fix-word').select();
}

$('fix-people').addEventListener('change', (event) => {
  const speaker = fixing.run.session.speakers.find((s) => s.id === event.target.value);
  $('fix-name').value = speaker?.name ?? '';
  if (!speaker) $('fix-name').focus();
});

// Enter in a text box should save, not press the first button (Cancel).
$('fix-form').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target.matches('input:not([type=radio])')) {
    event.preventDefault();
    $('fix').close('save');
  }
});

$('fix').addEventListener('close', () => {
  if ($('fix').returnValue !== 'save' || !fixing) return;
  const { run: mine, line, word } = fixing;
  fixing = null;
  if (line.speaker) {
    const picked = $('fix-people').querySelector('input:checked')?.value;
    const id = picked || `person-${mine.session.speakers.length + 1}`;
    if (id !== line.speaker.id) {
      mine.session.assignSpeaker(line.id, id);
      mine.guesser?.correct(mine.prints.get(line.id), id);
    }
    mine.session.renameSpeaker(id, $('fix-name').value);
  }
  const written = $('fix-word').value.trim();
  if (word !== null && written && written !== writeWord(line.words[word].word, settings.script)) {
    const heard = line.words[word].heard ?? line.words[word].word;
    mine.session.fixWord(line.id, word, written);
    if ($('fix-remember').checked) {
      try { store.addWord(heard, written); } catch { toast(t('errStorage')); }
      if (mine.kind !== 'demo') mine.session.glossary = makeGlossary();
    }
  }
  persist(mine);
  renderLines();
  toast(t('lineFixed'));
  // The pencil that opened the dialog was redrawn; put focus on its new copy.
  const at = mine.session.transcript.indexOf(line);
  $('lines').children[at]?.querySelector('.fix')?.focus();
});

// ---------- Saved captions ----------

let opened = null;

function describe(saved) {
  const date = new Intl.DateTimeFormat(settings.language === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(saved.createdAt);
  const length = saved.duration < 60 ? t('underMinute') : t('minutes', { n: Math.round(saved.duration / 60) });
  return {
    title: saved.title || date,
    meta: [saved.sample ? t('sample') : t(saved.kind === 'file' ? 'fromFile' : 'fromMic'), ...(saved.title ? [date] : []), length].join(', '),
  };
}

function renderSaved() {
  const all = store.transcripts;
  $('saved-empty').hidden = all.length > 0;
  $('saved-list').replaceChildren(...all.map((saved) => {
    const { title, meta } = describe(saved);
    const first = saved.lines.slice(0, 2).map((l) => lineText(l, settings.script)).join(' ');
    const button = el('button', { type: 'button' },
      el('strong', {}, title), el('span', { className: 'meta' }, meta), el('span', { className: 'excerpt', lang: 'hi' }, first));
    button.addEventListener('click', () => openTranscript(saved));
    return el('li', {}, button);
  }));
}

function openTranscript(saved) {
  opened = saved;
  const { title, meta } = describe(saved);
  $('transcript-title').textContent = title;
  $('transcript-meta').textContent = meta;
  $('transcript-lines').replaceChildren(...saved.lines.map((line, i) => lineNode(line, saved.lines[i - 1])));
  $('share').hidden = !navigator.share;
  go('transcript');
}

function download(text, extension, type) {
  const name = describe(opened).title.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'captions';
  const url = URL.createObjectURL(new Blob([text], { type }));
  el('a', { href: url, download: `${name}.${extension}` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const openedText = () => toPlainText(opened.lines, settings.script);
$('back').addEventListener('click', () => go('saved'));
$('copy').addEventListener('click', () => navigator.clipboard.writeText(openedText()).then(() => toast(t('copied')), () => toast(t('copyFailed'))));
$('share').addEventListener('click', () => navigator.share({ title: describe(opened).title, text: openedText() }).catch(() => {}));
$('save-text').addEventListener('click', () => download(openedText(), 'txt', 'text/plain'));
$('save-srt').addEventListener('click', () => download(toSrt(opened.lines, settings.script), 'srt', 'application/x-subrip'));
$('delete').addEventListener('click', async () => {
  if (!(await confirmDelete('deleteTitle', 'deleteBody'))) return;
  store.deleteTranscript(opened.id);
  go('saved');
  toast(t('deleted'));
});

// ---------- Words ----------

function renderWords() {
  const entries = Object.entries(store.glossary);
  $('words-empty').hidden = entries.length > 0;
  $('word-list').replaceChildren(...entries.map(([heard, written]) => {
    const remove = el('button', { type: 'button', className: 'round small', ariaLabel: t('removeWord', { word: written }) }, icon(CROSS));
    remove.addEventListener('click', () => {
      store.deleteWord(heard);
      renderWords();
      document.querySelector('[data-view="words"] h1').focus();
      toast(t('deleted'));
    });
    return el('li', {}, el('span', { lang: 'hi' }, heard), icon('M5 12h13M13 7l5 5-5 5'), el('strong', {}, written), remove);
  }));
  $('packs').replaceChildren(...Object.keys(PACKS).map((name) => {
    const box = el('input', { type: 'checkbox', role: 'switch', checked: (settings.packs ?? []).includes(name) });
    box.addEventListener('change', () => {
      const others = (settings.packs ?? []).filter((p) => p !== name);
      change({ packs: box.checked ? [...others, name] : others });
      if (run && run.kind !== 'demo') run.session.glossary = makeGlossary();
    });
    const label = t(`pack${name[0].toUpperCase()}${name.slice(1)}`);
    return el('label', { className: 'switch' }, box, el('span', {}, label, el('small', {}, Object.values(PACKS[name]).slice(0, 4).join(', '))));
  }));
}

$('add-word').addEventListener('submit', (event) => {
  event.preventDefault();
  const heard = $('heard').value.trim();
  const written = $('written').value.trim();
  const missing = [[$('heard'), heard], [$('written'), written]];
  for (const [input, value] of missing) input.setAttribute('aria-invalid', String(!value));
  $('word-error').textContent = heard && written ? '' : t('needBoth');
  if (!heard || !written) {
    missing.find(([, value]) => !value)[0].focus();
    return;
  }
  try {
    store.addWord(heard, written);
  } catch {
    $('word-error').textContent = t('errStorage');
    return;
  }
  event.target.reset();
  renderWords();
  if (run && run.kind !== 'demo') run.session.glossary = makeGlossary();
  toast(t('wordAdded'));
  $('heard').focus();
});

// ---------- Settings ----------

const OPTIONS = {
  theme: () => [['dark', t('themeDark')], ['bright', t('themeBright')]],
  script: () => SCRIPT_MODES.map((m) => [m, t(`script${m[0].toUpperCase()}${m.slice(1)}`)]),
  people: () => [[1, t('peopleOne')], [2, '2'], [3, '3'], [4, '4']],
  language: () => Object.entries(LANGUAGES),
};

function renderSettings() {
  for (const field of document.querySelectorAll('[data-setting]')) {
    const name = field.dataset.setting;
    field.querySelector('.choices').replaceChildren(...OPTIONS[name]().map(([value, label]) => choice(name, value, label, settings[name] === value)));
  }
  $('keep').checked = settings.keepTranscripts;
}

$('text-size').max = TEXT_SIZES.length - 1;
$('text-size').addEventListener('input', (event) => change({ textSize: TEXT_SIZES[event.target.value] }));
$('keep').addEventListener('change', (event) => change({ keepTranscripts: event.target.checked }));
$('settings').addEventListener('submit', (event) => event.preventDefault());
$('settings').addEventListener('change', ({ target }) => {
  if (target.type !== 'radio') return;
  change({ [target.name]: target.name === 'people' ? Number(target.value) : target.value });
  if (target.name === 'language') {
    renderSettings();
    document.querySelector(`input[name=language][value=${target.value}]`).focus();
    document.title = `${t('navSettings')} · ${t('appName')}`;
    // The status sentence was written in the old language.
    if (run && !run.active) setStatus('stopped');
  }
});
$('delete-all').addEventListener('click', async () => {
  if (!(await confirmDelete('deleteAllTitle', 'deleteAllBody'))) return;
  store.deleteEverything();
  run = null;
  renderDock();
  toast(t('allDeleted'));
});

// ---------- Start ----------

for (const button of document.querySelectorAll('[data-go]')) button.addEventListener('click', () => go(button.dataset.go));

// The screen lock is released whenever the page is hidden; take it again.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && run?.active && run.kind !== 'demo') keepScreenOn(run);
});

try {
  store.seed(seedData());
} catch { /* No space for samples: the app works without them. */ }
applySettings();
go('captions', { focus: false });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
