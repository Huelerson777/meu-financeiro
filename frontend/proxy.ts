import { NextRequest, NextResponse } from 'next/server';

// Mesmo nome do cookie criado em utils/session-cookie.ts — mantido como
// string literal aqui (em vez de importado) porque este arquivo roda no
// servidor, antes da página, e não precisa de mais nada de lá.
//
// Isso NÃO é o mecanismo de autenticação real: é só um sinal de "este
// navegador tem uma sessão" pra decidir rotas no servidor, sem esperar o
// client hidratar o Zustand. Quem autentica de fato as chamadas de API é
// o JWT validado pelo backend a cada request; o AuthGuard client-side
// continua sendo a checagem definitiva (e desloga/limpa esse cookie se o
// token ou o refresh forem inválidos).
const SESSION_COOKIE_NAME = 'ff_session';

const PUBLIC_PATHS = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email'];

// Tela de consentimento do MCP (ver backend/src/mcp/) — precisa ficar
// acessível tanto logado quanto deslogado (a própria página decide o que
// mostrar), então não pode cair nem na regra de "exige sessão" nem na de
// "esconde de quem já tem sessão" usada pelas rotas de auth abaixo.
const NEUTRAL_PATHS = ['/mcp/authorize'];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (NEUTRAL_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const hasSession = request.cookies.has(SESSION_COOKIE_NAME);

  // "/" é a página de apresentação (app/page.tsx) para quem ainda não tem
  // sessão; quem já está logado segue direto pro painel.
  if (pathname === '/') {
    return hasSession ? NextResponse.redirect(new URL('/dashboard', request.url)) : NextResponse.next();
  }

  const isPublicPath = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (!hasSession && !isPublicPath) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (hasSession && isPublicPath) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Ignora assets do Next e arquivos estáticos comuns (caso um dia entrem
  // em frontend/public/) — evita que um <img> ou favicon vire redirect.
  // .glb: modelos 3D de public/models (sem isso viram redirect pro /login).
  matcher: ['/((?!api-proxy|_next/static|_next/image|favicon\\.ico|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|glb)$).*)'],
};
