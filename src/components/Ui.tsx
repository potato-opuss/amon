import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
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
});
