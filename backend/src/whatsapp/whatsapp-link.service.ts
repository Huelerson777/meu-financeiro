import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../common/prisma/prisma.service';
import { digitsOnly, phoneVariants } from './whatsapp-utils';

const CODE_EXPIRES_MINUTES = 15;
// Sem 0/O e 1/I/L, que se confundem ao copiar à mão. São 31^8 combinações: ao
// contrário de um código de 6 dígitos, não dá pra acertar o de alguém chutando.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_PATTERN = /\bPOUPAY-([A-Z2-9]{4})-?([A-Z2-9]{4})\b/i;

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}***@${domain}`;
}

/**
 * Vincula um número de WhatsApp só com prova de posse: o app mostra um código e
 * a pessoa o envia do próprio WhatsApp. O número é o remetente informado pela
 * Meta/Twilio (webhook assinado), nunca um valor digitado no app. Antes dava
 * pra cadastrar o número de outra pessoa e receber os lançamentos dela.
 */
@Injectable()
export class WhatsappLinkService {
  constructor(private prisma: PrismaService) {}

  async createCode(userId: string) {
    const raw = Array.from({ length: 8 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join('');
    const code = `POUPAY-${raw.slice(0, 4)}-${raw.slice(4)}`;
    const data = {
      codeHash: this.hash(raw),
      expiresAt: new Date(Date.now() + CODE_EXPIRES_MINUTES * 60 * 1000),
    };
    await this.prisma.whatsappLinkCode.upsert({ where: { userId }, create: { userId, ...data }, update: data });

    const botNumber = digitsOnly(process.env.WHATSAPP_PUBLIC_NUMBER || process.env.TWILIO_WHATSAPP_FROM || '');
    return {
      code,
      expiresAt: data.expiresAt,
      // Abre a conversa já com o código escrito; null se o número não está configurado.
      link: botNumber ? `https://wa.me/${botNumber}?text=${encodeURIComponent(code)}` : null,
    };
  }

  /**
   * Se o texto tem um código de vínculo, tenta usá-lo e devolve a resposta para
   * a pessoa. Devolve null quando é uma mensagem comum.
   */
  async redeem(from: string, text: string | undefined): Promise<string | null> {
    const match = CODE_PATTERN.exec(text ?? '');
    if (!match) return null;
    const codeHash = this.hash(`${match[1]}${match[2]}`.toUpperCase());
    const numbers = phoneVariants(from);

    const user = await this.prisma.$transaction(async (tx) => {
      const stored = await tx.whatsappLinkCode.findUnique({ where: { codeHash }, include: { user: true } });
      if (!stored || stored.expiresAt < new Date() || !stored.user.isActive) return null;

      // Uso único, inclusive se o provedor entregar a mesma mensagem duas vezes.
      const { count } = await tx.whatsappLinkCode.deleteMany({ where: { userId: stored.userId, codeHash } });
      if (count === 0) return null;

      // Quem enviou tem o aparelho: o número sai de qualquer outra conta, e a
      // conversa antiga não vai junto para a conta nova.
      await tx.user.updateMany({
        where: { whatsappNumber: { in: numbers }, id: { not: stored.userId } },
        data: { whatsappNumber: null },
      });
      await tx.whatsappSession.deleteMany({ where: { phoneNumber: { in: numbers } } });
      await tx.user.update({ where: { id: stored.userId }, data: { whatsappNumber: digitsOnly(from) } });
      return stored.user;
    });

    if (!user) return 'Este código não vale mais. Gere outro em Configurações → WhatsApp no app.';
    // Diz qual conta é: se alguém convenceu a pessoa a enviar o código, ela percebe.
    return (
      `Pronto. Este número agora está vinculado à conta PouPay de ${user.name} (${maskEmail(user.email)}).\n\n` +
      'Se você não reconhece essa conta, responda *desvincular*.'
    );
  }

  async unlink(userId: string) {
    await this.prisma.$transaction([
      this.prisma.whatsappLinkCode.deleteMany({ where: { userId } }),
      this.prisma.whatsappSession.deleteMany({ where: { userId } }),
      this.prisma.user.update({ where: { id: userId }, data: { whatsappNumber: null } }),
    ]);
    return { message: 'WhatsApp desvinculado' };
  }

  private hash(code: string): string {
    return crypto
      .createHmac('sha256', process.env.JWT_SECRET ?? '')
      .update(`whatsapp-link:${code}`)
      .digest('hex');
  }
}
