import { WhatsappLinkService } from './whatsapp-link.service';

process.env.JWT_SECRET = 'test-secret';

type Row = { userId: string; codeHash: string; expiresAt: Date };

/** Banco em memória com só o que o vínculo usa. */
function build() {
  const users = [
    { id: 'ana', name: 'Ana', email: 'ana@x.com', isActive: true, whatsappNumber: null as string | null },
    { id: 'bia', name: 'Bia', email: 'bia@x.com', isActive: true, whatsappNumber: '554988048805' as string | null },
  ];
  let codes: Row[] = [];
  const prisma: any = {
    whatsappLinkCode: {
      upsert: jest.fn(async ({ create }: { create: Row }) => {
        codes = [...codes.filter((c) => c.userId !== create.userId), { ...create }];
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        const row = codes.find((c) => c.codeHash === where.codeHash);
        return row ? { ...row, user: users.find((u) => u.id === row.userId) } : null;
      }),
      deleteMany: jest.fn(async ({ where }: any) => {
        const before = codes.length;
        codes = codes.filter((c) => c.userId !== where.userId || (where.codeHash && c.codeHash !== where.codeHash));
        return { count: before - codes.length };
      }),
    },
    whatsappSession: { deleteMany: jest.fn() },
    user: {
      updateMany: jest.fn(async ({ where, data }: any) => {
        users
          .filter((u) => u.id !== where.id.not && where.whatsappNumber.in.includes(u.whatsappNumber))
          .forEach((u) => Object.assign(u, data));
      }),
      update: jest.fn(async ({ where, data }: any) => Object.assign(users.find((u) => u.id === where.id)!, data)),
    },
    $transaction: jest.fn((arg: any) => (typeof arg === 'function' ? arg(prisma) : Promise.all(arg))),
  };
  return { service: new WhatsappLinkService(prisma), ana: users[0], bia: users[1], expire: () => codes.forEach((c) => (c.expiresAt = new Date(0))) };
}

describe('WhatsappLinkService', () => {
  it('vincula o número de quem enviou o código e diz de quem é a conta', async () => {
    const { service, ana } = build();
    const { code } = await service.createCode('ana');

    const reply = await service.redeem('5511999990000', `Oi! ${code.toLowerCase()}`);

    expect(ana.whatsappNumber).toBe('5511999990000');
    expect(reply).toContain('Ana (an***@x.com)');
  });

  it('quem prova a posse tira o número de outra conta, com ou sem o 9º dígito', async () => {
    const { service, ana, bia } = build();
    const { code } = await service.createCode('ana');
    await service.redeem('5549988048805', code);
    expect(ana.whatsappNumber).toBe('5549988048805');
    expect(bia.whatsappNumber).toBeNull();
  });

  it('o código vale uma vez só', async () => {
    const { service, ana } = build();
    const { code } = await service.createCode('ana');
    await service.redeem('5511999990000', code);
    await expect(service.redeem('5511888880000', code)).resolves.toContain('não vale mais');
    expect(ana.whatsappNumber).toBe('5511999990000');
  });

  it('código vencido, trocado por um novo ou de conta desativada não vincula', async () => {
    const { service, ana, expire } = build();
    const old = await service.createCode('ana');
    const current = await service.createCode('ana');
    await expect(service.redeem('5511999990000', old.code)).resolves.toContain('não vale mais');

    ana.isActive = false;
    await expect(service.redeem('5511999990000', current.code)).resolves.toContain('não vale mais');
    ana.isActive = true;

    expire();
    await expect(service.redeem('5511999990000', current.code)).resolves.toContain('não vale mais');
    expect(ana.whatsappNumber).toBeNull();
  });

  it('mensagem comum não é tratada como código', async () => {
    const { service } = build();
    await expect(service.redeem('5511999990000', 'mercado 180 no poupay')).resolves.toBeNull();
    await expect(service.redeem('5511999990000', undefined)).resolves.toBeNull();
  });

  it('desvincular limpa o número', async () => {
    const { service, bia } = build();
    await service.unlink('bia');
    expect(bia.whatsappNumber).toBeNull();
  });
});
