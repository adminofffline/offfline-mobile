import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextStyle,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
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

/** Area / Locality text box that suggests matching backend areas as you type. */
export function AreaAutocompleteInput({
  value,
  onChangeText,
  onSelect,
  placeholder = 'Enter area / locality',
  containerStyle,
  inputStyle,
}: Props) {
  const [options, setOptions] = useState<LocalityOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [focused, setFocused] = useState(false);
  const [justPicked, setJustPicked] = useState(false);

  const loadLocalities = useCallback((isMounted?: () => boolean) => {
    setLoading(true);
    setLoadError(false);
    fetchAllLocalities()
      .then((list) => {
        if (isMounted && !isMounted()) return;
        setOptions(list);
      })
      .catch(() => {
        if (isMounted && !isMounted()) return;
        setOptions([]);
        setLoadError(true);
      })
      .finally(() => {
        if (isMounted && !isMounted()) return;
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    let alive = true;
    loadLocalities(() => alive);
    return () => {
      alive = false;
    };
  }, [loadLocalities]);

  const suggestions = useMemo(() => filterLocalities(options, value), [options, value]);
  const exactMatch = suggestions.length === 1 && suggestions[0].locality.toLowerCase() === value.trim().toLowerCase();
  const hasQuery = value.trim().length > 0;
  const showDropdown = focused && !justPicked && !exactMatch && (suggestions.length > 0 || (hasQuery && (loading || loadError || options.length === 0)));

  return (
    <View style={containerStyle}>
      <TextInput
        style={[styles.input, inputStyle]}
        value={value}
        placeholder={placeholder}
        placeholderTextColor={COLORS.slate400}
        autoCapitalize="words"
        autoCorrect={false}
        onFocus={() => {
          setFocused(true);
          if (loadError) loadLocalities();
        }}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        onChangeText={(t) => {
          setJustPicked(false);
          onChangeText(t);
        }}
      />
      {showDropdown && (
        <View style={styles.list}>
          {loading ? (
            <View style={styles.stateRow}>
              <ActivityIndicator size="small" color={COLORS.slate500} />
              <Text style={styles.stateText}>Loading areas…</Text>
            </View>
          ) : loadError ? (
            <TouchableOpacity style={styles.stateRow} onPress={() => loadLocalities()}>
              <Text style={styles.stateText}>Could not load areas. Tap to retry.</Text>
            </TouchableOpacity>
          ) : suggestions.length === 0 ? (
            <View style={styles.stateRow}>
              <Text style={styles.stateText}>No matching areas found</Text>
            </View>
          ) : (
            suggestions.map((o, i) => (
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
            ))
          )}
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
  stateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  stateText: { fontSize: 13, color: COLORS.slate500 },
});
