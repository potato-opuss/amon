import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ALL_MODELS, ModelSpec} from './config';
import {AmonNative, onDownloadProgress} from './native';

export type DownloadStatus = 'idle' | 'downloading' | 'paused' | 'done' | 'error';

export type DownloadState = {
  status: DownloadStatus;
  bytes: number;
  total: number;
  speed: number;
  error?: string;
};

const initial = (total: number): DownloadState => ({
  status: 'idle',
  bytes: 0,
  total,
  speed: 0,
});

function isCancel(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /duraklat|cancel|iptal/i.test(message);
}

export function useDownloads() {
  const [states, setStates] = useState<Record<string, DownloadState>>(() =>
    Object.fromEntries(ALL_MODELS.map(model => [model.id, initial(model.bytes)])),
  );
  const samples = useRef<Record<string, {bytes: number; time: number}>>({});

  const update = useCallback((id: string, patch: Partial<DownloadState>) => {
    setStates(prev => {
      const current = prev[id];
      if (!current) return prev;
      return {...prev, [id]: {...current, ...patch}};
    });
  }, []);

  const refresh = useCallback(async (model: ModelSpec) => {
    try {
      const {bytes} = await AmonNative.modelPath(model.fileName);
      setStates(prev => {
        const current = prev[model.id];
        if (!current || current.status === 'downloading') return prev;
        const complete = bytes >= model.bytes;
        return {
          ...prev,
          [model.id]: {
            ...current,
            bytes,
            total: model.bytes,
            status: complete ? 'done' : bytes > 0 ? 'paused' : 'idle',
            error: complete ? undefined : current.error,
          },
        };
      });
    } catch {
      // Yerel modül yoksa kurulum çalışmaz; ekran hatayı gösterir.
    }
  }, []);

  useEffect(() => {
    ALL_MODELS.forEach(model => {
      refresh(model);
    });
  }, [refresh]);

  useEffect(() => {
    const sub = onDownloadProgress(progress => {
      const model = ALL_MODELS.find(item => item.id === progress.id);
      if (!model) return;
      const now = Date.now();
      const last = samples.current[progress.id];
      let speed = 0;
      if (last && now > last.time) {
        speed = Math.max(0, (progress.bytes - last.bytes) / ((now - last.time) / 1000));
      }
      samples.current[progress.id] = {bytes: progress.bytes, time: now};
      const total = progress.total > 0 ? progress.total : model.bytes;
      update(model.id, {
        bytes: progress.bytes,
        total,
        speed,
        status: progress.bytes >= total && total > 0 ? 'done' : 'downloading',
        error: undefined,
      });
    });
    return () => sub.remove();
  }, [update]);

  const start = useCallback(
    async (model: ModelSpec) => {
      const current = states[model.id];
      if (current?.status === 'downloading') return;
      update(model.id, {status: 'downloading', error: undefined, speed: 0});
      samples.current[model.id] = {bytes: current?.bytes ?? 0, time: Date.now()};
      try {
        await AmonNative.downloadModel(model.id, model.url, model.fileName);
        await refresh(model);
        update(model.id, {status: 'done', speed: 0, bytes: model.bytes, total: model.bytes});
      } catch (error) {
        if (isCancel(error)) {
          update(model.id, {status: 'paused', speed: 0});
          await refresh(model);
        } else {
          const message =
            error instanceof Error ? error.message : 'İndirme başarısız oldu.';
          update(model.id, {status: 'error', speed: 0, error: message});
        }
      }
    },
    [refresh, states, update],
  );

  const pause = useCallback(
    (model: ModelSpec) => {
      AmonNative.cancelDownload(model.id);
      update(model.id, {status: 'paused', speed: 0});
    },
    [update],
  );

  const remove = useCallback(
    async (model: ModelSpec) => {
      AmonNative.cancelDownload(model.id);
      await AmonNative.deleteModel(model.fileName);
      update(model.id, {...initial(model.bytes)});
    },
    [update],
  );

  const done = useMemo(
    () => Object.fromEntries(ALL_MODELS.map(model => [model.id, states[model.id]?.status === 'done'])),
    [states],
  );

  return {states, done, start, pause, remove, refresh};
}
