import React, {useCallback, useEffect, useRef, useState} from 'react';
import {BackHandler, StatusBar, StyleSheet, View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {BRAINS, BrainKey, ModelSpec, WHISPER} from './src/config';
import {AmonNative, readJson, writeJson} from './src/native';
import {useDownloads} from './src/useDownloads';
import {ChatScreen, UIMessage} from './src/screens/ChatScreen';
import {SettingsScreen} from './src/screens/SettingsScreen';
import {SetupScreen} from './src/screens/SetupScreen';
import {colors} from './src/theme';

type Screen = 'setup' | 'chat' | 'settings';

export default function App() {
  const downloads = useDownloads();
  const {states, done, start, pause, remove} = downloads;

  const [booting, setBooting] = useState(true);
  const [brain, setBrain] = useState<BrainKey>('qwen08b');
  const [screen, setScreen] = useState<Screen>('setup');
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [modelPath, setModelPath] = useState<string | null>(null);
  const [deviceLabel, setDeviceLabel] = useState('Cihaz bilgisi alınıyor');

  const pausedIds = useRef(new Set<string>());
  const whisperAuto = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [savedBrain, savedMessages, device] = await Promise.all([
        readJson<BrainKey | null>('brain', null),
        readJson<UIMessage[]>('messages', []),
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
      setBrain(savedBrain === 'qwen2b' || savedBrain === 'qwen08b' ? savedBrain : lowRam ? 'qwen08b' : 'qwen2b');
      setMessages(Array.isArray(savedMessages) ? savedMessages : []);
      setBooting(false);
    })();
    return () => {
      alive = false;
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
    if (brainReady && screen === 'setup') {
      setScreen('chat');
    }
  }, [brainReady, screen]);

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
      if (screen === 'settings') {
        setScreen('chat');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [screen]);

  const selectBrain = useCallback(
    (key: BrainKey) => {
      setBrain(key);
      writeJson('brain', key);
      const spec = BRAINS[key];
      if (states[spec.id]?.status !== 'done') {
        const previous = BRAINS[brain];
        if (previous.id !== spec.id && states[previous.id]?.status === 'downloading') {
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
      remove(model);
    },
    [remove],
  );

  const changeMessages = useCallback((next: UIMessage[]) => {
    setMessages(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      writeJson('messages', next.slice(-60));
    }, 700);
  }, []);

  const clearChat = useCallback(() => {
    setMessages([]);
    writeJson('messages', []);
  }, []);

  if (booting) {
    return (
      <SafeAreaProvider>
        <View style={styles.boot} />
        <StatusBar barStyle="light-content" />
      </SafeAreaProvider>
    );
  }

  if (!brainReady || (!modelPath && screen !== 'settings')) {
    return (
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" />
        <SetupScreen
          brain={brain}
          states={states}
          onSelectBrain={selectBrain}
          onStart={startModel}
          onPause={pauseModel}
          onContinue={() => setScreen('chat')}
          deviceLabel={deviceLabel}
        />
      </SafeAreaProvider>
    );
  }

  if (screen === 'settings') {
    return (
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" />
        <SettingsScreen
          brain={brain}
          states={states}
          onSelectBrain={selectBrain}
          onStart={startModel}
          onPause={pauseModel}
          onRemove={removeModel}
          onClearChat={clearChat}
          onClose={() => setScreen('chat')}
          deviceLabel={deviceLabel}
        />
      </SafeAreaProvider>
    );
  }

  if (!modelPath) {
    return (
      <SafeAreaProvider>
        <SetupScreen
          brain={brain}
          states={states}
          onSelectBrain={selectBrain}
          onStart={startModel}
          onPause={pauseModel}
          onContinue={() => setScreen('chat')}
          deviceLabel={deviceLabel}
        />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <ChatScreen
        brain={brain}
        modelPath={modelPath}
        messages={messages}
        onChangeMessages={changeMessages}
        onOpenSettings={() => setScreen('settings')}
      />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    backgroundColor: colors.night,
  },
});
