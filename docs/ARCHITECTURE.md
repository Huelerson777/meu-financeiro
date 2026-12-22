# Arquitetura

## Visão geral

```
┌─────────────┐      HTTPS/JSON       ┌──────────────┐      SQL       ┌──────────────┐
│   Next.js   │  ───────────────────▶ │    NestJS    │ ─────────────▶ │  PostgreSQL  │
│  (Vercel)   │ ◀─────────────────── │   (Render)   │ ◀───────────── │    (Neon)    │
└─────────────┘                       └──────────────┘                └──────────────┘
```

O frontend nunca acessa o banco diretamente — toda regra de negócio vive no backend. O frontend é responsável apenas por apresentação, estado de UI e cache de dados (TanStack Query).

## Backend — Clean Architecture em camadas

Cada módulo de domínio segue o mesmo fluxo de responsabilidade, sempre na mesma direção:

```
Controller → Service → Repository → PrismaService → PostgreSQL
   (HTTP)     (regras)   (acesso a dados)
```

- **Controller**: só lida com HTTP (rotas, status codes, Swagger). Não contém regra de negócio.
- **Service**: contém as regras de negócio (validações de domínio, autorização de posse de recurso, cálculos). Não conhece o Prisma diretamente.
- **Repository**: única camada que fala com o Prisma. Isola queries e facilita troca de ORM/banco no futuro.
- **DTOs** (`dto/*.ts`): contrato de entrada validado com `class-validator`. Nunca aceitar o `any` do body diretamente.

Essa separação está implementada de ponta a ponta no módulo `accounts/` — use-o como gabarito. Hoje só `accounts/` e `users/` têm Repository; nos demais módulos o Service usa o `PrismaService` direto. Ao mexer num módulo existente, siga o padrão dele.

### Como implementar um novo módulo

Todos os módulos de domínio atuais estão implementados. Para criar outro (`<modulo>`):

1. **DTOs** (`<modulo>/dto/`): `create-<item>.dto.ts`, `update-<item>.dto.ts`, cada campo com decorators do `class-validator` (veja `accounts/dto/create-account.dto.ts` como exemplo).
2. **Repository** (`<modulo>.repository.ts`): métodos `create`, `findManyPaginated`, `findById`, `update`, `delete`, sempre recebendo `userId` e filtrando por ele (nunca confie em IDs vindos do client sem checar posse).
3. **Service** (`<modulo>.service.ts`): injete o repository e implemente as regras de negócio. Lance `NotFoundException` / `ForbiddenException` / `BadRequestException` conforme o caso.
4. **Controller**: endpoints REST padrão (`POST /`, `GET /` paginado, `GET /:id`, `PATCH /:id`, `DELETE /:id`), protegidos com `@UseGuards(JwtAuthGuard)` e usando `@CurrentUser()` para obter o usuário autenticado.
5. **Module**: registre `Controller`, `Service` e `Repository` nos arrays `controllers`/`providers` e importe o módulo em `app.module.ts`.
6. **Testes**: replique `accounts/accounts.service.spec.ts` mockando o repository.

O padrão de paginação/pesquisa/ordenação já está pronto e reutilizável em `common/dto/pagination-query.dto.ts` — todo módulo de listagem deve usá-lo.

## Segurança implementada

- **Autenticação**: JWT de curta duração (access token, 15 min) + refresh token rotativo (hash SHA-256 armazenado no banco, nunca o token em texto puro). A cada uso, o refresh token antigo é revogado e um novo é emitido.
- **Senhas**: hash com bcrypt (10 rounds).
- **Autorização de recurso**: todo Service que manipula um recurso (`accounts`, e o mesmo padrão deve ser seguido nos demais) verifica se `resource.userId === user.id` antes de permitir leitura/escrita — previne IDOR.
- **Validação**: `ValidationPipe` global com `whitelist: true` e `forbidNonWhitelisted: true` — qualquer campo não declarado no DTO é rejeitado.
- **HTTP hardening**: Helmet (cabeçalhos de segurança) e CORS restrito à origem do frontend.
- **Rate limiting**: `@nestjs/throttler` configurado globalmente via variáveis de ambiente.
- **Padronização de erros**: `HttpExceptionFilter` global garante um formato único de erro em toda a API.

## Frontend — organização

- `app/`: rotas do App Router, agrupadas em `(auth)` (login/registro, layout sem sidebar) e `(dashboard)` (área logada, com sidebar + topbar).
- `components/ui/`: biblioteca de componentes própria (Button, Card, Input, Badge, Skeleton...), sem dependência de uma lib de UI externa fechada — fácil de estender.
- `services/`: uma função por chamada de API, sempre passando pela instância central `services/api.ts` (Axios com refresh automático de token em 401).
- `stores/`: estado global mínimo via Zustand (sessão/autenticação). Estado de servidor (dados remotos) vive no TanStack Query, não no Zustand.
- `hooks/`: um hook por recurso (`use-accounts`, `use-dashboard`), encapsulando a chamada TanStack Query — as páginas não chamam `services/` diretamente.

## Fluxo de autenticação (frontend ↔ backend)

1. Usuário envia e-mail/senha em `/login` → `POST /api/auth/login`.
2. Backend retorna `{ accessToken, refreshToken }`; frontend guarda em `useAuthStore` (persistido).
3. Toda requisição subsequente injeta `Authorization: Bearer <accessToken>` via interceptor do Axios.
4. Se a API responder 401 (token expirado), o interceptor chama `POST /api/auth/refresh` automaticamente, obtém um novo par de tokens e refaz a requisição original — o usuário não percebe a renovação.
5. Se o refresh também falhar (refresh token revogado/expirado), o usuário é deslogado (`useAuthStore.logout()`), enviando-o de volta ao login.
6. Um logoff automático por inatividade (`hooks/use-idle-logout.ts`) desloga depois de 15 min sem interação — e essa checagem sobrevive a fechar a aba, já que a última atividade fica marcada em `stores/last-activity-store.ts` e é conferida de novo ao reabrir o app.

### Roteamento de sessão no edge (`frontend/middleware.ts`)

Junto com os tokens, `useAuthStore.setTokens()` seta um cookie leve (`ff_session`, só um marcador — nunca o token) via `utils/session-cookie.ts`, com validade igual à do refresh token real (7 dias, ou 28 se "lembrar de mim"). O `middleware.ts` lê só a presença desse cookie, sem chamar o backend, pra decidir no edge, antes de qualquer render:

- `/` → manda pra `/dashboard` (com cookie) ou `/login` (sem).
- Qualquer rota fora de `/login`, `/register`, `/forgot-password`, `/reset-password` → exige o cookie, senão redireciona pra `/login`.
- `/login`/`/register` com cookie presente → redireciona pra `/dashboard` (evita mostrar o formulário de novo pra quem já está logado).

Isso é só uma camada de UX/roteamento — **não substitui** a autenticação real. O `AuthGuard` client-side e o JWT validado pelo backend continuam sendo a autoridade final; se o token/refresh for inválido, a chamada de API falha, `logout()` roda (limpando o cookie também) e o usuário é enviado ao login mesmo que o cookie ainda existisse.

### Verificação de e-mail

Contas só passam a existir "de verdade" depois de confirmar o e-mail:

1. `POST /api/auth/register` cria o usuário (`emailVerifiedAt = null`, `emailVerificationRequired = true`), envia um código de 6 dígitos por e-mail e **não** devolve tokens — responde `{ requiresVerification, email, signupToken }` e o front vai para `/verify-email`.
2. `POST /api/auth/verify-email { email, code, signupToken }` confere o código (válido por 15 min, máx. 5 tentativas, guardado como HMAC com o `JWT_SECRET` em `email_verification_codes`), marca `emailVerifiedAt` e devolve `{ accessToken, refreshToken }`.
3. `POST /api/auth/resend-verification { email }` gera um código novo (intervalo mínimo de 60 s; resposta sempre igual, exista a conta ou não).
4. `POST /api/auth/login` de conta nova não verificada responde **403** com `code: "EMAIL_NOT_VERIFIED"` e um `signupToken` (e reenvia o código); o front leva para `/verify-email`.
5. Se alguém tenta se cadastrar com um e-mail que nunca foi confirmado, o cadastro é refeito em cima dele (evita "queimar" o e-mail de outra pessoa). O `signupToken` muda junto, então o código só ativa a senha de quem fez aquele cadastro.

**Contas anteriores à feature** (`emailVerificationRequired = false`, definido pela migration) não são bloqueadas: entram normalmente e, enquanto `emailVerifiedAt` for `null`, o app mostra um popup de "verificação pendente" (`components/auth/email-verification-prompt.tsx`, montado no `AuthGuard`) com o mesmo fluxo de código. Trocar o e-mail em `PATCH /users/me` zera `emailVerifiedAt`, marca `emailVerificationRequired = false` (conta em uso, não cadastro pendente) e o popup volta. Essas contas confirmam só com o código.

O envio usa o `MailService` (SMTP — ver `docs/ENVIRONMENT.md`).

### Vínculo do WhatsApp

O número nunca é digitado. `POST /api/users/me/whatsapp` gera um código `POUPAY-XXXX-XXXX` (15 min, uso único, guardado como HMAC em `whatsapp_link_codes`), a pessoa o envia do próprio WhatsApp e o webhook assinado vincula o remetente. Um número só pertence a uma conta: quem prova a posse o tira da anterior. Desvincula por `DELETE /api/users/me/whatsapp` ou respondendo "desvincular".

### Pagamentos: valores e meses que não podem ser deduzidos depois

- `installments.credit_applied`: parte da parcela que um crédito/estorno abateu ao pagar a fatura. O que saiu da conta é `amount - credit_applied` (`common/utils/paid-amount.ts`); use sempre isso para saldo, extrato e gasto pago, nunca só `amount`. Desfazer zera o campo e o crédito volta a valer na fatura. Um crédito que já abateu pagamento não pode ser excluído.
- `transactions.recurring_month` (`YYYY-MM`): mês da conta fixa a que o lançamento pertence. `date` vira a data do pagamento, que pode cair em outro mês; para saber se o mês já foi gerado ou pulado, vale o `recurring_month`.

## MCP — lançamentos via Claude (`backend/src/mcp/`)

Servidor MCP remoto que permite lançar dados no PouPay direto de uma conversa com o Claude (colando/anexando planilha, extrato bancário ou nota da B3) — a interpretação do arquivo acontece na própria conversa; o backend só expõe operações estruturadas de leitura/escrita que reaproveitam os Services de domínio já existentes **em processo** (sem HTTP interno), na mesma linha das integrações `whatsapp/` e `transactions/transaction-parser.service.ts` (que fazem o caminho inverso: o backend chama a Anthropic API).

```
Claude (cliente MCP) ──HTTPS/OAuth──▶ POST /mcp (guard + tools) ──▶ TransactionsService, AccountsService,
                                                                     CategoriesService, CardsService,
                                                                     InvestmentsService, InstallmentPurchasesService
```

**Autenticação — OAuth 2.1 mínimo (exigido pela spec de MCP remoto):**

1. O Claude descobre o authorization server via `GET /.well-known/oauth-authorization-server` (e `oauth-protected-resource`, quando recebe 401 sem token).
2. Se registra sozinho em `POST /mcp/oauth/register` (Dynamic Client Registration) — sem secret, é um cliente público (PKCE).
3. `GET /mcp/oauth/authorize` valida `client_id`/`redirect_uri` e redireciona pro frontend (`/mcp/authorize`), que pede login (se preciso) e mostra a tela de consentimento.
4. Ao autorizar, o frontend (já autenticado pelo JWT normal) chama `POST /api/mcp/oauth/consent`, que gera um authorization code de uso único.
5. O Claude troca esse code por um access+refresh token em `POST /mcp/oauth/token` (com verificação PKCE). Esse token funciona como um Personal Access Token de verdade: só o hash SHA-256 fica no banco (`McpToken`), nunca o valor em texto puro — mesmo padrão do `RefreshToken` do JWT — e é revogável/rotacionado a cada refresh.

Todas essas rotas ficam **fora** do prefixo global `/api` (ver `app.setGlobalPrefix` em `main.ts`), exceto `mcp/oauth/consent` — o único endpoint chamado já autenticado pela sessão normal do navegador.

**O endpoint `/mcp` em si** é protegido pelo `McpTokenGuard` (valida o access token OAuth) e implementado em modo *stateless* com `@modelcontextprotocol/sdk` (`Server` + `StreamableHTTPServerTransport` novos a cada requisição — sem sessão nem stream de servidor guardados em memória, o que evita problemas com múltiplas instâncias do Render). As tools (`list_accounts`, `create_transaction`, `create_transactions_batch`, `create_investment_position`, etc. — ver `mcp-tool-definitions.ts`/`mcp-tools.service.ts`) nunca confiam num id que o Claude mandou além do que o próprio Service já valida (`ensureAccountOwnership` e afins).

## Extensibilidade futura (sem reescrever a arquitetura)

- **Múltiplos usuários / famílias**: adicionar tabela `Workspace` e `WorkspaceMember`, com `workspaceId` nas tabelas de domínio no lugar de `userId` direto — os Repositories já isolam esse detalhe.
- **Planos Premium**: campo `plan` já existe em `User`; basta um `PremiumGuard` reutilizando o padrão do `RolesGuard`.
- **IA para classificação/insights**: novo módulo `ai/` que consome os dados via os Services existentes (não acessa o Prisma diretamente), preservando a camada de domínio.
- **Open Finance / OFX / CSV / PIX**: novos endpoints em `transactions/import/`, reaproveitando o `TransactionsService` para persistência.
