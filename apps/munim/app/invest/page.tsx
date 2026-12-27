'use client';
import { useEffect, useState } from 'react';
import Invest from '@/screens/Invest';
import { Screen } from '@/ui/Screen';
import { withMyCasInvest } from '@/lib/local/patch';
import { loadGoals, removeGoal, type SavedGoals } from '@/lib/local/goals';
import { addToCalendar, useCalendarWay } from '@/ui/ActionCards';
import { getProfile } from '@/lib/local/profile';

export default function Page() {
  // /invest#cover opens the cover sheet: Today's Insurance button lands here when the sample family's policies exist
  const [open, setOpen] = useState<'none' | 'cover' | 'goals'>('none');
  useEffect(() => { if (location.hash === '#cover') setOpen('cover'); }, []);
  const calendar = useCalendarWay();
  // goals saved in Ask (D-121): yours on your data, the sample family's on theirs
  const [goals, setGoals] = useState<SavedGoals | null>(null);
  const mine = () => getProfile()?.start === 'mine';
  // /invest#goals (Today's Goals button, D-141) opens the list, only when there is one
  useEffect(() => { void loadGoals(mine()).then((g) => { setGoals(g); if (location.hash === '#goals' && g.list.length) setOpen('goals'); }); }, []);
  const onRemoveGoal = async (id: string) => { await removeGoal(mine(), id); setGoals(await loadGoals(mine())); };
  return <Screen C={Invest} view="invest" patch={withMyCasInvest} props={{ open, goals, onRemoveGoal, onCalendar: addToCalendar, calendar }} />;
}
