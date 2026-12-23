'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Landmark,
  ArrowLeftRight,
  CalendarDays,
  TrendingUp,
  Target,
  Settings,
  FileBarChart,
  Repeat,
  LineChart,
  PiggyBank,
  ScrollText,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  MessageSquareWarning,
  Link2,
  CreditCard,
  Compass,
  BarChart3,
  UserCog,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { BrandMark } from './brand-mark';
import { SideFlyout } from './side-flyout';
import { useMobileNavStore } from '@/stores/mobile-nav-store';
import { usePresence } from '@/hooks/use-presence';
import { useSidebarStore } from '@/stores/sidebar-store';
import { useAuthStore } from '@/stores/auth-store';

// Agrupado por intenção de uso em vez de uma lista corrida de 12 itens:
// o que se olha todo dia, o que se planeja, o que se analisa e a conta.
type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  description?: string;
};
type NavGroup = { label: string | null; icon?: LucideIcon; hint?: string; items: NavItem[] };

const navGroups: NavGroup[] = [
  {
    label: null,
    items: [
      { href: '/dashboard', label: 'Início', icon: LayoutDashboard },
      { href: '/transactions', label: 'Transações', icon: ArrowLeftRight },
      { href: '/accounts', label: 'Contas', icon: Landmark },
      { href: '/cards', label: 'Cartões', icon: CreditCard },
      { href: '/recurring-bills', label: 'Recorrentes', icon: Repeat },
    ],
  },
  {
    label: 'Planejar',
    icon: Compass,
    hint: 'O que vem pela frente',
    items: [
      { href: '/calendar', label: 'Calendário', icon: CalendarDays, description: 'O mês dia a dia, com o que vence' },
      { href: '/budgets', label: 'Orçamento', icon: PiggyBank, description: 'Limite por categoria e alertas' },
      { href: '/goals', label: 'Metas', icon: Target, description: 'Viagem, reserva, sonhos' },
      { href: '/investments', label: 'Investimentos', icon: TrendingUp, description: 'Aplicações e rendimento' },
      { href: '/projection', label: 'Projeção', icon: LineChart, description: 'Quanto vai sobrar nos próximos meses' },
    ],
  },
  {
    label: 'Analisar',
    icon: BarChart3,
    hint: 'Pra onde o dinheiro foi',
    items: [
      { href: '/reports', label: 'Fluxo de Caixa', icon: FileBarChart, description: 'Entradas e saídas mês a mês' },
      { href: '/summary', label: 'Resumo do mês', icon: ScrollText, description: 'O mês contado em poucas linhas' },
    ],
  },
  {
    label: 'Conta',
    icon: UserCog,
    hint: 'Conexões e preferências',
    items: [
      { href: '/open-finance', label: 'Open Finance', icon: Link2, description: 'Conecte seus bancos' },
      { href: '/settings', label: 'Configurações', icon: Settings, description: 'Perfil, WhatsApp e preferências' },
    ],
  },
];

const adminNavItem: NavItem = { href: '/feedback', label: 'Feedbacks', icon: MessageSquareWarning, description: 'Mensagens dos usuários' };


/** Grupo do menu lateral (desktop) como menu suspenso que abre pro lado. */
function GroupFlyout({ group, collapsed, pathname }: { group: NavGroup; collapsed?: boolean; pathname: string }) {
  const GroupIcon = group.icon ?? Compass;
  const current = group.items.find((i) => i.href === pathname);
  return (
    <SideFlyout
      renderTrigger={(p, open) => (
        <button
          type="button"
          {...p}
          title={collapsed ? group.label ?? undefined : undefined}
          className={cn(
            'group relative flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-muted-foreground transition-theme hover:bg-foreground/[0.04] hover:text-foreground',
            collapsed && 'justify-center px-0',
            (open || current) && 'text-foreground',
            current && 'bg-gradient-to-r from-primary/20 to-primary/[0.03] text-primary hover:text-primary',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-primary shadow-[0_0_10px_1px_hsl(var(--primary)/0.7)] transition-transform duration-200',
              current ? 'scale-y-100' : 'scale-y-0',
            )}
          />
          <GroupIcon className="h-[18px] w-[18px] shrink-0" />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{group.label}</span>
                <span className="block truncate text-xs font-normal text-muted-foreground">{current ? current.label : group.hint}</span>
              </span>
              <ChevronRight className={cn('h-4 w-4 shrink-0 transition-transform duration-300', open && 'translate-x-0.5 text-primary')} />
            </>
          )}
        </button>
      )}
    >
      {(close) => (
        <div>
          <p className="flex items-center gap-2 px-2.5 pb-2 pt-1.5 font-display text-sm font-bold">
            <GroupIcon className="h-4 w-4 text-primary" /> {group.label}
            <span className="font-sans text-xs font-normal text-muted-foreground">· {group.hint}</span>
          </p>
          {group.items.map(({ href, label, icon: Icon, description }) => {
            const active = href === pathname;
            return (
              <Link
                key={href}
                href={href}
                role="menuitem"
                onClick={close}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group/item flex items-center gap-3 rounded-xl px-2.5 py-2 outline-none transition-theme hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:ring-primary/40',
                  active && 'bg-primary/10',
                )}
              >
                <span
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover/item:-translate-y-0.5 group-hover/item:rotate-[-5deg]',
                    active ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary',
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className={cn('block text-sm font-semibold', active ? 'text-primary' : 'text-foreground')}>{label}</span>
                  {description && <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{description}</span>}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </SideFlyout>
  );
}

function NavLinks({ onNavigate, collapsed }: { onNavigate?: () => void; collapsed?: boolean }) {
  const pathname = usePathname();
  const isAdmin = useAuthStore((s) => s.user?.role === 'ADMIN');
  const groups: NavGroup[] = isAdmin
    ? navGroups.map((g, i) => (i === navGroups.length - 1 ? { ...g, items: [...g.items, adminNavItem] } : g))
    : navGroups;

  // Desktop: os grupos viram menus suspensos laterais. Na gaveta do celular
  // (onNavigate presente) a lista continua completa, um toque por tela.
  const drawer = !!onNavigate;

  if (!drawer) {
    return (
      <nav className={cn('flex flex-1 flex-col gap-4 px-3 py-3', collapsed && 'gap-3')}>
        <div className="flex flex-col gap-0.5">
          {groups[0].items.map(({ href, label, icon: Icon }) => {
            const isActive = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-theme hover:bg-foreground/[0.04] hover:text-foreground',
                  collapsed && 'justify-center px-0',
                  isActive && 'bg-gradient-to-r from-primary/20 to-primary/[0.03] font-semibold text-primary hover:text-primary',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-primary shadow-[0_0_10px_1px_hsl(var(--primary)/0.7)] transition-transform duration-200',
                    isActive ? 'scale-y-100' : 'scale-y-0',
                  )}
                />
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={isActive ? 2 : 1.75} />
                {!collapsed && label}
              </Link>
            );
          })}
        </div>
        <div className="flex flex-col gap-1">
          {!collapsed && <p className="mb-1 px-3 text-xs font-semibold tracking-wide text-muted-foreground/70">Mais</p>}
          {collapsed && <span className="mx-auto mb-1 h-px w-6 bg-border" aria-hidden />}
          {groups.slice(1).map((g) => (
            <GroupFlyout key={g.label} group={g} collapsed={collapsed} pathname={pathname} />
          ))}
        </div>
      </nav>
    );
  }

  return (
    <nav className={cn('flex flex-1 flex-col gap-5 px-3 py-3', collapsed && 'gap-3')}>
      {groups.map((group, gi) => (
        <div key={gi} className="flex flex-col gap-0.5">
          {group.label &&
            (collapsed ? (
              <span className="mx-auto mb-2 h-px w-6 bg-border" aria-hidden />
            ) : (
              <p className="mb-1 px-3 text-xs font-semibold tracking-wide text-muted-foreground/70">{group.label}</p>
            ))}
          {group.items.map(({ href, label, icon: Icon }) => {
            const isActive = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                onClick={onNavigate}
                title={collapsed ? label : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-theme hover:bg-foreground/[0.04] hover:text-foreground',
                  collapsed && 'justify-center px-0',
                  isActive && 'bg-gradient-to-r from-primary/20 to-primary/[0.03] font-semibold text-primary hover:text-primary',
                )}
              >
                {/* Marcador do item atual: uma barra fina na borda, em vez de pintar o item inteiro */}
                <span
                  aria-hidden
                  className={cn(
                    'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-primary shadow-[0_0_10px_1px_hsl(var(--primary)/0.7)] transition-transform duration-200',
                    isActive ? 'scale-y-100' : 'scale-y-0',
                  )}
                />
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={isActive ? 2 : 1.75} />
                {!collapsed && label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className={cn('flex h-16 items-center gap-2 px-5', collapsed && 'justify-center px-0')}>
      <BrandMark />
      {!collapsed && <span className="font-display text-xl font-bold tracking-tight">PouPay</span>}
    </div>
  );
}

export function Sidebar() {
  const isOpen = useMobileNavStore((s) => s.isOpen);
  const close = useMobileNavStore((s) => s.close);
  const drawer = usePresence(isOpen, 200);
  const collapsed = useSidebarStore((s) => s.collapsed);
  const toggleSidebar = useSidebarStore((s) => s.toggle);

  // Gaveta do celular: Esc fecha, como nos modais.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, close]);

  return (
    <>
      {/* Versão fixa para telas grandes (desktop) — o botão no rodapé do próprio
          menu alterna entre expandida e uma "trilha" só com os ícones (nomes ficam ocultos) */}
      <aside
        className={cn(
          'relative z-10 hidden shrink-0 border-r border-border/60 bg-background after:pointer-events-none after:absolute after:inset-y-0 after:-right-px after:w-px after:bg-gradient-to-b after:from-transparent after:via-primary/40 after:to-transparent lg:flex lg:flex-col transition-[width] duration-200 print:hidden',
          'lg:sticky lg:top-0 lg:h-screen',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <Logo collapsed={collapsed} />
        <div className="flex-1 overflow-y-auto">
          <NavLinks collapsed={collapsed} />
        </div>
        <div className="p-3">
          <button
            onClick={toggleSidebar}
            title={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            className={cn(
              'flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-theme hover:bg-foreground/[0.04] hover:text-foreground',
              collapsed && 'justify-center px-0',
            )}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4 shrink-0" /> : <PanelLeftClose className="h-4 w-4 shrink-0" />}
            {!collapsed && 'Recolher menu'}
          </button>
        </div>
      </aside>

      {/* Versão "gaveta" para celular/tablet — só existe quando aberta */}
      {drawer.mounted && (
        <div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 lg:hidden">
          {/* Fundo escurecido — clicar fecha o menu */}
          <div
            data-closing={drawer.closing || undefined}
            className="modal-overlay absolute inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={close}
          />

          {/* Painel deslizante */}
          <aside
            data-closing={drawer.closing || undefined}
            className="drawer-panel absolute left-0 top-0 flex h-full w-72 max-w-[85vw] flex-col border-r border-border/60 bg-background shadow-xl"
          >
            <div className="flex items-center justify-between pr-3">
              <Logo />
              <button
                onClick={close}
                aria-label="Fechar menu"
                className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
              <NavLinks onNavigate={close} />
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
