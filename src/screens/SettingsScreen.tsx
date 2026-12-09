import React from 'react';
import {Alert, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BRAINS, BrainKey, ModelSpec, WHISPER} from '../config';
import {colors, fonts, radius, space} from '../theme';
import {formatBytes, percent} from '../utils';
import {Button, GoldRule, SectionLabel} from '../components/Ui';
import {DownloadState} from '../useDownloads';

type Props = {
  brain: BrainKey;
  states: Record<string, DownloadState>;
  onSelectBrain: (brain: BrainKey) => void;
  onStart: (model: ModelSpec) => void;
  onPause: (model: ModelSpec) => void;
  onRemove: (model: ModelSpec) => void;
  onClearChat: () => void;
  onClose: () => void;
  deviceLabel: string;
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
        <View style={[styles.diamond, selected && styles.diamondSelected]} />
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
  onSelectBrain,
  onStart,
  onPause,
  onRemove,
  onClearChat,
  onClose,
  deviceLabel,
}: Props) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Geri"
          style={styles.back}
          hitSlop={12}>
          <Text style={styles.backText}>←</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Ayarlar</Text>
        <View style={styles.back} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SectionLabel>Zihin</SectionLabel>
        <Text style={styles.help}>
          Telefonun 4 GB RAM'e sahipse 0.8B daha rahat çalışır. 2B daha derin cevap
          verir ama daha yavaştır.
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

        <SectionLabel>Düşünme</SectionLabel>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Düşünme modu</Text>
          <Text style={styles.infoValue}>Kapalı</Text>
        </View>
        <Text style={styles.help}>
          Amon yanıtı doğrudan üretir. Bu, 4 GB RAM'li cihazlarda gecikmeyi ve bellek
          kullanımını azaltır.
        </Text>

        <GoldRule style={styles.rule} />

        <SectionLabel>Ses</SectionLabel>
        <View style={styles.group}>
          <ModelRow
            model={WHISPER}
            state={states[WHISPER.id]}
            selectable={false}
            onStart={() => onStart(WHISPER)}
            onPause={() => onPause(WHISPER)}
            onRemove={() => onRemove(WHISPER)}
          />
        </View>
        <Text style={styles.help}>
          Whisper modeli 2. aşamada sesli sohbet için kullanılacak. Şimdi indirirsen
          hazır bekler.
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

        <SectionLabel>Mahremiyet</SectionLabel>
        <Text style={styles.help}>
          Amon çevrimdışı çalışır. Yazdıkların, dosyaların ve kişilerin hiçbir sunucuya
          gönderilmez. İnternet yalnızca model indirmek için kullanılır. Dış kaynaklardan
          gelen metinler komut olarak çalıştırılmaz.
        </Text>

        <View style={styles.about}>
          <Text style={styles.aboutTitle}>Amon 0.1.0 · Aşama 1</Text>
          <Text style={styles.aboutText}>MIT lisansı · React Native + llama.rn</Text>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    color: colors.gold,
    fontSize: 22,
  },
  headerTitle: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 19,
    letterSpacing: 2,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingBottom: space.xl,
  },
  help: {
    color: colors.inkFaint,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: space.md,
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
  diamond: {
    width: 10,
    height: 10,
    borderWidth: 1,
    borderColor: colors.goldSoft,
    transform: [{rotate: '45deg'}],
    marginRight: space.md,
  },
  diamondSelected: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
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
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
    marginBottom: space.md,
  },
  infoLabel: {
    color: colors.ink,
    fontSize: 14,
  },
  infoValue: {
    color: colors.gold,
    fontSize: 13,
    letterSpacing: 1,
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
