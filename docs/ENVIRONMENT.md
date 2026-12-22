# Variáveis de Ambiente

## Backend (`backend/.env`)

| Variável | Descrição | Exemplo |
|---|---|---|
| `DATABASE_URL` | Connection string do PostgreSQL (Neon em produção) | `postgresql://user:pass@host:5432/db?schema=public` |
| `JWT_SECRET` | Segredo para assinar o access token | string aleatória forte |
| `JWT_EXPIRES_IN` | Duração do access token | `15m` |
| `JWT_REFRESH_SECRET` | Segredo adicional reservado para uso futuro em estratégias de refresh assinado | string aleatória forte |
| `JWT_REFRESH_EXPIRES_IN` | Duração do refresh token | `7d` |
| `PORT` | Porta HTTP da API | `3001` |
| `NODE_ENV` | Ambiente de execução | `development` \| `production` |
| `FRONTEND_URL` | Base usada para montar o link de redefinição de senha no e-mail (CORS já é aberto via `origin: true`) | `https://usepoupay.com.br` |
| `RESEND_API_KEY` | Chave da API do [Resend](https://resend.com) para o e-mail transacional. **Obrigatório em produção no Render**: o plano gratuito bloqueia saída SMTP (25/465/587). Quando definida, `SMTP_*` é ignorado | `re_...` |
| `MAIL_FROM` | Remetente do Resend; o domínio precisa estar verificado no Resend | `PouPay <no-reply@usepoupay.com.br>` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | Servidor SMTP do e-mail transacional (código de verificação e recuperação de senha). Sem `SMTP_HOST` o e-mail só é logado no console | `smtp.gmail.com` / `587` / `false` |
| `SMTP_USER` / `SMTP_PASS` | Credenciais SMTP. No Gmail, `SMTP_PASS` é uma **senha de app** (exige verificação em 2 etapas) | `usepoupay@gmail.com` |
| `SMTP_FROM` | Remetente exibido (o Gmail força o endereço da conta autenticada) | `PouPay <usepoupay@gmail.com>` |
| `THROTTLE_TTL` | Janela do rate limit (segundos) | `60` |
| `THROTTLE_LIMIT` | Máximo de requisições por janela | `100` |
| `WHATSAPP_ACCESS_TOKEN` | Token de acesso do app WhatsApp Cloud API (Meta for Developers) | gerado via "System User" |
| `WHATSAPP_PHONE_NUMBER_ID` | ID do número do WhatsApp associado ao app | painel do produto WhatsApp |
| `WHATSAPP_APP_SECRET` | App Secret (App Settings → Basic) — valida a assinatura HMAC dos webhooks | — |
| `WHATSAPP_VERIFY_TOKEN` | String qualquer escolhida por você, repetida na configuração do webhook no dashboard da Meta | string aleatória |
| `TWILIO_ACCOUNT_SID` | Account SID da Twilio (alternativa à Meta direta; webhook em `POST /api/whatsapp/twilio`) | console.twilio.com |
| `TWILIO_AUTH_TOKEN` | Auth Token da Twilio — valida `X-Twilio-Signature` e autentica o envio. Secreto | console.twilio.com |
| `TWILIO_WHATSAPP_FROM` | Número WhatsApp da Twilio que responde (sandbox: `+14155238886`) | Messaging → Try it out → WhatsApp |
| `TWILIO_WEBHOOK_URL` | URL pública **exata** colada no console da Twilio (a assinatura é calculada sobre ela) | `https://<backend>.onrender.com/api/whatsapp/twilio` |
| `WHATSAPP_PUBLIC_NUMBER` | Opcional. Número do PouPay no WhatsApp, usado no botão "Abrir o WhatsApp" do vínculo. Sem ele, usa `TWILIO_WHATSAPP_FROM`; sem nenhum, a tela mostra só o código | `5511999999999` |
| `WHATSAPP_CRON_SECRET` | Segredo do endpoint `POST /api/whatsapp/digest` (resumo diário). O workflow `.github/workflows/whatsapp-digest.yml` o envia no header `x-cron-secret`; use o mesmo valor no *secret* `WHATSAPP_CRON_SECRET` do repositório. Secreto | string aleatória longa |
| `TRANSCRIPTION_API_KEY` | Chave do serviço de transcrição de áudio (opcional). Sem ela o bot responde que ainda não ouve áudios. Secreta | console.groq.com (grátis) ou platform.openai.com |
| `TRANSCRIPTION_API_URL` | Endpoint compatível com a OpenAI (opcional; default OpenAI) | `https://api.groq.com/openai/v1/audio/transcriptions` |
| `TRANSCRIPTION_MODEL` | Modelo de transcrição (opcional; default `whisper-1`) | `whisper-large-v3-turbo` (Groq) |
| `ANTHROPIC_API_KEY` | Chave da API da Anthropic, usada pra interpretar as mensagens/fotos do WhatsApp | console.anthropic.com |
| `ANTHROPIC_MODEL` | Modelo usado na interpretação (opcional, tem default) | `claude-sonnet-5-5` |

Veja `backend/.env.example` para o arquivo pronto para copiar.

> O módulo MCP (`backend/src/mcp/`, ver `docs/ARCHITECTURE.md`) não precisa de nenhuma variável nova — os tokens usam `crypto.randomBytes` + hash (igual ao refresh token do JWT) e a tela de consentimento reaproveita o `FRONTEND_URL` já existente.

## Frontend (`frontend/.env.local`)

| Variável | Descrição | Exemplo |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | URL base da API (incluindo `/api`) | `http://localhost:3001/api` |
| `API_PROXY_TARGET` | (opcional, só frontend) origem do backend. Ativa o rewrite `/api-proxy/*` → `<alvo>/api/*` | `https://poupay-api.onrender.com` |

**Refresh token em cookie httpOnly (first-party):** em produção, defina na Vercel `API_PROXY_TARGET=<URL do backend, sem /api>` e `NEXT_PUBLIC_API_URL=/api-proxy`. Com a API sob a mesma origem do site, o refresh token trafega só no cookie `poupay_rt` (httpOnly, Secure, SameSite=Lax) e sai do JSON/localStorage. Sem essas variáveis o comportamento antigo continua (token no corpo). O backend aceita `REFRESH_COOKIE_PATH` (padrão `/api-proxy/auth`).

Veja `frontend/.env.example` para o arquivo pronto para copiar.

> Variáveis prefixadas com `NEXT_PUBLIC_` ficam expostas no bundle do navegador — nunca coloque segredos nelas.
