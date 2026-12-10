import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors, fonts, space} from '../theme';
import {ChatIcon, GearIcon, OrbIcon} from './Icons';

export type TabKey = 'amon' | 'chat' | 'settings';

type Props = {
  active: TabKey;
  onChange: (tab: TabKey) => void;
};

const tabs: Array<{
  key: TabKey;
  label: string;
  Icon: typeof OrbIcon;
}> = [
  {key: 'amon', label: 'Amon', Icon: OrbIcon},
  {key: 'chat', label: 'Sohbet', Icon: ChatIcon},
  {key: 'settings', label: 'Ayarlar', Icon: GearIcon},
];

export function TabBar({active, onChange}: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, {paddingBottom: Math.max(insets.bottom, 8)}]}>
      {tabs.map(({key, label, Icon}) => {
        const selected = active === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{selected}}
            accessibilityLabel={label}
            onPress={() => onChange(key)}
            style={({pressed}) => [styles.item, pressed && styles.pressed]}>
            <View style={styles.iconSlot}>
              <Icon size={22} color={selected ? colors.gold : colors.inkFaint} />
              {selected && <View style={styles.marker} />}
            </View>
            <Text style={[styles.label, selected && styles.labelActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: '#070B14',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.055)',
    paddingTop: 9,
    paddingHorizontal: space.sm,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 26,
  },
  marker: {
    position: 'absolute',
    bottom: -1,
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.gold,
  },
  label: {
    color: colors.inkFaint,
    fontSize: 10,
    letterSpacing: 1.2,
    fontFamily: fonts.body,
  },
  labelActive: {
    color: colors.goldSoft,
  },
  pressed: {
    opacity: 0.7,
  },
});
