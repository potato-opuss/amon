import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  Keyboard,
  PermissionsAndroid,
  Platform,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {BRAINS, BrainKey, ModelSpec, WHISPER} from './src/config';
import {unloadModel} from './src/llm';
import {AmonNative, readJson, writeJson} from './src/native';
import {
  DEFAULT_SETTINGS,
  AppSettings,
  loadSettings,
  normalizeSettings,
  saveSettings,
} from './src/settings';
import {ensureMicPermission, openAppSettings} from './src/speech';
import {useDownloads} from './src/useDownloads';
import {useVoice} from './src/useVoice';
import {HomeScreen} from './src/screens/HomeScreen';
import {ChatScreen} from './src/screens/ChatScreen';
import {SettingsScreen} from './src/screens/SettingsScreen';
import {SetupScreen} from './src/screens/SetupScreen';
import {TabBar, TabKey} from './src/components/TabBar';
import {UIMessage} from './src/types';
import {colors} from './src/theme';

export default function App() {
  const downloads = useDownloads();
  const {states, done, start, pause, remove} = downloads;

  const [booting, setBooting] = useState(true);
  const [brain, setBrain] = useState<BrainKey>('qwen08b');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [tab, setTab] = useState<TabKey>('amon');
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [modelPath, setModelPath] = useState<string | null>(null);
  const [whisperPath, setWhisperPath] = useState<string | null>(null);
  const [deviceLabel, setDeviceLabel] = useState('Cihaz bilgisi alınıyor');
  const [micGranted, setMicGranted] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const pausedIds = useRef(new Set<string>());
  const whisperAuto = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settingsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCtx = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [savedBrain, savedMessages, savedSettings, device] = await Promise.all([
        readJson<BrainKey | null>('brain', null),
        readJson<UIMessage[]>('messages', []),
        loadSettings(),
        AmonNative.deviceInfo().catch(() => null),
      ]);
      if (!alive) return;
      if (device) {
        setDeviceLabel(
          `${device.manufacturer} ${device.model} · ${Math.round(
            device.totalMemoryBytes / (1024 * 1024 * 1024),
          )} GB RAM`,
        );
      }
      const lowRam = !!device && device.totalMemoryBytes < 5 * 1024 * 1024 * 1024;
      setBrain(
        savedBrain === 'qwen2b' || savedBrain === 'qwen08b'
          ? savedBrain
          : lowRam
          ? 'qwen08b'
          : 'qwen2b',
      );
      setMessages(Array.isArray(savedMessages) ? savedMessages : []);
      setSettings(savedSettings);
      lastCtx.current = savedSettings.nCtx;
      setBooting(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active' || Platform.OS !== 'android') return;
      PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)
        .then(setMicGranted)
        .catch(() => undefined);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)
      .then(setMicGranted)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const selectedBrain = BRAINS[brain];
  const brainReady = done[selectedBrain.id];

  useEffect(() => {
    if (!brainReady) {
      setModelPath(null);
      return;
    }
    let alive = true;
    AmonNative.modelPath(selectedBrain.fileName)
      .then((result: {path: string}) => {
        if (alive) setModelPath(result.path);
      })
      .catch(() => {
        if (alive) setModelPath(null);
      });
    return () => {
      alive = false;
    };
  }, [brainReady, selectedBrain.fileName]);

  useEffect(() => {
    if (!done[WHISPER.id]) {
      setWhisperPath(null);
      return;
    }
    let alive = true;
    AmonNative.modelPath(WHISPER.fileName)
      .then(result => {
        if (alive) setWhisperPath(result.path);
      })
      .catch(() => {
        if (alive) setWhisperPath(null);
      });
    return () => {
      alive = false;
    };
  }, [done]);

  useEffect(() => {
    if (
      !brainReady ||
      whisperAuto.current ||
      done[WHISPER.id] ||
      pausedIds.current.has(WHISPER.id)
    ) {
      return;
    }
    whisperAuto.current = true;
    start(WHISPER);
  }, [brainReady, done, start]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab !== 'amon') {
        setTab('amon');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [tab]);

  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (settingsTimer.current) clearTimeout(settingsTimer.current);
    },
    [],
  );

  const selectBrain = useCallback(
    async (key: BrainKey) => {
      setBrain(key);
      writeJson('brain', key);
      await unloadModel().catch(() => undefined);
      const spec = BRAINS[key];
      if (states[spec.id]?.status !== 'done') {
        const previous = BRAINS[brain];
        if (
          previous.id !== spec.id &&
          states[previous.id]?.status === 'downloading'
        ) {
          pause(previous);
        }
        pausedIds.current.delete(spec.id);
        start(spec);
      }
    },
    [brain, pause, start, states],
  );

  const startModel = useCallback(
    (model: ModelSpec) => {
      pausedIds.current.delete(model.id);
      start(model);
    },
    [start],
  );

  const pauseModel = useCallback(
    (model: ModelSpec) => {
      pausedIds.current.add(model.id);
      pause(model);
    },
    [pause],
  );

  const removeModel = useCallback(
    (model: ModelSpec) => {
      pausedIds.current.add(model.id);
      remove(model);
    },
    [remove],
  );

  const changeMessages = useCallback((next: UIMessage[]) => {
    setMessages(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      writeJson('messages', next.slice(-80));
    }, 700);
  }, []);

  const clearChat = useCallback(() => {
    setMessages([]);
    writeJson('messages', []);
  }, []);

  const changeSettings = useCallback(
    (next: AppSettings) => {
      const normalized = normalizeSettings(next);
      setSettings(normalized);
      if (settingsTimer.current) clearTimeout(settingsTimer.current);
      settingsTimer.current = setTimeout(() => {
        saveSettings(normalized);
      }, 400);
      if (lastCtx.current !== normalized.nCtx) {
        lastCtx.current = normalized.nCtx;
        unloadModel().catch(() => undefined);
      }
    },
    [],
  );

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    lastCtx.current = DEFAULT_SETTINGS.nCtx;
    saveSettings(DEFAULT_SETTINGS);
    unloadModel().catch(() => undefined);
  }, []);

  const requestMic = useCallback(async () => {
    const granted = await ensureMicPermission();
    setMicGranted(granted);
    if (!granted) {
      Alert.alert(
        'Mikrofon izni verilmedi',
        'Sesli sohbet için izni uygulama ayarlarından açabilirsin.',
        [
          {text: 'Kapat', style: 'cancel'},
          {text: 'Ayarları aç', onPress: openAppSettings},
        ],
      );
    }
  }, []);

  const voice = useVoice({
    modelPath,
    whisperPath,
    messages,
    onChangeMessages: changeMessages,
    settings,
  });

  const changeTab = useCallback(
    (next: TabKey) => {
      if (next !== 'amon' && voice.phase !== 'idle') {
        voice.stop();
      }
      setTab(next);
    },
    [voice],
  );

  if (booting) {
    return (
      <SafeAreaProvider>
        <View style={styles.boot} />
        <StatusBar barStyle="light-content" />
      </SafeAreaProvider>
    );
  }

  if (!brainReady || !modelPath) {
    return (
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" />
        <SetupScreen
          brain={brain}
          states={states}
          onSelectBrain={selectBrain}
          onStart={startModel}
          onPause={pauseModel}
          onContinue={() => setTab('amon')}
          deviceLabel={deviceLabel}
        />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <View style={styles.root}>
        <View style={styles.body}>
          {tab === 'amon' && (
            <HomeScreen
              brain={brain}
              phase={voice.phase}
              transcript={voice.transcript}
              reply={voice.reply}
              error={voice.error}
              level={voice.level}
              micDenied={voice.micDenied}
              whisperReady={!!whisperPath}
              onStart={voice.start}
              onStop={voice.phase === 'listening' ? voice.finishListening : voice.stop}
              onClearError={voice.clearError}
              onClearMicDenied={voice.clearMicDenied}
              onOpenSettings={() => setTab('settings')}
            />
          )}
          {tab === 'chat' && (
            <ChatScreen
              brain={brain}
              modelPath={modelPath}
              messages={messages}
              onChangeMessages={changeMessages}
              settings={settings}
            />
          )}
          {tab === 'settings' && (
            <SettingsScreen
              brain={brain}
              states={states}
              settings={settings}
              micGranted={micGranted}
              deviceLabel={deviceLabel}
              onChangeSettings={changeSettings}
              onSelectBrain={selectBrain}
              onStart={startModel}
              onPause={pauseModel}
              onRemove={removeModel}
              onClearChat={clearChat}
              onResetSettings={resetSettings}
              onRequestMic={requestMic}
            />
          )}
        </View>
        {!keyboardOpen && <TabBar active={tab} onChange={changeTab} />}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.night,
  },
  body: {
    flex: 1,
  },
  boot: {
    flex: 1,
    backgroundColor: colors.night,
  },
});
