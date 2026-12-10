import {DeviceEventEmitter, NativeModules} from 'react-native';

export type DownloadProgress = {
  id: string;
  path: string;
  bytes: number;
  total: number;
};

export type RecordingResult = {
  path: string;
  durationMs: number;
  hadSpeech: boolean;
};

type AmonNativeType = {
  modelPath(fileName: string): Promise<{path: string; bytes: number}>;
  downloadModel(id: string, url: string, fileName: string): Promise<string>;
  cancelDownload(id: string): void;
  deleteModel(fileName: string): Promise<boolean>;
  setPref(key: string, value: string): Promise<boolean>;
  getPref(key: string): Promise<string | null>;
  deviceInfo(): Promise<{
    model: string;
    manufacturer: string;
    sdk: number;
    totalMemoryBytes: number;
    availableMemoryBytes: number;
  }>;
};

type AmonVoiceType = {
  startRecording(): Promise<RecordingResult>;
  stopRecording(): void;
  cancelRecording(): void;
  deleteRecording(path: string): Promise<boolean>;
  speak(id: string, text: string, rate: number): Promise<boolean>;
  stopSpeaking(): void;
  isSpeaking(): Promise<boolean>;
  openAppSettings(): void;
};

const native = NativeModules.AmonNative as AmonNativeType | undefined;
const voice = NativeModules.AmonVoice as AmonVoiceType | undefined;

function required(): AmonNativeType {
  if (!native) {
    throw new Error('Amon yerel modülü yüklenemedi. Derlemeyi kontrol edin.');
  }
  return native;
}

function requiredVoice(): AmonVoiceType {
  if (!voice) {
    throw new Error('Amon ses modülü yüklenemedi. Derlemeyi kontrol edin.');
  }
  return voice;
}

export const AmonNative = {
  modelPath: (fileName: string) => required().modelPath(fileName),
  downloadModel: (id: string, url: string, fileName: string) =>
    required().downloadModel(id, url, fileName),
  cancelDownload: (id: string) => required().cancelDownload(id),
  deleteModel: (fileName: string) => required().deleteModel(fileName),
  deviceInfo: () => required().deviceInfo(),
  async getPref(key: string): Promise<string | null> {
    try {
      return await required().getPref(key);
    } catch {
      return null;
    }
  },
  async setPref(key: string, value: string): Promise<void> {
    try {
      await required().setPref(key, value);
    } catch {
      // Ayar yazılamazsa uygulama çalışmaya devam eder.
    }
  },
};

export const AmonVoice = {
  startRecording: (): Promise<RecordingResult> => requiredVoice().startRecording(),
  stopRecording: () => requiredVoice().stopRecording(),
  cancelRecording: () => requiredVoice().cancelRecording(),
  deleteRecording: (path: string) => requiredVoice().deleteRecording(path),
  speak: (id: string, text: string, rate: number) =>
    requiredVoice().speak(id, text, rate),
  stopSpeaking: () => requiredVoice().stopSpeaking(),
  isSpeaking: () => requiredVoice().isSpeaking(),
  openAppSettings: () => requiredVoice().openAppSettings(),
};

export function onDownloadProgress(
  callback: (progress: DownloadProgress) => void,
): {remove: () => void} {
  return DeviceEventEmitter.addListener('AmonDownloadProgress', callback);
}

export function onAmplitude(
  callback: (event: {level: number; recording: boolean}) => void,
): {remove: () => void} {
  return DeviceEventEmitter.addListener('AmonAmplitude', callback);
}

export function onSpeechEvent(
  callback: (event: {
    id: string;
    type: 'start' | 'done' | 'error';
    error?: string;
  }) => void,
): {remove: () => void} {
  return DeviceEventEmitter.addListener('AmonSpeech', callback);
}

export async function readJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await AmonNative.getPref(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  await AmonNative.setPref(key, JSON.stringify(value));
}
