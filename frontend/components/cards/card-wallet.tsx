'use client';

import { useState } from 'react';
import { FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { CardWalletScene, InvoiceCycleScene } from '@/components/three/lazy';
import { ScenePanel } from '@/components/three/scene-panel';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Dim, Story } from '@/components/ui/story';
import { bestCardToday, cardCycle } from '@/utils/card-cycle';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/currency';
import { dayMonth } from '@/utils/date';
import { isImageIcon } from '@/utils/image-resize';

/*
 * A carteira da tela Cartões: os cartões em 3D em cima, e embaixo os dados do
 * escolhido e o ciclo da fatura dele. A cena é um atalho visual: tudo o que ela
 * mostra e faz está também em texto e botões.
 */

export interface WalletCardData {
  id: string;
  name: string;
  limitAmount: number | string;
  usedLimit: number | string;
  closingDay: number;
  dueDay: number;
  color?: string;
  icon?: string;
  paymentAccountId?: string | null;
  currentInvoiceOpenTotal?: number | string;
}

export const DEFAULT_COLOR = '#8B5CF6';

const days = (n: number) => (n === 1 ? '1 dia' : `${n} dias`);

function numbersOf(c: WalletCardData) {
  const limit = Number(c.limitAmount ?? 0);
  const used = Number(c.usedLimit ?? 0);
  return { limit, used, share: limit > 0 ? used / limit : 0, available: Math.max(0, limit - used), open: Number(c.currentInvoiceOpenTotal ?? 0) };
}

interface CardWalletProps {
  cards: WalletCardData[];
  payerOf: (card: WalletCardData) => string | undefined;
  onInvoice: (card: WalletCardData) => void;
  onPurchase: (card: WalletCardData) => void;
  onRecurring: (card: WalletCardData) => void;
  onEdit: (card: WalletCardData) => void;
  onDelete: (card: WalletCardData) => void;
}

export function CardWallet({ cards, payerOf, onInvoice, onPurchase, onRecurring, onEdit, onDelete }: CardWalletProps) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  // o escolhido pode ter sido excluído
  const index = Math.max(0, cards.findIndex((c) => c.id === pickedId));
  const card = cards[index];
  const { limit, share, available, open } = numbersOf(card);
  const color = card.color || DEFAULT_COLOR;
  const payer = payerOf(card);

  const select = (i: number) => {
    setPickedId(cards[i].id);
    setFlipped(false);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
      <ScenePanel hint={cards.length > 1 ? 'Arraste para trocar de cartão. Toque para ver o verso.' : 'Toque no cartão para ver o verso.'}>
        <CardWalletScene
          className="h-64 sm:h-[23rem]"
          selected={index}
          flipped={flipped}
          onSelect={select}
          onFlip={() => setFlipped((f) => !f)}
          cards={cards.map((c) => {
            const n = numbersOf(c);
            return {
              id: c.id,
              name: c.name,
              color: /^#[0-9a-f]{6}$/i.test(c.color ?? '') ? c.color! : DEFAULT_COLOR,
              logo: c.icon && isImageIcon(c.icon) ? c.icon : null,
              used: n.share,
              back: [
                { label: 'Próxima fatura', value: n.open > 0 ? formatCurrency(n.open) : 'Nada em aberto' },
                { label: 'Fecha', value: `dia ${c.closingDay}` },
                { label: 'Vence', value: `dia ${c.dueDay}` },
              ],
            };
          })}
        />
      </ScenePanel>
        {flipped && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 flex animate-rise justify-center">
            <Button className="pointer-events-auto" onClick={() => onInvoice(card)}>
              <FileText className="h-4 w-4" /> Abrir fatura
            </Button>
          </div>
        )}
      </div>

      {cards.length > 1 && (
        <div role="group" aria-label="Escolher cartão" className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
          {cards.map((c, i) => (
            <Chip key={c.id} active={i === index} onClick={() => select(i)}>
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color || DEFAULT_COLOR }} />
              {c.name}
              <span className="font-num">{formatCurrency(numbersOf(c).open)}</span>
            </Chip>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section aria-label={`Cartão ${card.name}`} className="tech-edge min-w-0 rounded-[1.75rem] bg-card/90 p-5 dark:bg-card/[0.86] sm:p-6">
          <div key={card.id} className="flex h-full animate-rise flex-col">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display min-w-0 text-xl font-bold leading-tight tracking-tight">
                <button type="button" onClick={() => onInvoice(card)} className="max-w-full break-words rounded-md text-left hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  {card.name}
                </button>
              </h3>
              <div className="-mr-2 -mt-1.5 flex shrink-0">
                <Button size="icon" variant="ghost" onClick={() => onEdit(card)} aria-label={`Editar ${card.name}`}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="ghost" className="hover:bg-danger/10 hover:text-danger" onClick={() => onDelete(card)} aria-label={`Excluir ${card.name}`}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <p className="mt-5 text-sm text-muted-foreground">Próxima fatura</p>
            {open > 0 ? (
              <p className="font-num mt-1 text-4xl font-bold leading-none tracking-tight">{formatCurrency(open)}</p>
            ) : (
              <p className="font-display mt-1 text-3xl font-bold leading-none tracking-tight text-success">Nada em aberto</p>
            )}
            <p className="mt-2.5 text-sm text-muted-foreground">
              Fecha dia {card.closingDay} e vence dia {card.dueDay}
              {payer && <> · paga com {payer}</>}
            </p>

            <div className="my-auto pt-7">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span>
                  <span className="font-num text-lg font-bold">{formatCurrency(available)}</span> <span className="text-muted-foreground">disponíveis</span>
                </span>
                <span className="font-num text-muted-foreground">{Math.round(share * 100)}% usado</span>
              </div>
              <div role="img" aria-label={`${Math.round(share * 100)}% do limite usado`} className="mt-2 h-2 overflow-hidden rounded-full bg-foreground/[0.07]">
                <div
                  className={cn('h-full rounded-full transition-[width] duration-700 ease-out-expo', share >= 0.9 ? 'bg-danger' : share >= 0.7 && 'bg-warning')}
                  style={{ width: `${Math.min(100, share * 100)}%`, backgroundColor: share < 0.7 ? color : undefined }}
                />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">Limite de {formatCurrency(limit)}</p>
            </div>

            <div className="flex flex-wrap gap-2 pt-7">
              <Button onClick={() => onInvoice(card)}>
                <FileText className="h-4 w-4" /> Ver fatura
              </Button>
              <Button variant="soft" onClick={() => onPurchase(card)}>
                <Plus className="h-4 w-4" /> Compra
              </Button>
              <Button variant="ghost" onClick={() => onRecurring(card)}>
                <Plus className="h-4 w-4" /> Recorrente
              </Button>
            </div>
          </div>
        </section>

        <InvoiceCycle card={card} cards={cards} color={color} onPick={(id) => select(cards.findIndex((c) => c.id === id))} />
      </div>
    </div>
  );
}

/** Quando se paga uma compra de hoje, quando a fatura vira e qual cartão dá mais prazo. */
function InvoiceCycle({ card, cards, color, onPick }: { card: WalletCardData; cards: WalletCardData[]; color: string; onPick: (id: string) => void }) {
  const [today] = useState(() => new Date());
  const cycle = cardCycle(card.closingDay, card.dueDay, today);
  const best = bestCardToday(cards.map((c) => ({ id: c.id, name: c.name, closingDay: c.closingDay, dueDay: c.dueDay, available: numbersOf(c).available })), today);

  return (
    <section aria-label="Ciclo da fatura" className="tech-edge flex min-w-0 flex-col overflow-hidden rounded-[1.75rem] bg-card/90 dark:bg-card/[0.86]">
      <div aria-hidden>
        <InvoiceCycleScene
          className="h-56 sm:h-64"
          days={new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()}
          today={today.getDate()}
          closingDay={card.closingDay}
          dueDay={card.dueDay}
          turnsIn={cycle.turnsIn}
          color={color}
        />
      </div>
      <div className="flex flex-col gap-2 px-5 pb-5 sm:px-6 sm:pb-6">
        <Story className="text-xl sm:text-2xl">
          <Dim>Comprando hoje, você paga em</Dim> {dayMonth(cycle.due)}
          <Dim>, daqui a {days(cycle.daysToPay)}.</Dim>
        </Story>
        <p className="text-sm leading-relaxed text-muted-foreground">
          A partir de {dayMonth(cycle.turns)}, a compra já fica para {dayMonth(cycle.dueAfter)}.
          {best &&
            (best.card.id === card.id ? (
              <> Hoje este é o cartão que dá mais prazo.</>
            ) : (
              <>
                {' '}
                Quem dá mais prazo hoje é{' '}
                <button type="button" onClick={() => onPick(best.card.id)} className="font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  {best.card.name}
                </button>
                , com {days(best.daysToPay)}.
              </>
            ))}
        </p>
      </div>
    </section>
  );
}
