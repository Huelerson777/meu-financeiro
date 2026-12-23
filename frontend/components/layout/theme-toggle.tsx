'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { revealTheme } from '@/utils/theme-reveal';

export function ThemeToggle() {
  // resolvedTheme: com "Automático", `theme` é 'system' e o primeiro toque não
  // mudaria nada para quem já está no escuro.
  const { resolvedTheme: theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) return <div className="h-10 w-10" />;

  return (
    <Button
      variant="ghost"
      size="icon"
      className="rounded-full hover:bg-foreground/[0.05]"
      aria-label="Alternar tema"
      onClick={(e) => revealTheme(() => setTheme(theme === 'dark' ? 'light' : 'dark'), e.currentTarget)}
    >
      {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </Button>
  );
}
