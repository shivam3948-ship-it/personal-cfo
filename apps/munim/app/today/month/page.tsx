'use client';
import { useEffect, useState } from 'react';
import MonthClose from '@/screens/MonthClose';
import { Screen } from '@/ui/Screen';
import { loadGoals, type SavedGoals } from '@/lib/local/goals';

export default function Page() {
  // this screen is the sample family's only, so it reads their goals, never yours; the Goals step then doesn't say "No goal yet" to someone who has set one
  const [goals, setGoals] = useState<SavedGoals | null>(null);
  useEffect(() => { void loadGoals(false).then(setGoals).catch(() => {}); }, []);
  // /today/month#subscriptions opens at the Subscriptions step: the Sunday call's "Review my subscriptions" lands here
  const [start, setStart] = useState<'first' | 'subs' | null>(null);
  useEffect(() => { setStart(location.hash === '#subscriptions' ? 'subs' : 'first'); }, []);
  return start ? <Screen C={MonthClose} props={{ goals, start }} sample /> : null;
}
