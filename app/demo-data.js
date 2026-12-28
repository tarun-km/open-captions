// Made-up sample content. No real person's speech is used here.
// DRAFT: the Hindi has not been reviewed.

// [person, seconds of pause before the line, words]; "?" marks an unsure word.
const CLASS = [
  ['teacher', 0.6, 'आज हम फोटोसिंथेसिस का चैप्टर शुरू करेंगे'],
  ['teacher', 0.5, 'पौधे सूरज की रोशनी से अपना खाना बनाते हैं'],
  ['student', 0.9, 'सर क्या यह एग्जाम में आएगा'],
  ['teacher', 0.7, 'हाँ यह बहुत इंपोर्टेंट टॉपिक है ?डायग्राम भी आएगा'],
  ['student', 0.8, 'क्या आप नोट्स ग्रुप में शेयर कर देंगे'],
  ['teacher', 0.6, 'मैं आज शाम को पीडीएफ अपलोड कर दूँगा'],
];

function words(text) {
  return text.split(' ').map((w) => (w.startsWith('?') ? { word: w.slice(1), conf: 0.4 } : { word: w, conf: 1 }));
}

// Results in the same shape as the speech engine, each with the time (in
// seconds) at which it should appear.
export function demoResults() {
  const out = [];
  let clock = 0;
  for (const [speaker, pause, text] of CLASS) {
    clock += pause;
    const start = clock;
    const all = words(text);
    all.forEach((_, i) => {
      clock += 0.28;
      out.push({ at: clock, result: { text: '', words: all.slice(0, i + 1), final: false } });
    });
    clock += 0.35;
    out.push({ at: clock, result: { text: '', words: all, final: true, start, end: clock, speaker } });
  }
  return out;
}

export const DEMO_GLOSSARY = { पीडीएफ: 'PDF' };

const PEOPLE = {
  sir: { id: 'sir', index: 0, name: 'Verma sir' },
  you: { id: 'you', index: 1, name: 'Asha' },
  boss: { id: 'boss', index: 0, name: 'Meera' },
  dev: { id: 'dev', index: 1, name: 'Imran' },
  hr: { id: 'hr', index: 2, name: 'Person 3' },
};

function transcript(id, title, daysAgo, script) {
  let clock = 0;
  const lines = script.map(([who, text], i) => {
    const start = clock;
    clock += text.split(' ').length * 0.4 + 1;
    return { id: i + 1, words: words(text), start, end: clock - 0.6, speaker: PEOPLE[who] };
  });
  return { id, title, kind: 'mic', sample: true, createdAt: Date.now() - daysAgo * 86400000, duration: clock, lines };
}

export function seedData() {
  return {
    transcripts: [
      transcript('sample-office', 'Project meeting', 1, [
        ['boss', 'गुड मॉर्निंग चलिए मीटिंग शुरू करते हैं'],
        ['dev', 'वेबसाइट का डिजाइन रेडी है बस टेस्ट करना बाकी है'],
        ['boss', 'क्लाइंट को डेमो कब दे सकते हैं'],
        ['dev', 'शुक्रवार तक हो जाएगा अगर सर्वर ?ठीक रहा'],
        ['hr', 'मैं कस्टमर को ईमेल कर देती हूँ'],
        ['boss', 'ठीक है रिपोर्ट भी साथ में भेज देना'],
      ]),
      transcript('sample-class', 'Physics class', 3, [
        ['sir', 'न्यूटन का दूसरा नियम याद है किसी को'],
        ['you', 'फोर्स बराबर मास गुणा एक्सेलेरेशन'],
        ['sir', 'बिल्कुल सही अब बोर्ड पर यह ग्राफ देखिए'],
        ['sir', 'जब फोर्स बढ़ता है तो ?वेलोसिटी जल्दी बदलती है'],
        ['you', 'सर होमवर्क की डेडलाइन कब है'],
        ['sir', 'सोमवार को असाइनमेंट सबमिट करना है'],
      ]),
    ],
    glossary: { सकीना: 'Sakina', पीडीएफ: 'PDF' },
  };
}
