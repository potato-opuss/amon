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
import {BRAINS, BrainKey, SUGGESTIONS} from '../config';
import {cleanModelText, generate, stopGeneration} from '../llm';
import {AppSettings} from '../settings';
import {newId, UIMessage} from '../types';
import {colors, fonts, radius, space} from '../theme';
import {Markdown} from '../components/Markdown';
import {SendIcon, StopIcon} from '../components/Icons';

type Props = {
  brain: BrainKey;
  modelPath: string;
  messages: UIMessage[];
  onChangeMessages: (messages: UIMessage[]) => void;
  settings: AppSettings;
};

function Bubble({message, streaming}: {message: UIMessage; streaming?: boolean}) {
  const user = message.role === 'user';
  if (user) {
    return (
      <View style={[styles.row, styles.rowUser]}>
        <View style={[styles.bubble, styles.bubbleUser]}>
          <Text style={styles.userText}>{message.content}</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.row, styles.rowAssistant]}>
      <View style={[styles.bubble, styles.bubbleAssistant]}>
        <View style={styles.assistantMeta}>
          <View style={styles.assistantDot} />
          <Text style={styles.assistantName}>AMON</Text>
        </View>
        {message.content.length > 0 ? (
          <Markdown text={message.content} />
        ) : (
          <Text style={styles.thinking}>
            {streaming ? 'Düşünüyor…' : ' '}
          </Text>
        )}
      </View>
    </View>
  );
}

export function ChatScreen({
  brain,
  modelPath,
  messages,
  onChangeMessages,
  settings,
}: Props) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingModel, setLoadingModel] = useState(false);
  const listRef = useRef<FlatList<UIMessage>>(null);
  const busyRef = useRef(false);
  const streamTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingText = useRef('');

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({animated: true}));
  }, []);

  useEffect(() => {
    if (messages.length > 0) scrollToEnd();
  }, [messages, scrollToEnd]);

  useEffect(
    () => () => {
      if (streamTimer.current) clearTimeout(streamTimer.current);
      if (busyRef.current) stopGeneration();
    },
    [],
  );

  const flushStream = useCallback(
    (history: UIMessage[], assistantId: string) => {
      onChangeMessages([
        ...history,
        {id: assistantId, role: 'assistant', content: pendingText.current},
      ]);
      scrollToEnd();
    },
    [onChangeMessages, scrollToEnd],
  );

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busyRef.current) return;
      Keyboard.dismiss();
      setInput('');
      busyRef.current = true;
      setBusy(true);
      setLoadingModel(true);
      pendingText.current = '';

      const userMessage: UIMessage = {id: newId(), role: 'user', content: text};
      const assistantId = newId();
      const history = [...messages, userMessage];
      onChangeMessages([
        ...history,
        {id: assistantId, role: 'assistant', content: ''},
      ]);
      scrollToEnd();

      let sawToken = false;
      const pushStream = (value: string) => {
        pendingText.current = value;
        if (streamTimer.current) return;
        streamTimer.current = setTimeout(() => {
          streamTimer.current = null;
          flushStream(history, assistantId);
        }, 70);
      };

      try {
        const result = await generate({
          path: modelPath,
          history,
          settings,
          onToken: streamed => {
            if (!sawToken) {
              sawToken = true;
              setLoadingModel(false);
            }
            pushStream(cleanModelText(streamed));
          },
        });

        if (streamTimer.current) {
          clearTimeout(streamTimer.current);
          streamTimer.current = null;
        }
        const finalText =
          result.text ||
          pendingText.current ||
          (result.cancelled
            ? 'Durdum. Hazır olduğunda devam edebiliriz.'
            : 'Sessiz kaldım. Sorunu biraz farklı söyler misin?');
        onChangeMessages([
          ...history,
          {id: assistantId, role: 'assistant', content: finalText},
        ]);
      } catch (error) {
        if (streamTimer.current) {
          clearTimeout(streamTimer.current);
          streamTimer.current = null;
        }
        const message =
          error instanceof Error ? error.message : 'Bilinmeyen bir hata oluştu.';
        onChangeMessages([
          ...history,
          {
            id: assistantId,
            role: 'assistant',
            content: `Zihnimi yüklerken bir sorun oldu. ${message}\n\nAyarlardan modeli kontrol edebilirsin.`,
          },
        ]);
      } finally {
        setLoadingModel(false);
        setBusy(false);
        busyRef.current = false;
        scrollToEnd();
      }
    },
    [flushStream, messages, modelPath, onChangeMessages, scrollToEnd, settings],
  );

  const stop = useCallback(async () => {
    await stopGeneration();
    busyRef.current = false;
    setBusy(false);
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Text style={styles.title}>Sohbet</Text>
          <Text style={styles.subtitle}>
            {BRAINS[brain].label} · düşünme {settings.thinking ? 'açık' : 'kapalı'}
          </Text>
        </View>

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
            renderItem={({item, index}) => (
              <Bubble
                message={item}
                streaming={
                  busy && index === messages.length - 1 && item.role === 'assistant'
                }
              />
            )}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={scrollToEnd}
          />
        )}

        {loadingModel && (
          <Text style={styles.loading}>Zihin yükleniyor…</Text>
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
              {busy ? (
                <StopIcon size={18} color={colors.gold} />
              ) : (
                <SendIcon size={20} color="#0A0E16" />
              )}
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
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  title: {
    color: colors.ink,
    fontFamily: fonts.display,
    fontSize: 20,
    letterSpacing: 2.5,
  },
  subtitle: {
    color: colors.inkFaint,
    fontSize: 10,
    letterSpacing: 0.8,
    marginTop: 4,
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
  },
  rowUser: {
    justifyContent: 'flex-end',
  },
  rowAssistant: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  bubbleUser: {
    backgroundColor: colors.userBubble,
    borderWidth: 1,
    borderColor: 'rgba(201,169,97,0.16)',
    borderBottomRightRadius: 5,
  },
  bubbleAssistant: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderBottomLeftRadius: 5,
    flexShrink: 1,
  },
  userText: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 22,
  },
  assistantMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 7,
  },
  assistantDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.goldSoft,
  },
  assistantName: {
    color: colors.goldSoft,
    fontSize: 8.5,
    letterSpacing: 2.2,
  },
  thinking: {
    color: colors.inkFaint,
    fontSize: 13,
    fontStyle: 'italic',
  },
  loading: {
    color: colors.goldSoft,
    fontSize: 10,
    letterSpacing: 1.4,
    textAlign: 'center',
    paddingBottom: 4,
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
    backgroundColor: 'rgba(201,169,97,0.14)',
    borderWidth: 1,
    borderColor: colors.goldSoft,
  },
  sendDisabled: {
    backgroundColor: 'rgba(201,169,97,0.12)',
  },
  disclaimer: {
    color: colors.inkFaint,
    fontSize: 9.5,
    textAlign: 'center',
    marginTop: 7,
    letterSpacing: 0.3,
  },
  pressed: {
    opacity: 0.75,
  },
});
