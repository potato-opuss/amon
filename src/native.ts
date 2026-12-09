import {DeviceEventEmitter, NativeModules} from 'react-native';

export type DownloadProgress = {
  id: string;
  path: string;
  bytes: number;
  total: number;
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

const native = NativeModules.AmonNative as AmonNativeType | undefined;

function required(): AmonNativeType {
  if (!native) {
    throw new Error('Amon yerel modülü yüklenemedi. Derlemeyi kontrol edin.');
  }
  return native;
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

export function onDownloadProgress(
  callback: (progress: DownloadProgress) => void,
): {remove: () => void} {
  return DeviceEventEmitter.addListener('AmonDownloadProgress', callback);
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
