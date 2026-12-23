'use client';

import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api } from '@/services/api';
import { notifyError } from '@/utils/error-message';
import { confirmDialog } from '@/utils/notify';

interface LinkCode {
  code: string;
  expiresAt: string;
  link: string | null;
}

const CHECK_EVERY_MS = 4000;

/**
 * Vincula o WhatsApp pelo código que a pessoa envia do próprio número. O número
 * não é digitado aqui: quem prova a posse é a mensagem.
 */
export function WhatsappLink({ number, onChange }: { number: string | null; onChange: (number: string | null) => void }) {
  const [pending, setPending] = useState<LinkCode | null>(null);
  const [busy, setBusy] = useState(false);

  // Enquanto espera a mensagem chegar, confere se o número já foi vinculado.
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(async () => {
      if (new Date(pending.expiresAt).getTime() < Date.now()) {
        setPending(null);
        toast.info('O código venceu. Gere outro para vincular.');
        return;
      }
      const user = await api.get('/users/me').then((r) => r.data?.data ?? r.data).catch(() => null);
      if (user?.whatsappNumber && user.whatsappNumber !== number) {
        setPending(null);
        onChange(user.whatsappNumber);
        toast.success('WhatsApp vinculado');
      }
    }, CHECK_EVERY_MS);
    return () => clearInterval(id);
  }, [pending, number, onChange]);

  const createCode = async () => {
    setBusy(true);
    try {
      const res = await api.post('/users/me/whatsapp');
      setPending(res.data?.data ?? res.data);
    } catch (err) {
      notifyError(err, 'gerar o código');
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(pending!.code);
      toast.success('Código copiado');
    } catch {
      toast.error('Não deu para copiar. Selecione o código e copie à mão.');
    }
  };

  const unlink = async () => {
    if (!(await confirmDialog('Desvincular o WhatsApp? Você não vai mais poder lançar por mensagem deste número.'))) return;
    setBusy(true);
    try {
      await api.delete('/users/me/whatsapp');
      setPending(null);
      onChange(null);
      toast.success('WhatsApp desvinculado');
    } catch (err) {
      notifyError(err, 'desvincular o WhatsApp');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="whatsapp-title" className="tech-edge rounded-[1.75rem] bg-card/90 dark:bg-card/[0.86] p-6">
      <div className="mb-2 flex items-center gap-2">
        <MessageCircle className="h-5 w-5 text-primary" />
        <h2 id="whatsapp-title" className="text-lg font-semibold">WhatsApp</h2>
      </div>

      <p className="text-sm text-muted-foreground">
        {number ? (
          <>
            Você lança por mensagem com o número <strong className="font-num text-foreground">+{number}</strong>.
          </>
        ) : (
          'Vincule seu número para lançar por mensagem.'
        )}
      </p>

      {pending ? (
        <div className="mt-4 rounded-xl bg-card p-4 text-center ring-1 ring-border/50">
          <p className="text-sm text-muted-foreground">
            Envie este código do seu WhatsApp para o PouPay. Ele vale por 15 minutos.
          </p>
          <p className="font-num my-3 select-all text-xl font-bold tracking-wide">{pending.code}</p>
          <div className="flex flex-col justify-center gap-2 sm:flex-row">
            {pending.link && (
              <a
                href={pending.link}
                target="_blank"
                rel="noopener noreferrer"
                className="tap-target inline-flex h-10 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-theme hover:brightness-110"
              >
                Abrir o WhatsApp
              </a>
            )}
            <Button type="button" variant="outline" onClick={copyCode}>
              Copiar código
            </Button>
          </div>
          <p role="status" className="mt-3 text-xs text-muted-foreground">Esperando sua mensagem…</p>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant={number ? 'outline' : 'default'} onClick={createCode} isLoading={busy}>
            {number ? 'Trocar número' : 'Vincular WhatsApp'}
          </Button>
          {number && (
            <Button type="button" variant="ghost" onClick={unlink} disabled={busy}>
              Desvincular
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
