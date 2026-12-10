import React, {useEffect, useRef} from 'react';
import {Animated, Easing, StyleSheet, View} from 'react-native';
import {colors} from '../theme';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'loading';

type Props = {
  state: OrbState;
  size?: number;
};

const timing: Record<OrbState, number> = {
  idle: 5200,
  listening: 2600,
  thinking: 1700,
  speaking: 1100,
  loading: 3000,
};

export function Orb({state, size = 168}: Props) {
  const breath = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;
  const ripple = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    breath.stopAnimation();
    orbit.stopAnimation();
    ripple.stopAnimation();
    breath.setValue(0);
    orbit.setValue(0);
    ripple.setValue(0);

    const breathLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration: timing[state],
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration: timing[state],
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    const orbitLoop = Animated.loop(
      Animated.timing(orbit, {
        toValue: 1,
        duration: state === 'idle' ? 24000 : state === 'thinking' ? 7000 : 12000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    const rippleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(ripple, {
          toValue: 1,
          duration: state === 'speaking' ? 2200 : 3600,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(state === 'speaking' ? 120 : 500),
        Animated.timing(ripple, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );

    breathLoop.start();
    orbitLoop.start();
    if (state === 'speaking' || state === 'listening' || state === 'thinking') {
      rippleLoop.start();
    }

    return () => {
      breathLoop.stop();
      orbitLoop.stop();
      rippleLoop.stop();
    };
  }, [breath, orbit, ripple, state]);

  const coreScale = breath.interpolate({
    inputRange: [0, 1],
    outputRange: state === 'idle' ? [1, 1.045] : state === 'thinking' ? [0.985, 1.06] : [1, 1.08],
  });
  const haloOpacity = breath.interpolate({
    inputRange: [0, 1],
    outputRange: state === 'idle' ? [0.16, 0.28] : [0.24, 0.42],
  });
  const ringScale = breath.interpolate({
    inputRange: [0, 1],
    outputRange: [0.97, 1.1],
  });
  const ringOpacity = breath.interpolate({
    inputRange: [0, 1],
    outputRange: [0.16, 0.34],
  });
  const rippleScale = ripple.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.55],
  });
  const rippleOpacity = ripple.interpolate({
    inputRange: [0, 1],
    outputRange: [0.28, 0],
  });
  const rotation = orbit.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const rotationReverse = orbit.interpolate({
    inputRange: [0, 1],
    outputRange: ['360deg', '0deg'],
  });

  const core = size * 0.64;
  const outer = size;

  return (
    <View style={[styles.stage, {width: size * 1.55, height: size * 1.55}]}>
      <Animated.View
        style={[
          styles.halo,
          {
            width: size * 1.35,
            height: size * 1.35,
            borderRadius: (size * 1.35) / 2,
            opacity: haloOpacity,
            transform: [{scale: ringScale}],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ripple,
          {
            width: outer,
            height: outer,
            borderRadius: outer / 2,
            opacity: rippleOpacity,
            transform: [{scale: rippleScale}],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ring,
          {
            width: size * 1.16,
            height: size * 1.16,
            borderRadius: (size * 1.16) / 2,
            opacity: ringOpacity,
            transform: [{scale: ringScale}],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.orbit,
          {
            width: outer,
            height: outer,
            transform: [{rotate: rotation}],
          },
        ]}>
        <View style={styles.orbitDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.orbit,
          {
            width: size * 0.9,
            height: size * 0.9,
            transform: [{rotate: rotationReverse}],
          },
        ]}>
        <View style={[styles.orbitDot, styles.orbitDotSmall]} />
      </Animated.View>

      <Animated.View
        style={[
          styles.core,
          {
            width: core,
            height: core,
            borderRadius: core / 2,
            transform: [{scale: coreScale}],
          },
        ]}>
        <View
          style={[
            styles.coreGlow,
            {
              width: core * 0.78,
              height: core * 0.78,
              borderRadius: (core * 0.78) / 2,
            },
          ]}
        />
        <View style={styles.eyeLine} />
        <View style={styles.eyeDot} />
      </Animated.View>

      <View style={styles.horizon} pointerEvents="none" />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    backgroundColor: colors.gold,
  },
  ripple: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: colors.gold,
  },
  ring: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: colors.gold,
  },
  orbit: {
    position: 'absolute',
    alignItems: 'center',
  },
  orbitDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: -2,
    backgroundColor: colors.gold,
    opacity: 0.85,
  },
  orbitDotSmall: {
    width: 2.5,
    height: 2.5,
    borderRadius: 2,
    opacity: 0.45,
  },
  core: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A1424',
    borderWidth: 1,
    borderColor: 'rgba(201,169,97,0.42)',
    shadowColor: colors.gold,
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: {width: 0, height: 0},
    elevation: 12,
  },
  coreGlow: {
    position: 'absolute',
    backgroundColor: 'rgba(201,169,97,0.055)',
  },
  eyeLine: {
    width: 34,
    height: 1,
    backgroundColor: 'rgba(201,169,97,0.35)',
  },
  eyeDot: {
    position: 'absolute',
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.gold,
    opacity: 0.8,
  },
  horizon: {
    position: 'absolute',
    bottom: 8,
    width: '62%',
    height: 1,
    backgroundColor: 'rgba(201,169,97,0.12)',
  },
});
