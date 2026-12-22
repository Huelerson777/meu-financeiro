import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Figtree } from 'next/font/google';
import { Toaster } from 'sonner';
import { ThemeProvider } from '@/components/layout/theme-provider';
import { ConfirmHost } from '@/components/layout/confirm-host';
import { DevToolsGuard } from '@/components/layout/devtools-guard';
import { MotionSync } from '@/components/layout/motion-sync';
import { motionBootScript } from '@/components/layout/motion-boot';
import { QueryProvider } from '@/providers/query-provider';
import './globals.css';

const display = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-display' });
const body = Figtree({ subsets: ['latin'], variable: '--font-body' });

export const metadata: Metadata = {
  title: 'PouPay',
  description: 'Controle suas contas, cartões, investimentos e metas em um só lugar.',
  applicationName: 'PouPay',
  appleWebApp: { capable: true, title: 'PouPay', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8f6f1' },
    { media: '(prefers-color-scheme: dark)', color: '#0c1512' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html data-scroll-behavior="smooth" lang="pt-BR" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        {/* aplica "animações pausadas" antes do primeiro desenho (ver motion-boot.ts) */}
        <script dangerouslySetInnerHTML={{ __html: motionBootScript }} />
      </head>
      <body className="font-sans">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <DevToolsGuard />
          <MotionSync />
          <QueryProvider>
            {children}
            <ConfirmHost />
            <Toaster richColors position="top-center" toastOptions={{ className: 'font-sans' }} />
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
