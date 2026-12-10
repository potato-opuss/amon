import {useCallback, useEffect, useRef, useState} from 'react';
import {AppSettings} from './settings';
import {generate, stopGeneration, unloadModel} from './llm';
import {AmonVoice, onAmplitude} from './native';
import {
  abortTranscription,
  ensureMicPermission,
  speak,
  stopSpeaking,
  toSpeakable,
  transcribeTurkish,
} from './speech';
import {newId, UIMessage} from './types';

export type VoicePhase =
  | 'idle'
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'speaking';

type Args = {
  modelPath: string | null;
  whisperPath: string | null;
  messages: UIMessage[];
  onChangeMessages: (messages: UIMessage[]) => void;
  settings: AppSettings;
};

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/permission|izin/i.test(message)) {
    return 'Mikrofon izni olmadan dinleyemiyorum.';
  }
  if (/memory|bellek|alloc/i.test(message)) {
    return 'Bellek yetmedi. 0.8B modeli deneyebilirsin.';
  }
  if (/audio|kayıt|record/i.test(message)) {
    return 'Kayıt başlatılamadı. Mikrofonu kontrol et.';
  }
  return message || 'Bir şeyler ters gitti.';
}

export function useVoice({
  modelPath,
  whisperPath,
  messages,
  onChangeMessages,
  settings,
}: Args) {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [micDenied, setMicDenied] = useState(false);

  const phaseRef = useRef<VoicePhase>('idle');
  const startingRef = useRef(false);
  const runRef = useRef(0);
  const messagesRef = useRef(messages);
  const settingsRef = useRef(settings);
  const modelPathRef = useRef(modelPath);
  const whisperPathRef = useRef(whisperPath);
  const partialRef = useRef('');
  const pendingRef = useRef<{
    id: string;
    history: UIMessage[];
  } | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    modelPathRef.current = modelPath;
  }, [modelPath]);

  useEffect(() => {
    whisperPathRef.current = whisperPath;
  }, [whisperPath]);

  useEffect(() => {
    const sub = onAmplitude(event => setLevel(event.level));
    return () => sub.remove();
  }, []);

  const changePhase = useCallback((next: VoicePhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const start = useCallback(async () => {
    if (startingRef.current || phaseRef.current !== 'idle') return;
    startingRef.current = true;
    const runId = ++runRef.current;
    const active = () => runRef.current === runId;
    const release = () => {
      startingRef.current = false;
    };

    setError(null);
    setMicDenied(false);
    setTranscript('');
    setReply('');
    partialRef.current = '';
    pendingRef.current = null;

    const whisper = whisperPathRef.current;
    const brain = modelPathRef.current;
    if (!whisper) {
      setError('Ses modeli henüz indirilmedi. Ayarlardan indirebilirsin.');
      release();
      return;
    }
    if (!brain) {
      setError('Zihin modeli hazır değil.');
      release();
      return;
    }

    const granted = await ensureMicPermission();
    if (!active()) {
      release();
      return;
    }
    if (!granted) {
      setMicDenied(true);
      setError('Mikrofon izni olmadan dinleyemiyorum.');
      release();
      return;
    }

    try {
      // Whisper ile beyni aynı anda bellekte tutma.
      await unloadModel();
      if (!active()) return;

      changePhase('listening');
      release();
      const recording = await AmonVoice.startRecording();
      if (!active()) {
        AmonVoiceCleanup(recording.path);
        return;
      }

      if (!recording.hadSpeech || recording.durationMs < 450) {
        AmonVoiceCleanup(recording.path);
        setError('Sesini duyamadım. Biraz daha yakından söyler misin?');
        return;
      }

      changePhase('transcribing');
      let heard = '';
      try {
        heard = await transcribeTurkish(whisper, recording.path);
      } finally {
        AmonVoiceCleanup(recording.path);
      }
      if (!active()) return;
      if (!heard) {
        setError('Seni net duyamadım. Tekrar söyler misin?');
        return;
      }

      setTranscript(heard);

      const userMessage: UIMessage = {id: newId(), role: 'user', content: heard};
      const assistantId = newId();
      const history = [...messagesRef.current, userMessage];
      pendingRef.current = {id: assistantId, history};
      onChangeMessages([
        ...history,
        {id: assistantId, role: 'assistant', content: ''},
      ]);

      changePhase('thinking');
      const result = await generate({
        path: brain,
        history,
        settings: settingsRef.current,
        onToken: token => {
          if (!active()) return;
          partialRef.current = token;
          setReply(token);
          onChangeMessages([
            ...history,
            {id: assistantId, role: 'assistant', content: token},
          ]);
        },
      });
      if (!active()) return;

      const final =
        result.text ||
        partialRef.current ||
        (result.cancelled ? 'Durdum.' : 'Sessiz kaldım. Biraz farklı sorar mısın?');
      onChangeMessages([
        ...history,
        {id: assistantId, role: 'assistant', content: final},
      ]);
      pendingRef.current = null;
      setReply(final);

      if (settingsRef.current.voiceReply && final && !result.cancelled) {
        changePhase('speaking');
        try {
          await speak(toSpeakable(final), settingsRef.current.speechRate);
        } catch {
          if (active()) {
            setError(
              'Cevap hazır, ama seslendirme başlatılamadı. Sohbet sekmesinde yazılı cevabı okuyabilirsin.',
            );
          }
        }
      }
    } catch (caught) {
      if (!active()) return;
      const message = friendlyError(caught);
      setError(message);
      const pending = pendingRef.current;
      if (pending) {
        onChangeMessages([
          ...pending.history,
          {id: pending.id, role: 'assistant', content: message},
        ]);
      }
    } finally {
      release();
      if (active()) {
        pendingRef.current = null;
        setLevel(0);
        changePhase('idle');
      }
    }
  }, [changePhase, onChangeMessages]);

  const stop = useCallback(async () => {
    const current = phaseRef.current;
    if (current === 'idle') return;
    runRef.current += 1;
    changePhase('idle');
    setLevel(0);

    if (current === 'listening') {
      AmonVoice.cancelRecording();
    } else if (current === 'transcribing') {
      await abortTranscription();
    } else if (current === 'thinking') {
      const pending = pendingRef.current;
      if (pending) {
        const partial = partialRef.current.trim();
        onChangeMessages([
          ...pending.history,
          {
            id: pending.id,
            role: 'assistant',
            content: partial ? `${partial} …` : 'Durdum.',
          },
        ]);
        setReply(partial);
      }
      pendingRef.current = null;
      await stopGeneration();
    } else if (current === 'speaking') {
      stopSpeaking();
    }
  }, [changePhase, onChangeMessages]);

  /** Dinlemeyi erken bitirir ama kaydı silmez; çeviri akışı devam eder. */
  const finishListening = useCallback(() => {
    if (phaseRef.current === 'listening') {
      AmonVoice.stopRecording();
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);
  const clearMicDenied = useCallback(() => setMicDenied(false), []);

  return {
    phase,
    transcript,
    reply,
    error,
    level,
    micDenied,
    start,
    stop,
    finishListening,
    clearError,
    clearMicDenied,
  };
}

function AmonVoiceCleanup(path: string): void {
  try {
    AmonVoice.deleteRecording(path).catch(() => undefined);
  } catch {
    // Yerel modül yoksa kayıt dosyası önbellekte kalır.
  }
}
