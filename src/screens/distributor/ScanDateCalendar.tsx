import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';

const IST_OFFSET_MS = 330 * 60 * 1000;
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function getScanDay(timestamp: string | number = Date.now()) {
  const time = new Date(timestamp).getTime();
  return Number.isFinite(time) ? new Date(time + IST_OFFSET_MS).toISOString().slice(0, 10) : '';
}

export function formatScanDay(day: string) {
  return new Date(day).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

interface Props {
  selectedDay: string;
  today: string;
  onSelect: (day: string) => void;
  onClose: () => void;
}

export default function ScanDateCalendar({ selectedDay, today, onSelect, onClose }: Props) {
  const [month, setMonth] = useState(() => new Date(selectedDay.slice(0, 7) + '-01'));
  const year = month.getUTCFullYear();
  const monthIndex = month.getUTCMonth();
  const yearMonth = month.toISOString().slice(0, 7);
  const firstWeekday = month.getUTCDay();
  const dayCount = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const canAdvance = yearMonth < today.slice(0, 7);

  const moveMonth = (amount: number) => setMonth(new Date(Date.UTC(year, monthIndex + amount, 1)));

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityElementsHidden importantForAccessibility="no" />
        <View style={styles.card} accessibilityViewIsModal>
          <View style={styles.row}>
            <Text accessibilityRole="header" style={styles.title}>Scan date</Text>
            <Pressable style={styles.iconButton} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close calendar">
              <X size={20} color="#475569" />
            </Pressable>
          </View>
          <View style={styles.row}>
            <Pressable style={styles.iconButton} onPress={() => moveMonth(-1)} accessibilityRole="button" accessibilityLabel="Previous month">
              <ChevronLeft size={20} color="#0F172A" />
            </Pressable>
            <Text accessibilityLiveRegion="polite" style={styles.month}>
              {month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
            </Text>
            <Pressable style={styles.iconButton} onPress={() => moveMonth(1)} disabled={!canAdvance} accessibilityRole="button" accessibilityLabel="Next month">
              <ChevronRight size={20} color={canAdvance ? '#0F172A' : '#CBD5E1'} />
            </Pressable>
          </View>
          <View style={styles.grid}>
            {WEEKDAYS.map((day) => (
              <View key={day} style={styles.cell}><Text style={styles.weekday}>{day}</Text></View>
            ))}
            {Array.from({ length: firstWeekday + dayCount }, (_, index) => {
              const dayOfMonth = index - firstWeekday + 1;
              if (dayOfMonth < 1) return <View key={index} style={styles.cell} />;
              const day = yearMonth + '-' + String(dayOfMonth).padStart(2, '0');
              const selected = day === selectedDay;
              const disabled = day > today;

              return (
                <View key={day} style={styles.cell}>
                  <Pressable
                    style={[styles.dayButton, selected && styles.selected]}
                    onPress={() => onSelect(day)}
                    disabled={disabled}
                    accessibilityRole="button"
                    accessibilityLabel={formatScanDay(day)}
                    accessibilityState={{ selected, disabled }}
                  >
                    <Text style={[styles.day, selected && styles.selectedText, disabled && styles.disabledText]}>
                      {dayOfMonth}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
          <Pressable style={styles.todayButton} onPress={() => onSelect(today)} accessibilityRole="button">
            <Text style={styles.todayText}>Today</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 22,
    padding: 14,
    backgroundColor: '#FFFFFF',
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: '#0F172A', fontSize: 18, fontWeight: '700' },
  month: { color: '#0F172A', fontSize: 15, fontWeight: '600' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.285%', height: 44, alignItems: 'center', justifyContent: 'center' },
  weekday: { color: '#64748B', fontSize: 12, fontWeight: '600' },
  dayButton: { width: '100%', height: '100%', borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  day: { color: '#0F172A', fontSize: 14, fontWeight: '500' },
  selected: { backgroundColor: '#0F172A' },
  selectedText: { color: '#FFFFFF', fontWeight: '700' },
  disabledText: { color: '#94A3B8' },
  todayButton: { minHeight: 44, marginTop: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5F9', borderRadius: 12 },
  todayText: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
});
