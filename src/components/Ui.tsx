import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import {colors, fonts, radius, space} from '../theme';

export function Brand({compact = false}: {compact?: boolean}) {
  return (
    <View style={styles.brand}>
      <View style={styles.brandGlyph}>
        <View style={styles.glyphRing} />
        <View style={styles.glyphStem} />
        <View style={styles.glyphBar} />
      </View>
      <Text style={[styles.brandTitle, compact && styles.brandTitleCompact]}>AMON</Text>
      {!compact && <Text style={styles.brandTag}>SESSİZ BİR ZİHİN</Text>}
    </View>
  );
}

export function GoldRule({style}: {style?: ViewStyle}) {
  return <View style={[styles.rule, style]} />;
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'gold' | 'ghost' | 'quiet';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
};

export function Button({
  label,
  onPress,
  variant = 'gold',
  disabled,
  loading,
  style,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={({pressed}) => [
        styles.button,
        variant === 'gold' && styles.buttonGold,
        variant === 'ghost' && styles.buttonGhost,
        variant === 'quiet' && styles.buttonQuiet,
        (disabled || loading) && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={variant === 'gold' ? colors.night : colors.gold} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            variant === 'gold' ? styles.buttonTextGold : styles.buttonTextGhost,
          ]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function ProgressBar({value, tone = 'gold'}: {value: number; tone?: 'gold' | 'dim'}) {
  return (
    <View style={styles.progressTrack}>
      <View
        style={[
          styles.progressFill,
          {width: `${Math.max(1.5, Math.min(100, value))}%`},
          tone === 'dim' && styles.progressFillDim,
        ]}
      />
    </View>
  );
}

export function SectionLabel({children}: {children: React.ReactNode}) {
  return <Text style={styles.sectionLabel}>{children}</Text>;
}

export function Toggle({
  value,
  onChange,
  label,
  help,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
  help?: string;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {help ? <Text style={styles.rowHelp}>{help}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{false: 'rgba(255,255,255,0.13)', true: 'rgba(201,169,97,0.42)'}}
        thumbColor={value ? colors.gold : '#5B6470'}
        ios_backgroundColor="rgba(255,255,255,0.13)"
      />
    </View>
  );
}

export function Stepper({
  label,
  value,
  onDecrease,
  onIncrease,
  decreaseDisabled,
  increaseDisabled,
}: {
  label: string;
  value: string;
  onDecrease: () => void;
  onIncrease: () => void;
  decreaseDisabled?: boolean;
  increaseDisabled?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} azalt`}
          onPress={onDecrease}
          disabled={decreaseDisabled}
          style={({pressed}) => [
            styles.stepButton,
            decreaseDisabled && styles.stepDisabled,
            pressed && styles.pressed,
          ]}>
          <Text style={styles.stepSign}>−</Text>
        </Pressable>
        <Text style={styles.stepValue}>{value}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} artır`}
          onPress={onIncrease}
          disabled={increaseDisabled}
          style={({pressed}) => [
            styles.stepButton,
            increaseDisabled && styles.stepDisabled,
            pressed && styles.pressed,
          ]}>
          <Text style={styles.stepSign}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: Array<{value: T; label: string}>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="radio"
            accessibilityState={{selected}}
            onPress={() => onChange(option.value)}
            style={({pressed}) => [
              styles.segmentItem,
              selected && styles.segmentSelected,
              pressed && styles.pressed,
            ]}>
            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function InfoRow({label, value}: {label: string; value: string}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: {
    alignItems: 'center',
  },
  brandGlyph: {
    width: 22,
    height: 34,
    alignItems: 'center',
    justifyContent: 'flex-start',
    marginBottom: space.sm,
  },
  glyphRing: {
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.gold,
    opacity: 0.9,
  },
  glyphStem: {
    width: 1,
    height: 12,
    backgroundColor: colors.gold,
    opacity: 0.9,
  },
  glyphBar: {
    position: 'absolute',
    bottom: 3,
    width: 20,
    height: 1,
    backgroundColor: colors.gold,
    opacity: 0.9,
  },
  brandTitle: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 26,
    letterSpacing: 10,
    marginLeft: 10,
  },
  brandTitleCompact: {
    fontSize: 17,
    letterSpacing: 6,
    marginLeft: 6,
  },
  brandTag: {
    marginTop: 6,
    color: colors.goldSoft,
    fontSize: 9,
    letterSpacing: 4,
  },
  rule: {
    height: 1,
    backgroundColor: colors.line,
    width: '100%',
  },
  button: {
    minHeight: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  buttonGold: {
    backgroundColor: colors.gold,
  },
  buttonGhost: {
    borderWidth: 1,
    borderColor: 'rgba(201,169,97,0.35)',
  },
  buttonQuiet: {
    paddingHorizontal: space.sm,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonText: {
    fontSize: 14,
    letterSpacing: 1.2,
    fontWeight: '600',
  },
  buttonTextGold: {
    color: '#0A0E16',
  },
  buttonTextGhost: {
    color: colors.gold,
  },
  progressTrack: {
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.gold,
    borderRadius: 2,
  },
  progressFillDim: {
    backgroundColor: colors.goldSoft,
  },
  sectionLabel: {
    color: colors.goldSoft,
    fontSize: 10,
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginBottom: space.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    paddingVertical: 6,
    gap: space.md,
  },
  rowText: {
    flex: 1,
  },
  rowLabel: {
    color: colors.ink,
    fontSize: 14,
  },
  rowHelp: {
    color: colors.inkFaint,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  rowValue: {
    color: colors.gold,
    fontSize: 13,
    letterSpacing: 1,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    paddingHorizontal: 3,
    height: 36,
  },
  stepButton: {
    width: 32,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  stepDisabled: {
    opacity: 0.35,
  },
  stepSign: {
    color: colors.gold,
    fontSize: 18,
    lineHeight: 20,
  },
  stepValue: {
    color: colors.ink,
    fontSize: 12.5,
    minWidth: 54,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  segment: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    padding: 3,
    gap: 2,
  },
  segmentItem: {
    paddingHorizontal: 13,
    height: 30,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentSelected: {
    backgroundColor: 'rgba(201,169,97,0.16)',
  },
  segmentText: {
    color: colors.inkFaint,
    fontSize: 12,
  },
  segmentTextSelected: {
    color: colors.gold,
  },
  pressed: {
    opacity: 0.7,
  },
});
