// Microphone and audio-file input. Samples are 16 kHz mono where the browser
// allows it, which is what the speech model was trained on.

const RATE = 16000;
export const MAX_FILE_MB = 100;

export function loudness(samples) {
  let sum = 0;
  for (const v of samples) sum += v * v;
  return Math.sqrt(sum / samples.length);
}

// Calls onBlock(samples) until stop() is called. onLost runs if the
// microphone goes away by itself (unplugged, or taken by a phone call).
export async function openMicrophone(onBlock, onLost) {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('no microphone access', 'NotFoundError');
  const media = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true },
  });
  const context = new AudioContext({ sampleRate: RATE });
  const stop = async () => {
    for (const track of media.getTracks()) track.stop();
    if (context.state !== 'closed') await context.close();
  };
  try {
    await context.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
    const node = new AudioWorkletNode(context, 'mic-blocks', { numberOfOutputs: 0 });
    node.port.onmessage = ({ data }) => onBlock(data);
    context.createMediaStreamSource(media).connect(node);
    media.getAudioTracks()[0].addEventListener('ended', onLost);
    await context.resume();
  } catch (err) {
    await stop();
    throw err;
  }
  return { sampleRate: context.sampleRate, stop };
}

export async function readAudioFile(file) {
  const context = new OfflineAudioContext(1, 1, RATE);
  const audio = await context.decodeAudioData(await file.arrayBuffer());
  const mono = audio.getChannelData(0).slice();
  for (let c = 1; c < audio.numberOfChannels; c++) {
    const channel = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i];
  }
  if (audio.numberOfChannels > 1) for (let i = 0; i < mono.length; i++) mono[i] /= audio.numberOfChannels;
  return { samples: mono, sampleRate: audio.sampleRate };
}
