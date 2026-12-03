import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, StyleProp, ViewStyle, TextStyle } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { COLORS, RADIUS } from '../constants/theme';
import { fetchAllLocalities, filterLocalities, LocalityOption } from '../api/pincode';

interface Props {
  value: string;
  /** Called on every keystroke (typed text, not a picked suggestion). */
  onChangeText: (text: string) => void;
  /** Called when a suggestion is tapped; use it to fill the pincode too. */
  onSelect: (option: LocalityOption) => void;
  placeholder?: string;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

/** Area / Locality text box that suggests matching Chennai areas as you type. */
export function AreaAutocompleteInput({ value, onChangeText, onSelect, placeholder = 'e.g. Anna Nagar', containerStyle, inputStyle }: Props) {
  const [options, setOptions] = useState<LocalityOption[]>([]);
  const [focused, setFocused] = useState(false);
  const [justPicked, setJustPicked] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchAllLocalities().then((list) => alive && setOptions(list));
    return () => {
      alive = false;
    };
  }, []);

  const suggestions = useMemo(() => filterLocalities(options, value), [options, value]);
  const exactMatch = suggestions.length === 1 && suggestions[0].locality.toLowerCase() === value.trim().toLowerCase();
  const showList = focused && !justPicked && suggestions.length > 0 && !exactMatch;

  return (
    <View style={containerStyle}>
      <TextInput
        style={[styles.input, inputStyle]}
        value={value}
        placeholder={placeholder}
        placeholderTextColor={COLORS.slate400}
        autoCapitalize="words"
        autoCorrect={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        onChangeText={(t) => {
          setJustPicked(false);
          onChangeText(t);
        }}
      />
      {showList && (
        <View style={styles.list}>
          {suggestions.map((o, i) => (
            <TouchableOpacity
              key={`${o.locality}-${o.pincode}`}
              style={[styles.item, i === suggestions.length - 1 && styles.itemLast]}
              onPress={() => {
                setJustPicked(true);
                onSelect(o);
              }}
            >
              <MapPin size={14} color={COLORS.slate500} />
              <Text style={styles.itemText} numberOfLines={1}>
                {o.locality}
              </Text>
              <Text style={styles.itemPin}>{o.pincode}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: RADIUS.md,
    padding: 14,
    fontSize: 15,
    color: COLORS.slate900,
  },
  list: {
    marginTop: 4,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate200,
  },
  itemLast: { borderBottomWidth: 0 },
  itemText: { flex: 1, fontSize: 15, color: COLORS.slate900 },
  itemPin: { fontSize: 13, color: COLORS.slate500, fontVariant: ['tabular-nums'] },
});
