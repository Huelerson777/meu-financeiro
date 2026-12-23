'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CalendarDays, CornerDownLeft, CreditCard, Eye, EyeOff, FileBarChart, FileUp, Landmark,
  LayoutDashboard, LineChart, Link2, Moon, Orbit, PiggyBank, Plane, Plus, Repeat, ScrollText, Search, Settings, Sparkles, Sun,
  Target, TrendingUp, type LucideIcon,
} from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { useQuickCommandStore } from '@/stores/quick-command-store';
import { useSceneStore, type Showcase } from '@/stores/scene-store';
import { useValuesVisibilityStore } from '@/stores/values-visibility-store';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/currency';
import { parseDay, todayLocalISO } from '@/utils/date';
import { parseQuickEntry } from '@/utils/quick-entry';
import { retrospectiveYear } from '@/utils/retrospective';
import { revealTheme } from '@/utils/theme-reveal';

/*
 * Busca rápida (Ctrl+K ou ⌘K): escreve um lançamento numa frase, vai para
 * qualquer tela ou faz uma ação sem tirar a mão do teclado.
 */

interface Item {
  id: string;
  title: string;
  hint: string;
  icon: LucideIcon;
  /** Outras palavras que levam a este item. */
  words?: string;
  run: () => void;
}

const INPUT_ID = 'quick-command-input';

/** O que foi digitado enquanto o painel ainda montava. */
interface Early {
  text: string;
  enter: boolean;
}

/** Sem acento e sem caixa: "projecao" acha "Projeção". */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function dayLabel(iso: string) {
  const days = Math.round((parseDay(todayLocalISO()).getTime() - parseDay(iso).getTime()) / 86_400_000);
  if (days === 0) return 'hoje';
  if (days === 1) return 'ontem';
  return parseDay(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(days > 300 ? { year: 'numeric' } : {}) });
}

export function QuickCommand() {
  const open = useQuickCommandStore((s) => s.open);
  const setOpen = useQuickCommandStore((s) => s.setOpen);
  // O painel leva um instante para montar. Quem já sai digitando não perde teclas.
  const early = useRef<Early>({ text: '', enter: false });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typed = (e.key.length === 1 || e.key === 'Enter') && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (typed && useQuickCommandStore.getState().open && !document.getElementById(INPUT_ID)) {
        if (e.key === 'Enter') early.current.enter = true;
        else if (!early.current.enter) early.current.text += e.key;
        e.preventDefault();
        return;
      }
      if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      e.preventDefault(); // no Chrome, Ctrl+K iria para a barra de endereço
      const isOpen = useQuickCommandStore.getState().open;
      // com um formulário aberto, sair dele descartaria o que foi digitado
      if (!isOpen && document.querySelector('[aria-modal="true"]')) return;
      early.current = { text: '', enter: false };
      setOpen(!isOpen);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  if (!open) return null;
  const close = () => {
    early.current = { text: '', enter: false };
    setOpen(false);
  };
  return (
    <Modal onClose={close} label="Busca rápida" closeOnBackdrop overlayClassName="sm:items-start sm:pt-[14vh]" className="flex max-w-xl flex-col overflow-hidden">
      <Panel early={early} onClose={close} />
    </Modal>
  );
}

function Panel({ early, onClose }: { early: { current: Early }; onClose: () => void }) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const hidden = useValuesVisibilityStore((s) => s.hidden);
  const toggleHidden = useValuesVisibilityStore((s) => s.toggle);
  const want = useSceneStore((s) => s.want);
  const setDraft = useQuickCommandStore((s) => s.setDraft);
  const [query, setQuery] = useState(() => early.current.text);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const items = useMemo((): Item[] => {
    const go = (href: string) => () => router.push(href);
    const show = (scene: Showcase, href = '/dashboard') => () => {
      want(scene);
      router.push(href);
    };
    const dark = resolvedTheme === 'dark';
    return [
      { id: 'new', title: 'Novo lançamento', hint: 'Abrir o formulário', icon: Plus, words: 'criar adicionar despesa receita gasto', run: go('/transactions?new=1') },
      { id: 'flight', title: 'Voar pelo ano', hint: 'Seu ano em 3D', icon: Plane, words: 'voo cidade 3d', run: show('flight') },
      { id: 'universe', title: 'Universo de gastos', hint: 'Suas categorias em 3D', icon: Orbit, words: 'planetas categorias 3d', run: show('universe') },
      { id: 'retrospective', title: `Retrospectiva de ${retrospectiveYear(new Date())}`, hint: 'O ano em um minuto', icon: Sparkles, words: 'ano resumo compartilhar', run: show('retrospective', '/summary') },
      { id: 'home', title: 'Início', hint: 'Ir para', icon: LayoutDashboard, words: 'dashboard home', run: go('/dashboard') },
      { id: 'transactions', title: 'Transações', hint: 'Ir para', icon: ArrowLeftRight, words: 'lancamentos extrato', run: go('/transactions') },
      { id: 'accounts', title: 'Contas', hint: 'Ir para', icon: Landmark, words: 'banco saldo', run: go('/accounts') },
      { id: 'cards', title: 'Cartões', hint: 'Ir para', icon: CreditCard, words: 'cartao fatura credito', run: go('/cards') },
      { id: 'recurring', title: 'Recorrentes', hint: 'Ir para', icon: Repeat, words: 'contas fixas aluguel', run: go('/recurring-bills') },
      { id: 'calendar', title: 'Calendário', hint: 'Ir para', icon: CalendarDays, words: 'dia vencimento mes agenda', run: go('/calendar') },
      { id: 'budgets', title: 'Orçamento', hint: 'Ir para', icon: PiggyBank, words: 'limite categoria', run: go('/budgets') },
      { id: 'goals', title: 'Metas', hint: 'Ir para', icon: Target, words: 'guardar reserva viagem cofre', run: go('/goals') },
      { id: 'investments', title: 'Investimentos', hint: 'Ir para', icon: TrendingUp, words: 'aplicacao rendimento', run: go('/investments') },
      { id: 'projection', title: 'Projeção', hint: 'Ir para', icon: LineChart, words: 'futuro e se simular previsao', run: go('/projection') },
      { id: 'reports', title: 'Fluxo de Caixa', hint: 'Ir para', icon: FileBarChart, words: 'relatorio entradas saidas', run: go('/reports') },
      { id: 'summary', title: 'Resumo do mês', hint: 'Ir para', icon: ScrollText, words: 'retrospectiva', run: go('/summary') },
      { id: 'import', title: 'Importar extrato', hint: 'OFX ou CSV do banco', icon: FileUp, words: 'arquivo', run: go('/import') },
      { id: 'open-finance', title: 'Open Finance', hint: 'Ir para', icon: Link2, words: 'conectar banco', run: go('/open-finance') },
      { id: 'settings', title: 'Configurações', hint: 'Ir para', icon: Settings, words: 'perfil whatsapp preferencias', run: go('/settings') },
      { id: 'theme', title: dark ? 'Usar o tema claro' : 'Usar o tema escuro', hint: 'Mudar a aparência', icon: dark ? Sun : Moon, words: 'tema claro escuro noite', run: () => revealTheme(() => setTheme(dark ? 'light' : 'dark')) },
      { id: 'values', title: hidden ? 'Mostrar valores' : 'Ocultar valores', hint: 'Privacidade na tela', icon: hidden ? Eye : EyeOff, words: 'esconder privacidade', run: toggleHidden },
    ];
  }, [router, want, resolvedTheme, setTheme, hidden, toggleHidden]);

  const entry = useMemo(() => parseQuickEntry(query), [query]);
  const results = useMemo((): Item[] => {
    const terms = plain(query).split(/\s+/).filter(Boolean);
    const matches = items.filter((i) => {
      const text = plain(`${i.title} ${i.words ?? ''}`);
      return terms.every((t) => text.split(/\s+/).some((w) => w.startsWith(t)));
    });
    if (!entry) return matches;
    const income = entry.type === 'INCOME';
    return [
      {
        id: 'entry',
        title: `${income ? 'Entrada' : 'Saída'} de ${formatCurrency(entry.amount)}`,
        hint: [entry.description, dayLabel(entry.date)].filter(Boolean).join(' · '),
        icon: income ? ArrowDownLeft : ArrowUpRight,
        run: () => {
          setDraft(entry);
          router.push('/transactions?new=1');
        },
      },
      ...matches,
    ];
  }, [items, query, entry, router, setDraft]);

  const index = Math.min(active, Math.max(0, results.length - 1));
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index, results]);

  const choose = (item: Item | undefined) => {
    if (!item) return;
    onClose();
    // depois de fechar: o foco e a troca de tela não brigam com a saída do painel
    setTimeout(item.run);
  };

  const start = useRef(() => choose(results[0]));
  useEffect(() => {
    if (!early.current.enter) return;
    early.current.enter = false;
    start.current();
  }, [early]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') setActive((index + 1) % Math.max(1, results.length));
    else if (e.key === 'ArrowUp') setActive((index - 1 + results.length) % Math.max(1, results.length));
    else if (e.key === 'Enter' && !e.nativeEvent.isComposing) choose(results[index]);
    else return;
    e.preventDefault();
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-border/70 px-5">
        <Search aria-hidden className="h-5 w-5 shrink-0 text-primary" />
        <input
          id={INPUT_ID}
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="quick-command-list"
          aria-activedescendant={results[index] ? `quick-command-${results[index].id}` : undefined}
          aria-label="Escreva um lançamento ou o nome de uma tela"
          placeholder="mercado 45,90 ontem"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="h-16 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground/70"
        />
        <kbd className="hidden shrink-0 rounded-md border border-border px-1.5 py-0.5 font-sans text-xs text-muted-foreground sm:block">Esc</kbd>
      </div>
      {results.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          Nada com esse nome. Para lançar, escreva o que foi e o valor, como &quot;mercado 45,90&quot;.
        </p>
      ) : (
        <ul ref={list} id="quick-command-list" role="listbox" aria-label="Resultados" className="max-h-[min(24rem,55dvh)] overflow-y-auto p-2">
          {results.map((item, i) => {
            const Icon = item.icon;
            const selected = i === index;
            const isEntry = item.id === 'entry';
            return (
              <li
                key={item.id}
                id={`quick-command-${item.id}`}
                role="option"
                aria-selected={selected}
                onPointerMove={() => i !== index && setActive(i)}
                onClick={() => choose(item)}
                className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2', selected && 'bg-primary/10', isEntry && 'py-3')}
              >
                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', selected ? 'bg-primary text-primary-foreground' : 'bg-foreground/[0.05] text-muted-foreground')}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate text-sm font-semibold', isEntry && 'font-num text-base')}>{item.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.hint}</span>
                </span>
                {selected && (
                  <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-primary">
                    {isEntry && 'Conferir e lançar'} <CornerDownLeft aria-hidden className="h-3.5 w-3.5" />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
