import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, AppState } from 'react-native';
import { Clock, ShieldCheck } from 'lucide-react-native';
import { COLORS, SPACING, RADIUS, TYPOGRAPHY } from '../constants/theme';
import { fetchBackendClock, getServerNow } from '../services/clockService';

interface CountdownTimerProps {
  targetHourIST?: number;
  label?: string;
}

export const CountdownTimer: React.FC<CountdownTimerProps> = ({
  targetHourIST,
  label = '24H Settlement Payout Cycle',
}) => {
  const [timeLeft, setTimeLeft] = useState<{ hours: number; minutes: number; seconds: number } | null>(null);
  const [scheduleHour, setScheduleHour] = useState<number | null>(targetHourIST ?? null);
  const [scheduleMinute, setScheduleMinute] = useState<number>(0);

  useEffect(() => {
    let active = true;
    fetchBackendClock().then((state) => {
      if (!active || !state) return;
      if (targetHourIST === undefined && state.settlementHour !== null) {
        setScheduleHour(state.settlementHour);
        setScheduleMinute(state.settlementMinute ?? 0);
      }
    });
    return () => {
      active = false;
    };
  }, [targetHourIST]);

  useEffect(() => {
    if (scheduleHour === null) return;

    const updateCountdown = () => {
      const now = getServerNow();
      const target = new Date(now.getTime());
      target.setHours(scheduleHour, scheduleMinute, 0, 0);

      if (now.getTime() > target.getTime()) {
        target.setDate(target.getDate() + 1);
      }

      const diff = Math.max(0, target.getTime() - now.getTime());
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeLeft({ hours, minutes, seconds });
    };

    let interval: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (interval) clearInterval(interval);
      interval = null;
    };
    const start = () => {
      stop();
      updateCountdown();
      interval = setInterval(updateCountdown, 1000);
    };
    // No ticking while the app is backgrounded; resync immediately on return.
    if (AppState.currentState === 'active') start();
    else updateCountdown();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') start();
      else stop();
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [scheduleHour, scheduleMinute]);

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Clock size={13} color={COLORS.slate500} />
          <Text style={styles.labelText}>{label.toUpperCase()}</Text>
        </View>
        <View style={styles.statusPill}>
          <ShieldCheck size={11} color={COLORS.success} />
          <Text style={styles.statusPillText}>Automated Ledger</Text>
        </View>
      </View>

      <View style={styles.timerRow}>
        <View style={styles.timeBox}>
          <Text style={styles.timeVal}>{timeLeft ? pad(timeLeft.hours) : '--'}</Text>
          <Text style={styles.timeUnit}>HOURS</Text>
        </View>
        <Text style={styles.colon}>:</Text>
        <View style={styles.timeBox}>
          <Text style={styles.timeVal}>{timeLeft ? pad(timeLeft.minutes) : '--'}</Text>
          <Text style={styles.timeUnit}>MINS</Text>
        </View>
        <Text style={styles.colon}>:</Text>
        <View style={styles.timeBox}>
          <Text style={styles.timeVal}>{timeLeft ? pad(timeLeft.seconds) : '--'}</Text>
          <Text style={styles.timeUnit}>SECS</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.slate900,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  labelText: {
    ...TYPOGRAPHY.xs,
    fontWeight: '800',
    color: COLORS.slate400,
    letterSpacing: 0.5,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    gap: 3,
  },
  statusPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.success,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  timeBox: {
    backgroundColor: COLORS.slate800,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    alignItems: 'center',
    minWidth: 58,
  },
  timeVal: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.white,
    fontFamily: 'monospace',
  },
  timeUnit: {
    fontSize: 8,
    fontWeight: '800',
    color: COLORS.slate400,
    marginTop: 1,
  },
  colon: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.slate500,
  },
});

export default CountdownTimer;
