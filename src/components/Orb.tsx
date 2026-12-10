import React, {useEffect, useRef} from 'react';
import {Animated, Easing, StyleSheet, View} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import {colors} from '../theme';

export type OrbState = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking';

type Props = {
  state: OrbState;
  size?: number;
  level?: number;
};

const breathDuration: Record<OrbState, number> = {
  idle: 5600,
  listening: 2400,
  transcribing: 1500,
  thinking: 2200,
  speaking: 1200,
};

const stateStyle: Record<
  OrbState,
  {rim: string; glow: number; tint: number; highlight: number}
> = {
  idle: {
    rim: 'rgba(201,169,97,0.16)',
    glow: 0.16,
    tint: 0.05,
    highlight: 0.09,
  },
  listening: {
    rim: 'rgba(201,169,97,0.5)',
    glow: 0.4,
    tint: 0.16,
    highlight: 0.14,
  },
  transcribing: {
    rim: 'rgba(201,169,97,0.34)',
    glow: 0.28,
    tint: 0.1,
    highlight: 0.11,
  },
  thinking: {
    rim: 'rgba(201,169,97,0.28)',
    glow: 0.24,
    tint: 0.09,
    highlight: 0.1,
  },
  speaking: {
    rim: 'rgba(201,169,97,0.44)',
    glow: 0.36,
    tint: 0.15,
    highlight: 0.16,
  },
};

export function Orb({state, size = 236, level = 0}: Props) {
  const breath = useRef(new Animated.Value(0)).current;
  const amp = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    breath.stopAnimation();
    breath.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration: breathDuration[state],
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration: breathDuration[state],
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breath, state]);

  useEffect(() => {
    Animated.timing(amp, {
      toValue: Math.max(0, Math.min(1, level)),
      duration: 140,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [amp, level]);

  const palette = stateStyle[state];
  const breathScale = breath.interpolate({
    inputRange: [0, 1],
    outputRange: state === 'idle' ? [1, 1.035] : [0.985, 1.055],
  });
  const ampScale = amp.interpolate({inputRange: [0, 1], outputRange: [1, 1.07]});
  const scale = Animated.add(breathScale, Animated.subtract(ampScale, 1));

  const glowOpacity = breath.interpolate({
    inputRange: [0, 1],
    outputRange: [palette.glow * 0.72, palette.glow],
  });
  const rimOpacity = breath.interpolate({
    inputRange: [0, 1],
    outputRange: [0.7, 1],
  });
  const highlightOpacity = breath.interpolate({
    inputRange: [0, 1],
    outputRange: [palette.highlight * 0.8, palette.highlight],
  });
  const tintOpacity = breath.interpolate({
    inputRange: [0, 1],
    outputRange: [palette.tint * 0.7, palette.tint],
  });

  const wrapSize = size * 1.34;
  const inset = (wrapSize - size) / 2;
  const layer = {position: 'absolute' as const, top: inset, left: inset};
  const inner = {width: size, height: size};

  return (
    <View style={[styles.wrap, {width: wrapSize, height: wrapSize}]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {opacity: glowOpacity, transform: [{scale}]},
        ]}>
        <Svg width="100%" height="100%" viewBox="0 0 240 240">
          <Defs>
            <RadialGradient id="amonGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={colors.gold} stopOpacity="0.5" />
              <Stop offset="42%" stopColor={colors.gold} stopOpacity="0.14" />
              <Stop offset="100%" stopColor={colors.gold} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="120" cy="120" r="118" fill="url(#amonGlow)" />
        </Svg>
      </Animated.View>

      <Animated.View style={[inner, {transform: [{scale}]}]}>
        <Svg width={size} height={size} viewBox="0 0 240 240">
          <Defs>
            <RadialGradient
              id="amonSphere"
              cx="40%"
              cy="34%"
              r="86%"
              fx="34%"
              fy="28%">
              <Stop offset="0%" stopColor="#38557A" />
              <Stop offset="26%" stopColor="#1B314E" />
              <Stop offset="56%" stopColor="#0C1929" />
              <Stop offset="82%" stopColor="#050B15" />
              <Stop offset="100%" stopColor="#02050A" />
            </RadialGradient>
            <RadialGradient id="amonShade" cx="72%" cy="76%" r="78%">
              <Stop offset="0%" stopColor="#000000" stopOpacity="0" />
              <Stop offset="58%" stopColor="#000000" stopOpacity="0.05" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0.62" />
            </RadialGradient>
          </Defs>

          <Circle cx="120" cy="120" r="92" fill="url(#amonSphere)" />
          <Circle cx="120" cy="120" r="92" fill="url(#amonShade)" />
          <Ellipse
            cx="96"
            cy="82"
            rx="34"
            ry="20"
            fill="#FFFFFF"
            opacity="0.07"
            transform="rotate(-28 96 82)"
          />
        </Svg>
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[layer, inner, {opacity: rimOpacity}]}>
        <Svg width={size} height={size} viewBox="0 0 240 240">
          <Circle
            cx="120"
            cy="120"
            r="92"
            fill="none"
            stroke={palette.rim}
            strokeWidth="1"
          />
        </Svg>
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[layer, inner, {opacity: tintOpacity}]}>
        <Svg width={size} height={size} viewBox="0 0 240 240">
          <Defs>
            <RadialGradient id="amonInner" cx="36%" cy="30%" r="64%">
              <Stop offset="0%" stopColor="#E8D5A8" stopOpacity="0.9" />
              <Stop offset="60%" stopColor={colors.gold} stopOpacity="0.2" />
              <Stop offset="100%" stopColor={colors.gold} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="120" cy="120" r="92" fill="url(#amonInner)" />
        </Svg>
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[layer, inner, {opacity: highlightOpacity}]}>
        <Svg width={size} height={size} viewBox="0 0 240 240">
          <Ellipse
            cx="96"
            cy="81"
            rx="33"
            ry="18"
            fill="#EADFC6"
            transform="rotate(-30 96 81)"
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
