import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../common/prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { CategoriesService } from '../categories/categories.service';
import { LoginDto } from './dto/login.dto';
import { JwtPayload } from './strategies/jwt.strategy';
import { MailService } from '../common/mail/mail.service';
import { verificationEmailHtml } from './email-verification.mail';
import { AttemptLimiter } from '../common/utils/attempt-limiter';
import { escapeHtml } from '../common/utils/escape-html';
import { normalizeEmail } from '../common/utils/normalize-email';

const ACCESS_EXPIRES_IN = (process.env.JWT_EXPIRES_IN ?? '15m') as JwtSignOptions['expiresIn'];
const REFRESH_EXPIRES_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Validade do refresh token (e do cookie que o carrega): 7 dias, ou 28 com "Lembrar de mim". */
export function refreshTokenDays(rememberMe?: boolean): number {
  return rememberMe ? REFRESH_EXPIRES_DAYS * 4 : REFRESH_EXPIRES_DAYS;
}
const RESET_TOKEN_EXPIRES_MINUTES = 60;
const VERIFY_CODE_EXPIRES_MINUTES = 15;
const VERIFY_CODE_MAX_ATTEMPTS = 5;
const VERIFY_CODE_RESEND_COOLDOWN_SECONDS = 60;
// Força bruta de senha: depois de 10 erros seguidos na mesma conta, bloqueia
// novas tentativas por 15 minutos (independe de IP — ver AttemptLimiter).
const LOGIN_MAX_FAILURES = 10;
const LOGIN_LOCK_MINUTES = 15;
// Hash descartável: quando o e-mail não existe, compara a senha contra ele
// mesmo assim, pra o tempo de resposta não revelar se a conta existe.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('poupay-dummy-password', 10);

export const EMAIL_NOT_VERIFIED = 'EMAIL_NOT_VERIFIED';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly loginAttempts = new AttemptLimiter(LOGIN_MAX_FAILURES, LOGIN_LOCK_MINUTES * 60 * 1000);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private categoriesService: CategoriesService,
    private mailService: MailService,
  ) {}

  /**
   * Cria a conta como "pendente": nenhum token é emitido até o e-mail ser
   * confirmado com o código enviado (ver verifyEmail). Se o e-mail já existe
   * mas nunca foi confirmado, o cadastro é refeito em cima dele — senão
   * qualquer um poderia "queimar" o e-mail de outra pessoa cadastrando antes.
   *
   * O `signupToken` devolvido prova quem fez ESTE cadastro: sem ele o código do
   * e-mail não vale (ver verifyEmail).
   */
  async register(dto: RegisterDto) {
    const email = normalizeEmail(dto.email);
    const existing = await this.findUserByEmail(email);
    if (existing && (existing.emailVerifiedAt || !existing.emailVerificationRequired)) {
      throw new ConflictException('Já existe uma conta com este e-mail');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    let user;
    if (existing) {
      // Confere de novo na gravação: se a conta foi confirmada neste meio
      // tempo, a senha dela não pode mais ser trocada por aqui.
      const { count } = await this.prisma.user.updateMany({
        where: { id: existing.id, emailVerifiedAt: null, emailVerificationRequired: true },
        data: { name: dto.name, passwordHash },
      });
      if (count === 0) throw new ConflictException('Já existe uma conta com este e-mail');
      user = { ...existing, name: dto.name, passwordHash };
    } else {
      user = await this.prisma.user.create({
        data: {
          name: dto.name,
          email,
          passwordHash,
          settings: { create: {} },
        },
      });
    }

    await this.sendVerificationCode(user, { force: true });

    return { requiresVerification: true, email: user.email, signupToken: this.signupToken(user) };
  }

  async login(dto: LoginDto) {
    const email = normalizeEmail(dto.email);
    if (this.loginAttempts.isBlocked(email)) {
      throw new HttpException(
        `Muitas tentativas de login. Aguarde ${LOGIN_LOCK_MINUTES} minutos ou redefina sua senha.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.findUserByEmail(email);
    const passwordMatches = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !passwordMatches) {
      this.loginAttempts.registerFailure(email);
      throw new UnauthorizedException('Credenciais inválidas');
    }
    this.loginAttempts.reset(email);

    if (!user.isActive) {
      throw new UnauthorizedException('Conta desativada');
    }

    if (user.emailVerificationRequired && !user.emailVerifiedAt) {
      // Reenvia o código (respeitando o intervalo mínimo) pra quem fechou a
      // tela de verificação sem terminar — o front leva direto pra ela.
      // Falha de envio não pode mascarar o 403 — o usuário ainda pode pedir
      // o reenvio na tela de verificação.
      await this.sendVerificationCode(user).catch(() => undefined);
      throw new ForbiddenException({
        message: 'Confirme seu e-mail para entrar. Enviamos um código para a sua caixa de entrada.',
        code: EMAIL_NOT_VERIFIED,
        // Quem acertou a senha pode confirmar o cadastro, mesmo em outro aparelho.
        signupToken: this.signupToken(user),
      });
    }

    await this.categoriesService.ensureDefaults(user.id);

    return this.issueTokens(user.id, user.email, user.role, dto.rememberMe);
  }

  /**
   * Confere o código de 6 dígitos. Em caso de sucesso marca o e-mail como
   * verificado e devolve os tokens (contas novas ainda não têm sessão).
   * Contas já verificadas recebem erro genérico — este endpoint é público
   * e nunca pode virar um "login só com o e-mail".
   *
   * Conta nova exige também o `signupToken` do cadastro. Sem isso, alguém podia
   * refazer o cadastro de outra pessoa com a própria senha: a vítima digitava o
   * código que chegou no e-mail dela e ativava a senha do invasor.
   */
  async verifyEmail(email: string, code: string, signupToken?: string) {
    const invalid = new BadRequestException('Código inválido ou expirado. Peça outro código ou refaça o cadastro.');

    const user = await this.findUserByEmail(email);
    if (!user || user.emailVerifiedAt || !user.isActive) throw invalid;
    // Antes de contar tentativa: quem não fez o cadastro não gasta as da pessoa.
    if (user.emailVerificationRequired && !this.safeEqualHex(this.signupToken(user), signupToken)) throw invalid;

    const stored = await this.prisma.emailVerificationCode.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
    if (!stored || stored.expiresAt < new Date()) throw invalid;

    if (stored.attempts >= VERIFY_CODE_MAX_ATTEMPTS) {
      throw new BadRequestException('Muitas tentativas. Peça um novo código.');
    }

    if (!this.safeEqualHex(stored.codeHash, this.hashCode(user, code))) {
      await this.prisma.emailVerificationCode.update({
        where: { id: stored.id },
        data: { attempts: { increment: 1 } },
      });
      throw invalid;
    }

    // Só confirma a senha e o e-mail conferidos acima: se alguém refez o
    // cadastro neste meio tempo, a senha nova não é ativada.
    const { count } = await this.prisma.user.updateMany({
      where: { id: user.id, email: user.email, passwordHash: user.passwordHash, emailVerifiedAt: null },
      data: { emailVerifiedAt: new Date() },
    });
    if (count === 0) throw invalid;
    await this.prisma.emailVerificationCode.deleteMany({ where: { userId: user.id } });

    await this.categoriesService.ensureDefaults(user.id);

    return this.issueTokens(user.id, user.email, user.role);
  }

  /** Reenvia o código. Resposta sempre igual, exista a conta ou não. */
  async resendVerification(email: string) {
    const user = await this.findUserByEmail(email);
    if (user && user.isActive && !user.emailVerifiedAt) {
      await this.sendVerificationCode(user);
    }
    return { message: 'Se este e-mail estiver aguardando verificação, enviamos um novo código.' };
  }

  /**
   * Gera um código novo (invalidando os anteriores) e envia por e-mail.
   * Sem `force`, respeita um intervalo mínimo entre envios pra não virar
   * disparador de spam; o cadastro usa `force` porque é o primeiro envio.
   */
  async sendVerificationCode(
    user: { id: string; name: string; email: string },
    options: { force?: boolean } = {},
  ) {
    if (!options.force) {
      const last = await this.prisma.emailVerificationCode.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
      });
      if (last && Date.now() - last.createdAt.getTime() < VERIFY_CODE_RESEND_COOLDOWN_SECONDS * 1000) {
        return;
      }
    }

    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');

    await this.prisma.$transaction([
      this.prisma.emailVerificationCode.deleteMany({ where: { userId: user.id } }),
      this.prisma.emailVerificationCode.create({
        data: {
          userId: user.id,
          codeHash: this.hashCode(user, code),
          expiresAt: new Date(Date.now() + VERIFY_CODE_EXPIRES_MINUTES * 60 * 1000),
        },
      }),
    ]);

    try {
      await this.mailService.send(
        user.email,
        `${code} é o seu código de verificação — PouPay`,
        verificationEmailHtml(user.name, code, VERIFY_CODE_EXPIRES_MINUTES),
      );
    } catch (error) {
      this.logger.error(`Falha ao enviar o código de verificação para ${user.email}: ${(error as Error).message}`);
      // Sem o e-mail o código é inútil — apaga pra o intervalo mínimo de
      // reenvio não travar a próxima tentativa.
      await this.prisma.emailVerificationCode
        .deleteMany({ where: { userId: user.id } })
        .catch(() => undefined);
      throw new ServiceUnavailableException('Não foi possível enviar o e-mail agora. Tente novamente em instantes.');
    }
  }

  async refresh(refreshToken: string) {
    const tokenHash = this.hashToken(refreshToken);

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    if (!stored || stored.revoked || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token inválido ou expirado');
    }

    const user = await this.prisma.user.findUnique({ where: { id: stored.userId } });
    // Conta excluída/desativada não renova sessão, mesmo com refresh token ainda válido.
    if (!user || !user.isActive) throw new UnauthorizedException('Usuário inválido ou inativo');

    // Rotaciona o refresh token (revoga o antigo, emite um novo)
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revoked: true },
    });

    // "Lembrar de mim" vale pra sessão inteira: antes a primeira renovação
    // (15 min depois do login) já emitia um token comum de 7 dias e a escolha
    // se perdia. A validade do token anterior diz como a sessão foi aberta.
    const rememberMe = stored.expiresAt.getTime() - stored.createdAt.getTime() > (REFRESH_EXPIRES_DAYS + 1) * DAY_MS;
    const tokens = await this.issueTokens(user.id, user.email, user.role, rememberMe);
    return { ...tokens, rememberMe };
  }

  async logout(refreshToken: string) {
    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash },
      data: { revoked: true },
    });
    return { message: 'Sessão encerrada com sucesso' };
  }

  /**
   * Gera um token de recuperação e envia por e-mail. Sempre retorna a mesma
   * mensagem de sucesso, exista ou não o e-mail — evita que alguém use este
   * endpoint pra descobrir quais e-mails estão cadastrados no sistema.
   */
  async forgotPassword(email: string) {
    const user = await this.findUserByEmail(email);

    if (user && user.isActive) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = this.hashToken(rawToken);

      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: new Date(Date.now() + RESET_TOKEN_EXPIRES_MINUTES * 60 * 1000),
        },
      });

      const resetUrl = `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}/reset-password?token=${rawToken}`;
      // Envia em segundo plano e nunca propaga a falha: se o envio demorasse
      // ou desse erro só quando o e-mail existe, o tempo/erro da resposta
      // revelaria quais e-mails estão cadastrados — justamente o que este
      // endpoint promete não fazer.
      this.mailService
        .send(
          user.email,
          'Recuperação de senha — PouPay',
          `<p>Olá, ${escapeHtml(user.name)}.</p>` +
            `<p>Clique no link abaixo para redefinir sua senha. Ele expira em ${RESET_TOKEN_EXPIRES_MINUTES} minutos.</p>` +
            `<p><a href="${resetUrl}">${resetUrl}</a></p>` +
            `<p>Se você não pediu essa recuperação, pode ignorar este e-mail.</p>`,
        )
        .catch((error) =>
          this.logger.error(`Falha ao enviar o e-mail de recuperação de senha: ${(error as Error).message}`),
        );
    }

    return { message: 'Se este e-mail existir na nossa base, enviamos um link de recuperação.' };
  }

  async resetPassword(token: string, newPassword: string) {
    const tokenHash = this.hashToken(token);
    const stored = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });

    if (!stored || stored.used || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Link de recuperação inválido ou expirado');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    const [user] = await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: stored.userId }, data: { passwordHash } }),
      this.prisma.passwordResetToken.update({ where: { id: stored.id }, data: { used: true } }),
      // Redefinir a senha encerra todas as sessões ativas, por segurança —
      // inclusive os acessos concedidos a apps via MCP (tokens de 90 dias):
      // quem redefine a senha por suspeita de invasão espera tirar todo mundo.
      this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revoked: false },
        data: { revoked: true },
      }),
      this.prisma.mcpToken.updateMany({
        where: { userId: stored.userId, revoked: false },
        data: { revoked: true },
      }),
    ]);
    // Senha nova: libera o login caso a conta estivesse bloqueada por tentativas erradas.
    this.loginAttempts.reset(normalizeEmail(user.email));

    return { message: 'Senha redefinida com sucesso' };
  }

  /**
   * Busca pelo e-mail normalizado. O segundo passo (sem diferenciar
   * maiúsculas) cobre contas criadas antes da normalização, cujo e-mail pode
   * ter sido salvo como "Maria@Email.com".
   */
  private async findUserByEmail(email: string) {
    const normalized = normalizeEmail(email);
    const exact = await this.prisma.user.findUnique({ where: { email: normalized } });
    if (exact) return exact;
    return this.prisma.user.findFirst({ where: { email: { equals: normalized, mode: 'insensitive' } } });
  }

  private async issueTokens(userId: string, email: string, role: string, rememberMe = false) {
    const payload: JwtPayload = { sub: userId, email, role };

    const accessToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_SECRET,
      expiresIn: ACCESS_EXPIRES_IN,
    });

    const refreshToken = crypto.randomBytes(64).toString('hex');
    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + refreshTokenDays(rememberMe) * DAY_MS),
      },
    });

    // Faxina em segundo plano: cada renovação (a cada ~15 min de uso) deixa um
    // token revogado pra trás, e a tabela só crescia. Vencidos e revogados há
    // mais de uma semana não servem pra mais nada.
    this.prisma.refreshToken
      .deleteMany({
        where: {
          userId,
          OR: [{ expiresAt: { lt: new Date() } }, { revoked: true, createdAt: { lt: new Date(Date.now() - 7 * DAY_MS) } }],
        },
      })
      .catch(() => undefined);

    return { accessToken, refreshToken };
  }

  // HMAC com o JWT_SECRET: um código de 6 dígitos tem só 1M de combinações,
  // então um hash simples vazado seria quebrado na hora. O e-mail entra na conta
  // pra um código enviado ao endereço antigo não confirmar o novo.
  private hashCode(user: { id: string; email: string }, code: string): string {
    return this.hmac(`${user.id}:${user.email}:${code}`);
  }

  // Derivado do hash da senha (com sal novo a cada cadastro): refazer o cadastro
  // muda o token, e o de quem cadastrou antes deixa de valer.
  private signupToken(user: { id: string; passwordHash: string }): string {
    return this.hmac(`signup:${user.id}:${user.passwordHash}`);
  }

  private hmac(value: string): string {
    return crypto
      .createHmac('sha256', process.env.JWT_SECRET ?? '')
      .update(value)
      .digest('hex');
  }

  private safeEqualHex(expected: string, received: string | undefined): boolean {
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(received ?? '', 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
