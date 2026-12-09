import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BrainKey, BRAINS, SUGGESTIONS} from '../config';
import {cleanModelText, generate, stopGeneration} from '../llm';
import {colors, fonts, radius, space} from '../theme';
import {Brand, GoldRule} from '../components/Ui';
import {Orb, OrbState} from '../components/Orb';

export type UIMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
};

type Props = {
  brain: BrainKey;
  modelPath: string;
  messages: UIMessage[];
  onChangeMessages: (messages: UIMessage[]) => void;
  onOpenSettings: () => void;
};

function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function Bubble({message}: {message: UIMessage}) {
  const user = message.role === 'user';
  return (
    <View style={[styles.row, user ? styles.rowUser : styles.rowAssistant]}>
      {!user && (
        <View style={styles.assistantMark}>
          <View style={styles.assistantDiamond} />
        </View>
      )}
      <View style={[styles.bubble, user ? styles.bubbleUser : styles.bubbleAssistant]}>
        <Text style={[styles.bubbleText, user && styles.bubbleTextUser]}>
          {message.content}
        </Text>
      </View>
    </View>
  );
}

export function ChatScreen({
  brain,
  modelPath,
  messages,
  onChangeMessages,
  onOpenSettings,
}: Props) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingModel, setLoadingModel] = useState(false);
  const [phase, setPhase] = useState<OrbState>('idle');
  const listRef = useRef<FlatList<UIMessage>>(null);
  const busyRef = useRef(false);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({animated: true}));
  }, []);

  useEffect(() => {
    if (messages.length > 0) scrollToEnd();
  }, [messages, scrollToEnd]);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busyRef.current) return;
      Keyboard.dismiss();
      setInput('');
      busyRef.current = true;
      setBusy(true);
      setPhase('thinking');

      const userMessage: UIMessage = {id: newId(), role: 'user', content: text};
      const assistantId = newId();
      const history = [...messages, userMessage];
      onChangeMessages([
        ...history,
        {id: assistantId, role: 'assistant', content: ''},
      ]);

      const updateAssistant = (content: string) => {
        onChangeMessages([
          ...history,
          {id: assistantId, role: 'assistant', content},
        ]);
        scrollToEnd();
      };

      let sawToken = false;
      try {
        setLoadingModel(true);
        await new Promise<void>(resolve => setTimeout(() => resolve(), 60));
        setLoadingModel(false);
        setPhase('speaking');

        const result = await generate({
          path: modelPath,
          history,
          onToken: streamed => {
            sawToken = true;
            updateAssistant(cleanModelText(streamed));
          },
        });

        const finalText = result.text || (sawToken ? '' : '');
        updateAssistant(
          finalText ||
            (result.cancelled
              ? 'Durdum. Hazır olduğunda devam edebiliriz.'
              : 'Sessiz kaldım. Sorunu biraz farklı söyler misin?'),
        );
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Bilinmeyen bir hata oluştu.';
        updateAssistant(
          `Zihnimi yüklerken bir sorun oldu. ${message}\n\nAyarlardan modeli kontrol edebilirsin.`,
        );
      } finally {
        setLoadingModel(false);
        setBusy(false);
        busyRef.current = false;
        setPhase('idle');
        scrollToEnd();
      }
    },
    [messages, modelPath, onChangeMessages, scrollToEnd],
  );

  const stop = useCallback(async () => {
    await stopGeneration();
    busyRef.current = false;
    setBusy(false);
    setPhase('idle');
  }, []);

  const status = loadingModel
    ? 'Zihin yükleniyor'
    : busy
    ? 'Düşünüyor'
    : 'Seni dinliyorum';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <View style={styles.headerSide} />
          <Brand compact />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ayarlar"
            onPress={onOpenSettings}
            style={styles.headerSide}
            hitSlop={12}>
            <Text style={styles.settingsIcon}>≡</Text>
          </Pressable>
        </View>

        <View style={styles.stage}>
          <Orb state={phase} size={148} />
          <Text style={styles.status}>{status}</Text>
          <Text style={styles.modelChip}>
            {BRAINS[brain].label} · düşünme kapalı
          </Text>
        </View>

        <GoldRule style={styles.rule} />

        {messages.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Ne düşünüyorsun?</Text>
            <Text style={styles.emptyText}>
              Amon çevrimdışı dinliyor. Yaz, o düşünsün.
            </Text>
            <View style={styles.suggestions}>
              {SUGGESTIONS.map(item => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  onPress={() => send(item)}
                  style={({pressed}) => [styles.suggestion, pressed && styles.pressed]}>
                  <Text style={styles.suggestionText}>{item}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            style={styles.flex}
            data={messages}
            keyExtractor={item => item.id}
            renderItem={({item}) => <Bubble message={item} />}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={scrollToEnd}
          />
        )}

        <View style={styles.inputArea}>
          <View style={styles.inputShell}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Amon'a yaz…"
              placeholderTextColor={colors.inkFaint}
              style={styles.input}
              multiline
              maxLength={2000}
              editable={!busy}
              onSubmitEditing={() => send(input)}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={busy ? 'Durdur' : 'Gönder'}
              onPress={busy ? stop : () => send(input)}
              disabled={!busy && !input.trim()}
              style={({pressed}) => [
                styles.send,
                busy && styles.stop,
                !busy && !input.trim() && styles.sendDisabled,
                pressed && styles.pressed,
              ]}>
              <Text style={styles.sendIcon}>{busy ? '■' : '↑'}</Text>
            </Pressable>
          </View>
          <Text style={styles.disclaimer}>
            Amon cihazında çalışır. Yazdıkların internete gönderilmez.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.night,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.xs,
  },
  headerSide: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsIcon: {
    color: colors.goldSoft,
    fontSize: 22,
    transform: [{rotate: '90deg'}],
  },
  stage: {
    alignItems: 'center',
    marginTop: -space.sm,
  },
  status: {
    color: colors.inkDim,
    fontSize: 12,
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    marginTop: -space.sm,
  },
  modelChip: {
    color: colors.inkFaint,
    fontSize: 10,
    letterSpacing: 1.2,
    marginTop: 6,
  },
  rule: {
    marginTop: space.md,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
  },
  emptyTitle: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 22,
    letterSpacing: 0.4,
  },
  emptyText: {
    color: colors.inkFaint,
    fontSize: 13,
    marginTop: space.xs,
    textAlign: 'center',
  },
  suggestions: {
    marginTop: space.lg,
    width: '100%',
    gap: space.sm,
  },
  suggestion: {
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderRadius: radius.pill,
    paddingVertical: 11,
    paddingHorizontal: space.md,
    backgroundColor: 'rgba(255,255,255,0.015)',
  },
  suggestionText: {
    color: colors.inkDim,
    fontSize: 13,
    textAlign: 'center',
  },
  list: {
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  row: {
    flexDirection: 'row',
    marginBottom: space.md,
    alignItems: 'flex-end',
  },
  rowUser: {
    justifyContent: 'flex-end',
  },
  rowAssistant: {
    justifyContent: 'flex-start',
  },
  assistantMark: {
    width: 18,
    alignItems: 'center',
    marginRight: 7,
    marginBottom: 14,
  },
  assistantDiamond: {
    width: 7,
    height: 7,
    borderWidth: 1,
    borderColor: colors.gold,
    transform: [{rotate: '45deg'}],
  },
  bubble: {
    maxWidth: '84%',
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  bubbleUser: {
    backgroundColor: colors.userBubble,
    borderWidth: 1,
    borderColor: 'rgba(201,169,97,0.18)',
    borderBottomRightRadius: 5,
  },
  bubbleAssistant: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderBottomLeftRadius: 5,
  },
  bubbleText: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 22,
  },
  bubbleTextUser: {
    color: colors.ink,
  },
  inputArea: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    paddingBottom: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
    backgroundColor: colors.night,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    paddingLeft: space.md,
    paddingRight: 5,
    paddingVertical: 5,
  },
  input: {
    flex: 1,
    color: colors.ink,
    fontSize: 15,
    lineHeight: 21,
    maxHeight: 110,
    paddingVertical: 9,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stop: {
    backgroundColor: 'rgba(201,169,97,0.18)',
    borderWidth: 1,
    borderColor: colors.goldSoft,
  },
  sendDisabled: {
    backgroundColor: 'rgba(201,169,97,0.12)',
  },
  sendIcon: {
    color: '#0A0E16',
    fontSize: 19,
    fontWeight: '700',
    marginTop: -1,
  },
  pressed: {
    opacity: 0.75,
  },
  disclaimer: {
    color: colors.inkFaint,
    fontSize: 9.5,
    textAlign: 'center',
    marginTop: 7,
    letterSpacing: 0.3,
  },
});
