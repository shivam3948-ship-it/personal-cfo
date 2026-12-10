'use client';
import { useEffect, useState } from 'react';
import Invest from '@/screens/Invest';
import { Screen } from '@/ui/Screen';
import { withMyCasInvest } from '@/lib/local/patch';

export default function Page() {
  // /invest#cover opens the cover sheet: Today's Insurance button lands here when the sample family's policies exist
  const [open, setOpen] = useState<'none' | 'cover'>('none');
  useEffect(() => { if (location.hash === '#cover') setOpen('cover'); }, []);
  return <Screen C={Invest} view="invest" patch={withMyCasInvest} props={{ open }} />;
}
