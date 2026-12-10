import React, {useEffect} from 'react';
import {Alert, Pressable, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BRAINS, BrainKey} from '../config';
import {colors, fonts, radius, space} from '../theme';
import {Orb, OrbState} from '../components/Orb';
import {Brand} from '../components/Ui';
import {MicIcon, StopIcon} from '../components/Icons';
import {openAppSettings} from '../speech';
import {VoicePhase} from '../useVoice';

type Props = {
  brain: BrainKey;
  phase: VoicePhase;
  transcript: string;
  reply: string;
  error: string | null;
  level: number;
  micDenied: boolean;
  whisperReady: boolean;
  onStart: () => void;
  onStop: () => void;
  onClearError: () => void;
  onClearMicDenied: () => void;
  onOpenSettings: () => void;
};

const statusText: Record<VoicePhase, string> = {
  idle: 'Hazır',
  listening: 'Dinliyorum',
  transcribing: 'Çeviriyorum',
  thinking: 'Düşünüyorum',
  speaking: 'Konuşuyorum',
};

const hints: Record<VoicePhase, string> = {
  idle: 'Mikrofona dokun ve konuş. Susunca kayıt kendiliğinden biter.',
  listening: 'Sözünü bitir; sessizliği duyunca kaydı kapatacağım.',
  transcribing: 'Söylediklerini cihazında yazıya çeviriyorum.',
  thinking: 'Cevabı hazırlıyorum.',
  speaking: 'Cevabı sesli okuyorum. Durdurmak için dokun.',
};

const orbState: Record<VoicePhase, OrbState> = {
  idle: 'idle',
  listening: 'listening',
  transcribing: 'transcribing',
  thinking: 'thinking',
  speaking: 'speaking',
};

export function HomeScreen({
  brain,
  phase,
  transcript,
  reply,
  error,
  level,
  micDenied,
  whisperReady,
  onStart,
  onStop,
  onClearError,
  onClearMicDenied,
  onOpenSettings,
}: Props) {
  useEffect(() => {
    if (!micDenied) return;
    Alert.alert(
      'Mikrofon izni gerekli',
      'Sesli sohbet için mikrofon izni vermelisin. İzni uygulama ayarlarından açabilirsin.',
      [
        {text: 'Vazgeç', style: 'cancel', onPress: onClearMicDenied},
        {
          text: 'Ayarları aç',
          onPress: () => {
            onClearMicDenied();
            openAppSettings();
          },
        },
      ],
      {cancelable: true, onDismiss: onClearMicDenied},
    );
  }, [micDenied, onClearMicDenied]);

  const busy = phase !== 'idle';
  const actionLabel =
    phase === 'idle'
      ? 'Dinlemeye başla'
      : phase === 'listening'
      ? 'Kaydı bitir'
      : phase === 'speaking'
      ? 'Sesi durdur'
      : 'Durdur';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Brand compact />
        <View style={styles.modelChip}>
          <View style={styles.statusDot} />
          <Text style={styles.modelText}>{BRAINS[brain].label}</Text>
        </View>
      </View>

      <View style={styles.center}>
        <Orb state={orbState[phase]} size={236} level={phase === 'listening' ? level : 0} />
        <Text style={styles.status}>{statusText[phase]}</Text>
        <Text style={styles.hint}>{hints[phase]}</Text>
      </View>

      <View style={styles.lower}>
        {!whisperReady && (
          <Pressable
            accessibilityRole="button"
            onPress={onOpenSettings}
            style={({pressed}) => [styles.notice, pressed && styles.pressed]}>
            <Text style={styles.noticeText}>
              Ses modeli hazır değil. İndirmek için dokun.
            </Text>
          </Pressable>
        )}

        {(transcript.length > 0 || reply.length > 0) && (
          <View style={styles.conversation}>
            {transcript.length > 0 && (
              <View style={styles.exchange}>
                <Text style={styles.exchangeLabel}>DUYDUĞUM</Text>
                <Text style={styles.exchangeText} numberOfLines={2}>
                  {transcript}
                </Text>
              </View>
            )}
            {reply.length > 0 && (
              <View style={[styles.exchange, styles.reply]}>
                <Text style={[styles.exchangeLabel, styles.replyLabel]}>AMON</Text>
                <Text style={styles.exchangeText} numberOfLines={3}>
                  {reply}
                </Text>
              </View>
            )}
          </View>
        )}

        {error ? (
          <Pressable onPress={onClearError} style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </Pressable>
        ) : null}

        <View style={styles.controls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            onPress={busy ? onStop : onStart}
            style={({pressed}) => [
              styles.mic,
              phase === 'listening' && styles.micListening,
              phase === 'thinking' && styles.micThinking,
              phase === 'transcribing' && styles.micThinking,
              phase === 'speaking' && styles.micSpeaking,
              pressed && styles.pressed,
            ]}>
            {phase === 'idle' ? (
              <MicIcon size={30} color="#0A0E16" strokeWidth={1.7} />
            ) : (
              <StopIcon size={26} color={phase === 'listening' ? colors.gold : '#0A0E16'} />
            )}
          </Pressable>
          <Text style={styles.action}>{actionLabel}</Text>
        </View>

        <Text style={styles.privacy}>
          Ses cihazında işlenir. Kayıt ve metin hiçbir sunucuya gönderilmez.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.night,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
  },
  modelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.ok,
  },
  modelText: {
    color: colors.inkFaint,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -space.md,
  },
  status: {
    color: colors.ink,
    fontFamily: fonts.display,
    fontSize: 18,
    letterSpacing: 5,
    textTransform: 'uppercase',
    marginTop: -space.lg,
  },
  hint: {
    color: colors.inkFaint,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: space.sm,
    paddingHorizontal: space.xl,
  },
  lower: {
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
  notice: {
    borderWidth: 1,
    borderColor: 'rgba(201,169,97,0.35)',
    borderRadius: radius.md,
    paddingVertical: 9,
    paddingHorizontal: space.md,
    marginBottom: space.sm,
  },
  noticeText: {
    color: colors.goldSoft,
    fontSize: 12,
    textAlign: 'center',
  },
  conversation: {
    gap: space.sm,
    marginBottom: space.md,
  },
  exchange: {
    borderLeftWidth: 1,
    borderLeftColor: colors.line,
    paddingLeft: space.md,
  },
  reply: {
    borderLeftColor: 'rgba(201,169,97,0.45)',
  },
  exchangeLabel: {
    color: colors.inkFaint,
    fontSize: 8.5,
    letterSpacing: 2.4,
    marginBottom: 4,
  },
  replyLabel: {
    color: colors.goldSoft,
  },
  exchangeText: {
    color: colors.inkDim,
    fontSize: 13.5,
    lineHeight: 20,
  },
  errorBox: {
    borderWidth: 1,
    borderColor: 'rgba(185,106,91,0.35)',
    backgroundColor: 'rgba(185,106,91,0.06)',
    borderRadius: radius.sm,
    padding: space.sm,
    marginBottom: space.sm,
  },
  errorText: {
    color: '#D3A198',
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  controls: {
    alignItems: 'center',
    marginTop: space.xs,
  },
  mic: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.gold,
    shadowOpacity: 0.28,
    shadowRadius: 22,
    shadowOffset: {width: 0, height: 0},
    elevation: 10,
  },
  micListening: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: 'rgba(201,169,97,0.6)',
  },
  micThinking: {
    backgroundColor: 'rgba(201,169,97,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(201,169,97,0.5)',
  },
  micSpeaking: {
    backgroundColor: 'rgba(201,169,97,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(201,169,97,0.55)',
  },
  action: {
    color: colors.inkDim,
    fontSize: 11,
    letterSpacing: 1.4,
    marginTop: space.sm,
  },
  privacy: {
    color: colors.inkFaint,
    fontSize: 9.5,
    textAlign: 'center',
    marginTop: space.sm,
    letterSpacing: 0.2,
  },
  pressed: {
    opacity: 0.72,
  },
});
