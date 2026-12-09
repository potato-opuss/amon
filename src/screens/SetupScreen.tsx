import React, {useEffect, useRef} from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BRAINS, BrainKey, ModelSpec, WHISPER} from '../config';
import {colors, fonts, radius, space} from '../theme';
import {formatBytes, formatSpeed, percent} from '../utils';
import {Button, Brand, GoldRule, ProgressBar, SectionLabel} from '../components/Ui';
import {DownloadState} from '../useDownloads';

type Props = {
  brain: BrainKey;
  states: Record<string, DownloadState>;
  onSelectBrain: (brain: BrainKey) => void;
  onStart: (model: ModelSpec) => void;
  onPause: (model: ModelSpec) => void;
  onContinue: () => void;
  deviceLabel: string;
};

function statusLine(state?: DownloadState, total?: number): string {
  if (!state) return '';
  switch (state.status) {
    case 'downloading':
      return `${percent(state.bytes, state.total || total || 0).toFixed(0)}% · ${formatSpeed(
        state.speed,
      )}`;
    case 'paused':
      return `Duraklatıldı · ${formatBytes(state.bytes)}`;
    case 'done':
      return 'Hazır';
    case 'error':
      return 'İndirilemedi';
    default:
      return 'İndirilmedi';
  }
}

function BrainCard({
  modelKey,
  selected,
  state,
  onSelect,
}: {
  modelKey: BrainKey;
  selected: boolean;
  state?: DownloadState;
  onSelect: () => void;
}) {
  const model = BRAINS[modelKey];
  const ready = state?.status === 'done';
  return (
    <View style={[styles.option, selected && styles.optionSelected]}>
      <View style={styles.optionTop}>
        <View style={[styles.diamond, selected && styles.diamondSelected]} />
        <View style={styles.optionText}>
          <Text style={styles.optionTitle}>{model.label}</Text>
          <Text style={styles.optionDetail}>{model.detail}</Text>
        </View>
        <View style={[styles.badge, ready && styles.badgeReady]}>
          <Text style={[styles.badgeText, ready && styles.badgeTextReady]}>
            {ready ? 'HAZIR' : selected ? 'SEÇİLİ' : 'SEÇ'}
          </Text>
        </View>
      </View>
      {selected && (
        <View style={styles.optionProgress}>
          <ProgressBar value={percent(state?.bytes ?? 0, model.bytes)} />
          <Text style={styles.optionStatus}>{statusLine(state, model.bytes)}</Text>
        </View>
      )}
      <View style={styles.optionAction}>
        <Button
          label={selected ? (ready ? 'Model hazır' : 'Bu modeli kullan') : 'Seç'}
          variant={selected ? 'ghost' : 'quiet'}
          onPress={onSelect}
          disabled={selected && ready}
          style={styles.optionButton}
        />
      </View>
    </View>
  );
}

export function SetupScreen({
  brain,
  states,
  onSelectBrain,
  onStart,
  onPause,
  onContinue,
  deviceLabel,
}: Props) {
  const selected = BRAINS[brain];
  const state = states[selected.id];
  const whisperState = states[WHISPER.id];
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (state?.status !== 'done' && state?.status !== 'downloading') {
      onStart(selected);
    }
  }, [onStart, selected, state?.status]);

  const brainReady = state?.status === 'done';
  const busy = state?.status === 'downloading';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Brand />
        </View>

        <Text style={styles.title}>Amon'u uyandır</Text>
        <Text style={styles.lead}>
          Amon telefonunda yaşar. Zihni ve kulağı cihazına bir kez iner; sonrasında
          sohbet için internete ihtiyaç duymaz.
        </Text>

        <GoldRule style={styles.rule} />

        <SectionLabel>Zihin</SectionLabel>
        <View style={styles.options}>
          <BrainCard
            modelKey="qwen08b"
            selected={brain === 'qwen08b'}
            state={states[BRAINS.qwen08b.id]}
            onSelect={() => onSelectBrain('qwen08b')}
          />
          <BrainCard
            modelKey="qwen2b"
            selected={brain === 'qwen2b'}
            state={states[BRAINS.qwen2b.id]}
            onSelect={() => onSelectBrain('qwen2b')}
          />
        </View>

        <View style={styles.downloadPanel}>
          <View style={styles.downloadHead}>
            <Text style={styles.downloadTitle}>{selected.label}</Text>
            <Text style={styles.downloadSize}>
              {formatBytes(state?.bytes ?? 0)} / {formatBytes(selected.bytes)}
            </Text>
          </View>
          <ProgressBar value={percent(state?.bytes ?? 0, selected.bytes)} />
          <View style={styles.downloadFoot}>
            <Text style={styles.footText}>
              {state?.status === 'error'
                ? state.error || 'İndirme başarısız.'
                : state?.status === 'done'
                ? 'Zihin hazır.'
                : state?.status === 'paused'
                ? 'Kaldığın yerden devam edebilirsin.'
                : 'İndirme sürüyor. Uygulamayı kapatsan bile devam eder.'}
            </Text>
            {state?.status === 'downloading' ? (
              <Button label="Duraklat" variant="quiet" onPress={() => onPause(selected)} />
            ) : brainReady ? null : (
              <Button
                label={state?.status === 'paused' ? 'Devam et' : 'İndir'}
                variant="quiet"
                onPress={() => onStart(selected)}
              />
            )}
          </View>
        </View>

        <SectionLabel>Ses</SectionLabel>
        <View style={styles.whisper}>
          <View style={styles.optionText}>
            <Text style={styles.optionTitle}>{WHISPER.label}</Text>
            <Text style={styles.optionDetail}>
              {WHISPER.detail} · sesli sohbet 2. aşamada açılacak
            </Text>
            <Text style={styles.optionStatus}>
              {statusLine(whisperState, WHISPER.bytes)}
            </Text>
          </View>
          {whisperState?.status === 'downloading' ? (
            <Button label="Duraklat" variant="quiet" onPress={() => onPause(WHISPER)} />
          ) : whisperState?.status === 'done' ? (
            <Text style={styles.check}>✓</Text>
          ) : (
            <Button label="İndir" variant="quiet" onPress={() => onStart(WHISPER)} />
          )}
        </View>
        {whisperState?.status === 'downloading' && (
          <ProgressBar value={percent(whisperState.bytes, WHISPER.bytes)} tone="dim" />
        )}

        <Button
          label={brainReady ? 'Sohbete başla' : busy ? 'İndiriliyor…' : 'Zihni indir'}
          onPress={brainReady ? onContinue : () => onStart(selected)}
          disabled={!brainReady}
          style={styles.continue}
        />

        <View style={styles.privacy}>
          <Text style={styles.privacyTitle}>Mahremiyet</Text>
          <Text style={styles.privacyText}>
            İnternet yalnızca model dosyalarını indirmek için kullanılır. Yazdıkların,
            dosyaların ve kişilerin hiçbir sunucuya gönderilmez. Amon çevrimdışı
            çalışır.
          </Text>
          <Text style={styles.device}>{deviceLabel}</Text>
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
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: space.xl,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.ink,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  lead: {
    color: colors.inkDim,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: space.sm,
    marginHorizontal: space.sm,
  },
  rule: {
    marginVertical: space.lg,
  },
  options: {
    gap: space.sm,
    marginBottom: space.md,
  },
  option: {
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: space.md,
  },
  optionSelected: {
    borderColor: 'rgba(201,169,97,0.42)',
    backgroundColor: '#0E1725',
  },
  optionTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  diamond: {
    width: 11,
    height: 11,
    borderWidth: 1,
    borderColor: colors.goldSoft,
    transform: [{rotate: '45deg'}],
    marginRight: space.md,
  },
  diamondSelected: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },
  optionText: {
    flex: 1,
  },
  optionTitle: {
    color: colors.ink,
    fontSize: 15,
    letterSpacing: 0.4,
  },
  optionDetail: {
    color: colors.inkFaint,
    fontSize: 12,
    marginTop: 3,
  },
  badge: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeReady: {
    borderColor: 'rgba(126,156,130,0.5)',
  },
  badgeText: {
    color: colors.goldSoft,
    fontSize: 8,
    letterSpacing: 1.4,
  },
  badgeTextReady: {
    color: colors.ok,
  },
  optionProgress: {
    marginTop: space.md,
  },
  optionStatus: {
    color: colors.inkFaint,
    fontSize: 11,
    marginTop: 6,
  },
  optionAction: {
    alignItems: 'flex-end',
    marginTop: space.sm,
  },
  optionButton: {
    minHeight: 34,
    paddingHorizontal: space.md,
  },
  downloadPanel: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: space.md,
    backgroundColor: 'rgba(201,169,97,0.03)',
    marginBottom: space.lg,
  },
  downloadHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: space.sm,
  },
  downloadTitle: {
    color: colors.ink,
    fontSize: 14,
  },
  downloadSize: {
    color: colors.inkFaint,
    fontSize: 11,
  },
  downloadFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.sm,
    gap: space.sm,
  },
  footText: {
    flex: 1,
    color: colors.inkFaint,
    fontSize: 11,
    lineHeight: 16,
  },
  whisper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderRadius: radius.md,
    padding: space.md,
    backgroundColor: colors.surface,
    marginBottom: space.sm,
    gap: space.sm,
  },
  check: {
    color: colors.ok,
    fontSize: 18,
  },
  continue: {
    marginTop: space.lg,
  },
  privacy: {
    marginTop: space.xl,
    paddingTop: space.lg,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  privacyTitle: {
    color: colors.goldSoft,
    fontSize: 10,
    letterSpacing: 3,
    marginBottom: space.sm,
  },
  privacyText: {
    color: colors.inkFaint,
    fontSize: 12,
    lineHeight: 19,
  },
  device: {
    marginTop: space.md,
    color: colors.inkFaint,
    fontSize: 10,
    letterSpacing: 1,
  },
});
