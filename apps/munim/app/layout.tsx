import type { Metadata, Viewport } from 'next';
import './fonts.css';
import './globals.css';
import { ErrorWatch } from '@/ui/ErrorWatch';
import { TestSwitches } from '@/ui/TestSwitches';
import { AskTap } from '@/ui/AskTap';
import { AddTap } from '@/ui/AddTap';
import { LinkNav } from '@/ui/LinkNav';
import { EARLY, THEME } from '@/lib/firstPaint';

export const metadata: Metadata = {
  title: 'Munim', description: 'Your personal CFO: a daily money check-in, your spends and your investments, explained.',
  // home-screen install (D-060): iPhone needs these; Android reads app/manifest.ts
  appleWebApp: { capable: true, title: 'Munim', statusBarStyle: 'default' },
  icons: { icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: [{ url: '/icons/apple-icon.png', sizes: '180x180' }] },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0F5E58' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: EARLY }} />
      </head>
      {/* the script below sets the theme class before React starts, so the two can differ here */}
      <body className="t-light" suppressHydrationWarning><script dangerouslySetInnerHTML={{ __html: THEME }} /><ErrorWatch /><TestSwitches /><AskTap /><AddTap /><LinkNav />{children}</body>
    </html>
  );
}
