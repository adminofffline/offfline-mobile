import React, { useState } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet, StyleProp, ViewStyle, TextStyle, TextInputProps } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { COLORS, RADIUS } from '../constants/theme';

type Props = Omit<TextInputProps, 'secureTextEntry' | 'style'> & {
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

/** Password box with an eye button to show / hide what was typed. */
export function PasswordInput({ containerStyle, inputStyle, ...props }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={[styles.wrap, containerStyle]}>
      <TextInput
        {...props}
        style={[styles.input, inputStyle]}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        placeholderTextColor={props.placeholderTextColor ?? COLORS.slate400}
      />
      <TouchableOpacity
        style={styles.eye}
        onPress={() => setVisible((v) => !v)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityRole="button"
        accessibilityLabel={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff size={20} color={COLORS.slate500} /> : <Eye size={20} color={COLORS.slate500} />}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: RADIUS.md,
  },
  input: { flex: 1, padding: 14, fontSize: 15, color: COLORS.slate900 },
  eye: { paddingHorizontal: 14, paddingVertical: 12 },
});
