import React, {useState} from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BRAINS, BrainKey, ModelSpec, WHISPER} from '../config';
import {
  CONTEXT_OPTIONS,
  DEFAULT_SETTINGS,
  MAX_TOKENS_MAX,
  MAX_TOKENS_MIN,
  SPEECH_RATE_MAX,
  SPEECH_RATE_MIN,
  TEMPERATURE_MAX,
  TEMPERATURE_MIN,
  AppSettings,
} from '../settings';
import {formatBytes, percent} from '../utils';
import {colors, fonts, radius, space} from '../theme';
import {
  Button,
  GoldRule,
  InfoRow,
  SectionLabel,
  Segmented,
  Stepper,
  Toggle,
} from '../components/Ui';
import {DownloadState} from '../useDownloads';
import {openAppSettings, speak, stopSpeaking} from '../speech';

type Props = {
  brain: BrainKey;
  states: Record<string, DownloadState>;
  settings: AppSettings;
  micGranted: boolean;
  deviceLabel: string;
  onChangeSettings: (settings: AppSettings) => void;
  onSelectBrain: (brain: BrainKey) => void;
  onStart: (model: ModelSpec) => void;
  onPause: (model: ModelSpec) => void;
  onRemove: (model: ModelSpec) => void;
  onClearChat: () => void;
  onResetSettings: () => void;
  onRequestMic: () => void;
};

function statusText(state?: DownloadState, total?: number): string {
  if (!state) return 'İndirilmedi';
  switch (state.status) {
    case 'done':
      return 'Hazır';
    case 'downloading':
      return `İndiriliyor · %${percent(state.bytes, state.total || total || 0).toFixed(0)}`;
    case 'paused':
      return `Duraklatıldı · ${formatBytes(state.bytes)}`;
    case 'error':
      return state.error || 'Hata';
    default:
      return 'İndirilmedi';
  }
}

function ModelRow({
  model,
  selected,
  state,
  onSelect,
  onStart,
  onPause,
  onRemove,
  selectable = true,
}: {
  model: ModelSpec;
  selected?: boolean;
  state?: DownloadState;
  onSelect?: () => void;
  onStart: () => void;
  onPause: () => void;
  onRemove: () => void;
  selectable?: boolean;
}) {
  const done = state?.status === 'done';
  const downloading = state?.status === 'downloading';
  return (
    <View style={[styles.modelRow, selected && styles.modelRowSelected]}>
      <Pressable
        disabled={!selectable}
        onPress={onSelect}
        accessibilityRole={selectable ? 'radio' : undefined}
        accessibilityState={{selected}}
        style={styles.modelMain}>
        <View style={[styles.radio, selected && styles.radioSelected]}>
          {selected && <View style={styles.radioDot} />}
        </View>
        <View style={styles.modelText}>
          <Text style={styles.modelTitle}>{model.label}</Text>
          <Text style={styles.modelStatus}>{statusText(state, model.bytes)}</Text>
        </View>
      </Pressable>
      <View style={styles.modelActions}>
        {downloading ? (
          <Button label="Duraklat" variant="quiet" onPress={onPause} />
        ) : done ? (
          <Button
            label="Sil"
            variant="quiet"
            onPress={() =>
              Alert.alert(
                'Model silinsin mi?',
                `${model.label} cihazdan kaldırılacak. Gerekirse yeniden indirebilirsin.`,
                [
                  {text: 'Vazgeç', style: 'cancel'},
                  {text: 'Sil', style: 'destructive', onPress: onRemove},
                ],
              )
            }
          />
        ) : (
          <Button label="İndir" variant="quiet" onPress={onStart} />
        )}
      </View>
    </View>
  );
}

export function SettingsScreen({
  brain,
  states,
  settings,
  micGranted,
  deviceLabel,
  onChangeSettings,
  onSelectBrain,
  onStart,
  onPause,
  onRemove,
  onClearChat,
  onResetSettings,
  onRequestMic,
}: Props) {
  const [testing, setTesting] = useState(false);
  const whisperState = states[WHISPER.id];

  const patch = (partial: Partial<AppSettings>) =>
    onChangeSettings({...settings, ...partial});

  const speakTest = async () => {
    if (testing) {
      stopSpeaking();
      setTesting(false);
      return;
    }
    setTesting(true);
    try {
      await speak(
        'Merhaba. Ben Amon. Sesim seninle konuşmaya hazır.',
        settings.speechRate,
      );
    } catch {
      Alert.alert(
        'Seslendirme kullanılamıyor',
        'Cihazda Türkçe metin okuma motoru bulunamadı. Android ayarlarından bir konuşma motoru yükleyebilirsin.',
      );
    } finally {
      setTesting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Ayarlar</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <SectionLabel>Zihin</SectionLabel>
        <Text style={styles.help}>
          4 GB RAM'li cihazlarda 0.8B daha rahat çalışır. 2B daha derin cevap verir
          ama daha yavaştır.
        </Text>
        <View style={styles.group}>
          <ModelRow
            model={BRAINS.qwen08b}
            selected={brain === 'qwen08b'}
            state={states[BRAINS.qwen08b.id]}
            onSelect={() => onSelectBrain('qwen08b')}
            onStart={() => onStart(BRAINS.qwen08b)}
            onPause={() => onPause(BRAINS.qwen08b)}
            onRemove={() => onRemove(BRAINS.qwen08b)}
          />
          <ModelRow
            model={BRAINS.qwen2b}
            selected={brain === 'qwen2b'}
            state={states[BRAINS.qwen2b.id]}
            onSelect={() => onSelectBrain('qwen2b')}
            onStart={() => onStart(BRAINS.qwen2b)}
            onPause={() => onPause(BRAINS.qwen2b)}
            onRemove={() => onRemove(BRAINS.qwen2b)}
          />
        </View>

        <GoldRule style={styles.rule} />

        <SectionLabel>Üretim</SectionLabel>
        <Toggle
          label="Düşünme modu"
          value={settings.thinking}
          onChange={value => patch({thinking: value})}
          help="Açıkken model önce içinden düşünür. Daha yavaş ama daha derin olabilir."
        />
        <View style={styles.spacer} />
        <Text style={styles.rowLabel}>Bağlam penceresi</Text>
        <Text style={styles.help}>
          Uzun sohbetlerde hatırlanacak metin miktarı. Büyük değer daha fazla RAM kullanır.
        </Text>
        <Segmented
          options={CONTEXT_OPTIONS.map(value => ({value, label: String(value)}))}
          value={settings.nCtx}
          onChange={value => patch({nCtx: value})}
        />
        <View style={styles.spacer} />
        <Stepper
          label="Temperature"
          value={settings.temperature.toFixed(1)}
          onDecrease={() =>
            patch({
              temperature: Math.max(
                TEMPERATURE_MIN,
                Math.round((settings.temperature - 0.1) * 10) / 10,
              ),
            })
          }
          onIncrease={() =>
            patch({
              temperature: Math.min(
                TEMPERATURE_MAX,
                Math.round((settings.temperature + 0.1) * 10) / 10,
              ),
            })
          }
          decreaseDisabled={settings.temperature <= TEMPERATURE_MIN}
          increaseDisabled={settings.temperature >= TEMPERATURE_MAX}
        />
        <Stepper
          label="Maksimum cevap"
          value={`${settings.maxTokens} token`}
          onDecrease={() =>
            patch({
              maxTokens: Math.max(MAX_TOKENS_MIN, settings.maxTokens - 32),
            })
          }
          onIncrease={() =>
            patch({
              maxTokens: Math.min(MAX_TOKENS_MAX, settings.maxTokens + 32),
            })
          }
          decreaseDisabled={settings.maxTokens <= MAX_TOKENS_MIN}
          increaseDisabled={settings.maxTokens >= MAX_TOKENS_MAX}
        />

        <GoldRule style={styles.rule} />

        <SectionLabel>Ses</SectionLabel>
        <View style={styles.group}>
          <ModelRow
            model={WHISPER}
            state={whisperState}
            selectable={false}
            onStart={() => onStart(WHISPER)}
            onPause={() => onPause(WHISPER)}
            onRemove={() => onRemove(WHISPER)}
          />
        </View>
        <Text style={styles.help}>
          Whisper base, Türkçe sesi cihazında yazıya çevirir. İndirildikten sonra
          çevrimdışı çalışır; ses hiçbir sunucuya gönderilmez.
        </Text>
        {whisperState?.status === 'downloading' && (
          <Text style={styles.modelStatus}>
            {statusText(whisperState, WHISPER.bytes)}
          </Text>
        )}

        <Toggle
          label="Sesli cevap"
          value={settings.voiceReply}
          onChange={value => patch({voiceReply: value})}
          help="Kapalıysa Amon yalnızca yazar; cevabı sesli okumaz."
        />
        <Stepper
          label="Konuşma hızı"
          value={`${settings.speechRate.toFixed(1)}×`}
          onDecrease={() =>
            patch({
              speechRate: Math.max(
                SPEECH_RATE_MIN,
                Math.round((settings.speechRate - 0.1) * 10) / 10,
              ),
            })
          }
          onIncrease={() =>
            patch({
              speechRate: Math.min(
                SPEECH_RATE_MAX,
                Math.round((settings.speechRate + 0.1) * 10) / 10,
              ),
            })
          }
          decreaseDisabled={settings.speechRate <= SPEECH_RATE_MIN}
          increaseDisabled={settings.speechRate >= SPEECH_RATE_MAX}
        />
        <Button
          label={testing ? 'Sesi durdur' : 'Sesi dene'}
          variant="quiet"
          onPress={speakTest}
          style={styles.testButton}
        />

        <GoldRule style={styles.rule} />

        <SectionLabel>Sistem talimatı</SectionLabel>
        <Text style={styles.help}>
          Amon'un karakterini ve sınırlarını belirler. Değişiklikler sonraki cevaptan
          itibaren geçerli olur.
        </Text>
        <TextInput
          value={settings.systemPrompt}
          onChangeText={value => patch({systemPrompt: value})}
          multiline
          textAlignVertical="top"
          style={styles.prompt}
          placeholder="Sistem talimatı"
          placeholderTextColor={colors.inkFaint}
          maxLength={4000}
        />
        <Pressable
          onPress={() => patch({systemPrompt: DEFAULT_SETTINGS.systemPrompt})}
          accessibilityRole="button"
          style={styles.linkButton}>
          <Text style={styles.linkText}>Varsayılan talimata dön</Text>
        </Pressable>

        <GoldRule style={styles.rule} />

        <SectionLabel>İzinler</SectionLabel>
        <InfoRow
          label="Mikrofon"
          value={micGranted ? 'Açık' : 'Kapalı'}
        />
        <View style={styles.permissionRow}>
          {!micGranted && (
            <Button label="İzin ver" variant="ghost" onPress={onRequestMic} />
          )}
          <Button label="Uygulama ayarları" variant="quiet" onPress={openAppSettings} />
        </View>
        <Text style={styles.help}>
          Mikrofon yalnızca sen dokunduğunda açılır. Sesli sohbet için Android'de
          mikrofon izni gerekir.
        </Text>

        <GoldRule style={styles.rule} />

        <SectionLabel>Sohbet</SectionLabel>
        <Button
          label="Sohbet geçmişini temizle"
          variant="ghost"
          onPress={() =>
            Alert.alert('Sohbet silinsin mi?', 'Bu cihazdaki tüm mesajlar silinecek.', [
              {text: 'Vazgeç', style: 'cancel'},
              {text: 'Temizle', style: 'destructive', onPress: onClearChat},
            ])
          }
        />

        <GoldRule style={styles.rule} />

        <SectionLabel>Sıfırlama</SectionLabel>
        <Button
          label="Ayarları varsayılana döndür"
          variant="ghost"
          onPress={() =>
            Alert.alert(
              'Ayarlar sıfırlansın mı?',
              'Ses, üretim ve sistem talimatı ayarları varsayılana döner. Sohbet, model seçimi ve indirilen dosyalar korunur.',
              [
                {text: 'Vazgeç', style: 'cancel'},
                {text: 'Sıfırla', style: 'destructive', onPress: onResetSettings},
              ],
            )
          }
        />

        <GoldRule style={styles.rule} />

        <SectionLabel>Mahremiyet</SectionLabel>
        <Text style={styles.help}>
          Amon çevrimdışı çalışır. Yazdıkların, sesin, dosyaların ve kişilerin hiçbir
          sunucuya gönderilmez. İnternet yalnızca model indirmek için kullanılır. Dış
          kaynaklardan gelen metinler komut olarak çalıştırılmaz.
        </Text>

        <View style={styles.about}>
          <Text style={styles.aboutTitle}>Amon 0.2.0 · Aşama 2</Text>
          <Text style={styles.aboutText}>MIT lisansı · React Native + llama.rn + whisper.rn</Text>
          <Text style={styles.aboutText}>
            Qwen3.5 (Apache-2.0) · Whisper (MIT) · {deviceLabel}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.night,
  },
  header: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  headerTitle: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 20,
    letterSpacing: 2.5,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.xl,
  },
  help: {
    color: colors.inkFaint,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: space.md,
  },
  rowLabel: {
    color: colors.ink,
    fontSize: 14,
    marginBottom: 4,
  },
  group: {
    gap: space.sm,
    marginBottom: space.md,
  },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  modelRowSelected: {
    borderColor: 'rgba(201,169,97,0.4)',
  },
  modelMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  radio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: space.md,
  },
  radioSelected: {
    borderColor: colors.gold,
  },
  radioDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.gold,
  },
  modelText: {
    flex: 1,
  },
  modelTitle: {
    color: colors.ink,
    fontSize: 14,
  },
  modelStatus: {
    color: colors.inkFaint,
    fontSize: 11,
    marginTop: 3,
  },
  modelActions: {
    marginLeft: space.sm,
  },
  rule: {
    marginVertical: space.lg,
  },
  spacer: {
    height: space.sm,
  },
  testButton: {
    alignSelf: 'flex-start',
    minHeight: 38,
  },
  prompt: {
    color: colors.ink,
    fontSize: 13,
    lineHeight: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    paddingBottom: space.sm,
    minHeight: 150,
  },
  linkButton: {
    alignSelf: 'flex-start',
    paddingVertical: space.sm,
  },
  linkText: {
    color: colors.goldSoft,
    fontSize: 12,
  },
  permissionRow: {
    flexDirection: 'row',
    gap: space.sm,
    marginBottom: space.md,
    flexWrap: 'wrap',
  },
  about: {
    marginTop: space.xl,
    paddingTop: space.lg,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  aboutTitle: {
    color: colors.inkDim,
    fontSize: 12,
    marginBottom: 4,
  },
  aboutText: {
    color: colors.inkFaint,
    fontSize: 11,
    lineHeight: 17,
  },
});
