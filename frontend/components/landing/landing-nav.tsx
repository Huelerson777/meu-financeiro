'use client';

import Link from 'next/link';
import {
  Box,
  ChevronDown,
  CreditCard,
  HelpCircle,
  Menu,
  MessageCircle,
  PieChart,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { BrandMark } from '@/components/layout/brand-mark';
import { FloatingMenu, MenuItem } from '@/components/ui/floating-menu';
import { cn } from '@/utils/cn';

const features = [
  { icon: MessageCircle, title: 'Lançamento por conversa', description: 'WhatsApp, foto do cupom ou Claude', href: '#recursos' },
  { icon: CreditCard, title: 'Cartões e faturas', description: 'Parcelas e fechamento no dia certo', href: '#fatura' },
  { icon: PieChart, title: 'Categorias', description: 'Pra onde seu dinheiro vai', href: '#categorias' },
  { icon: Sparkles, title: 'Assistente', description: 'Pergunte e lance conversando', href: '#assistente' },
];

const linkCls =
  'flex items-center gap-1 rounded-full px-3 py-2 text-sm text-muted-foreground transition-theme hover:text-foreground aria-expanded:text-foreground';

export function LandingNav() {
  return (
    <header className="sticky top-3 z-40 px-3 sm:top-4 sm:px-6">
      <nav
        aria-label="Navegação da página"
        className="mx-auto flex max-w-5xl items-center justify-between gap-3 rounded-full border border-border/70 bg-card/80 py-2 pl-4 pr-2 shadow-soft backdrop-blur-md"
      >
        <Link href="/" className="flex items-center gap-2">
          <BrandMark className="h-7 w-7" />
          <span className="font-display text-lg font-bold tracking-tight">PouPay</span>
        </Link>

        <div className="flex items-center gap-1 sm:gap-2">
          <div className="hidden items-center md:flex">
            <FloatingMenu
              openOnHover
              align="center"
              panelClassName="w-[34rem]"
              renderTrigger={(p, open) => (
                <button type="button" {...p} className={linkCls}>
                  Recursos
                  <ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-300', open && 'rotate-180')} />
                </button>
              )}
            >
              {(close) => (
                <div className="grid grid-cols-[1fr_11rem] gap-2">
                  <div className="flex flex-col">
                    {features.map((f) => (
                      <MenuItem key={f.title} {...f} onSelect={close} />
                    ))}
                  </div>
                  <a
                    role="menuitem"
                    href="#explorar"
                    onClick={close}
                    className="group relative flex flex-col justify-end overflow-hidden rounded-xl bg-[hsl(163_72%_17%)] p-4 text-[hsl(42_45%_97%)] outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  >
                    <span
                      aria-hidden
                      className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[radial-gradient(circle,hsl(158_58%_52%/0.45),transparent_65%)] transition-transform duration-500 group-hover:scale-125"
                    />
                    <Box className="relative mb-auto h-6 w-6 text-[hsl(158_58%_60%)] transition-transform duration-500 group-hover:rotate-12" />
                    <span className="relative mt-8 font-display text-base font-bold leading-tight">Explore em 3D</span>
                    <span className="relative mt-1 text-xs text-[hsl(42_45%_97%)]/70">Gire o cofrinho, vire o cartão</span>
                  </a>
                </div>
              )}
            </FloatingMenu>
            <a href="#explorar" className={linkCls}>
              Em 3D
            </a>
            <a href="#seguranca" className={linkCls}>
              Segurança
            </a>
            <a href="#duvidas" className={linkCls}>
              Dúvidas
            </a>
          </div>

          <Link href="/login" className="hidden rounded-full px-3 py-2 text-sm font-semibold transition-theme hover:bg-muted sm:block sm:px-4">
            Entrar
          </Link>
          <Link
            href="/register"
            className="rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background transition-theme hover:opacity-90"
          >
            Criar conta
          </Link>

          {/* celular: tudo num menu suspenso */}
          <FloatingMenu
            align="end"
            className="md:hidden"
            panelClassName="w-[min(20rem,calc(100vw-1.5rem))]"
            renderTrigger={(p, open) => (
              <button
                type="button"
                {...p}
                aria-label={open ? 'Fechar menu' : 'Abrir menu'}
                className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-theme hover:bg-muted hover:text-foreground"
              >
                {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            )}
          >
            {(close) => (
              <div className="flex flex-col">
                {features.map((f) => (
                  <MenuItem key={f.title} {...f} onSelect={close} />
                ))}
                <MenuItem icon={Box} title="Explore em 3D" description="Gire o cofrinho, vire o cartão" href="#explorar" onSelect={close} />
                <MenuItem icon={ShieldCheck} title="Segurança" href="#seguranca" onSelect={close} />
                <MenuItem icon={HelpCircle} title="Dúvidas" href="#duvidas" onSelect={close} />
                <div className="mt-2 border-t border-border/60 px-1 pt-3">
                  <Link
                    href="/login"
                    onClick={close}
                    className="flex h-10 items-center justify-center rounded-full border border-border text-sm font-semibold transition-theme hover:bg-muted"
                  >
                    Entrar
                  </Link>
                </div>
              </div>
            )}
          </FloatingMenu>
        </div>
      </nav>
    </header>
  );
}
