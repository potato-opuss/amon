import {
  PermissionsAndroid,
  Platform,
} from 'react-native';
import {initWhisper, WhisperContext} from 'whisper.rn';
import {AmonVoice, onSpeechEvent} from './native';

let whisper: WhisperContext | null = null;
let whisperModelPath: string | null = null;
let currentStop: (() => Promise<void>) | null = null;

export function withFileUri(path: string): string {
  return path.startsWith('file://') ? path : `file://${path}`;
}

export async function releaseWhisper(): Promise<void> {
  if (!whisper) return;
  const current = whisper;
  whisper = null;
  whisperModelPath = null;
  try {
    await current.release();
  } catch {
    // Bağlam zaten bırakılmış olabilir.
  }
}

export async function abortTranscription(): Promise<void> {
  try {
    await currentStop?.();
  } catch {
    // Zaten durmuş olabilir.
  }
}

const HALLUCINATIONS = [
  /^altyaz[ıi] m\.?k\.?$/i,
  /^i̇zledi[ğg]iniz i[çc]in te[şs]ekk[üu]rler\.?$/i,
  /^abone olmay[ıi] unutmay[ıi]n\.?$/i,
  /^kanal[ıi]m[ıi]za abone olun\.?$/i,
  /^thank you\.?$/i,
  /^thanks for watching\.?$/i,
  /^\[?m[üu]zik\]?$/i,
  /^\[?music\]?$/i,
];

/** Whisper'ın sessizlikte uydurduğu kalıpları ve tekrar döngülerini temizler. */
export function cleanTranscript(raw: string): string {
  let text = raw
    .replace(/\[(m[üu]zik|music|alk[ıi][şs]|applause|g[üu]l[üu][şs]|laughter)\]/gi, ' ')
    .replace(/\((m[üu]zik|music|alk[ıi][şs]|applause)\)/gi, ' ')
    .replace(/\*{1,2}(m[üu]zik|music)\*{1,2}/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Aynı cümlenin arka arkaya tekrarını tekilleştir (Whisper döngüsü).
  const parts = text.match(/[^.!?…]+[.!?…]*/g) ?? [text];
  const deduped: {key: string; text: string}[] = [];
  for (const part of parts) {
    const value = part.trim();
    if (!value) continue;
    const key = value.toLocaleLowerCase('tr');
    if (deduped.length > 0 && deduped[deduped.length - 1].key === key) continue;
    deduped.push({key, text: value});
  }
  text = deduped.map(item => item.text).join(' ').replace(/\s+/g, ' ').trim();

  if (!text) return '';
  if (HALLUCINATIONS.some(pattern => pattern.test(text))) return '';
  if (text.length < 2) return '';
  return text.charAt(0).toLocaleUpperCase('tr') + text.slice(1);
}

async function ensureWhisper(modelPath: string): Promise<WhisperContext> {
  if (whisper && whisperModelPath === modelPath) return whisper;
  await releaseWhisper();
  whisper = await initWhisper({
    filePath: withFileUri(modelPath),
    useGpu: false,
    useFlashAttn: false,
  });
  whisperModelPath = modelPath;
  return whisper;
}

export async function transcribeTurkish(
  modelPath: string,
  audioPath: string,
  onProgress?: (progress: number) => void,
): Promise<string> {
  const context = await ensureWhisper(modelPath);
  const {promise, stop} = context.transcribe(withFileUri(audioPath), {
    language: 'tr',
    translate: false,
    maxThreads: 4,
    temperature: 0,
    temperatureInc: 0,
    onProgress,
  });
  currentStop = stop;
  try {
    const {result} = await promise;
    return cleanTranscript(result);
  } finally {
    currentStop = null;
    await releaseWhisper();
  }
}

/** Konuşma motoruna markdown işaretleri okutmamak için sadeleştirir. */
export function toSpeakable(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function ensureMicPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const granted = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    );
    if (granted) return true;
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      {
        title: 'Mikrofon izni',
        message:
          'Amon, söylediklerini cihazında yazıya çevirmek için mikrofona ihtiyaç duyar. Ses hiçbir sunucuya gönderilmez.',
        buttonPositive: 'İzin ver',
        buttonNegative: 'Vazgeç',
      },
    );
    return result === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export function openAppSettings(): void {
  try {
    AmonVoice.openAppSettings();
  } catch {
    // Ayarlar açılamazsa sessizce devam et.
  }
}

type SpeechWaiter = {
  id: string;
  resolve: () => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

let waiter: SpeechWaiter | null = null;

function finishWaiter(fn: (waiter: SpeechWaiter) => void): void {
  if (!waiter) return;
  const current = waiter;
  waiter = null;
  clearTimeout(current.timer);
  fn(current);
}

onSpeechEvent(event => {
  if (!waiter || event.id !== waiter.id) return;
  if (event.type === 'done') {
    finishWaiter(current => current.resolve());
  } else if (event.type === 'error') {
    finishWaiter(current =>
      current.reject(new Error(event.error || 'Seslendirme başarısız oldu.')),
    );
  }
});

let speechCounter = 0;

export function speak(text: string, rate: number): Promise<void> {
  const clean = text.trim();
  if (!clean) return Promise.resolve();
  const id = `say-${Date.now()}-${(speechCounter += 1)}`;
  return new Promise<void>((resolve, reject) => {
    if (waiter) {
      finishWaiter(current => current.resolve());
    }
    const timer = setTimeout(
      () => finishWaiter(current => current.resolve()),
      Math.max(20000, clean.length * 130),
    );
    waiter = {id, resolve, reject, timer};
    try {
      AmonVoice.speak(id, clean, rate).catch(error => {
        finishWaiter(current =>
          current.reject(error instanceof Error ? error : new Error(String(error))),
        );
      });
    } catch (error) {
      finishWaiter(current =>
        current.reject(error instanceof Error ? error : new Error(String(error))),
      );
    }
  });
}

export function stopSpeaking(): void {
  try {
    AmonVoice.stopSpeaking();
  } catch {
    // Ses zaten durmuş olabilir.
  }
  finishWaiter(current => current.resolve());
}
