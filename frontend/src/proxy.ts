import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * No Next 16 o antigo `middleware` passou a se chamar `proxy` e roda sempre
 * no runtime Node.
 *
 * Aqui fazemos apenas a checagem barata do cookie de sessao, para evitar
 * renderizar a aplicacao inteira antes de descobrir que o usuario nao esta
 * logado. A validacao real da sessao (e da organizacao ativa) continua em
 * requireContext, do lado do servidor — cookie presente nao e prova de sessao
 * valida.
 */
const ROTAS_PUBLICAS = ["/entrar", "/criar-conta"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const ehPublica = ROTAS_PUBLICAS.some(
    (rota) => pathname === rota || pathname.startsWith(`${rota}/`),
  );
  const temCookie = Boolean(getSessionCookie(request));

  if (!temCookie && !ehPublica) {
    const destino = new URL("/entrar", request.url);
    destino.searchParams.set("redirecionar", pathname);
    return NextResponse.redirect(destino);
  }

  // Nao redirecionar /entrar -> / so porque o cookie existe: cookie antigo
  // (banco/segredo trocado) e invalido, e requireContext manda de volta
  // para /entrar — loop de 307. A pagina de login confirma a sessao de verdade.

  return NextResponse.next();
}

export const config = {
  // Ignora assets, rotas de API (que se protegem sozinhas) e arquivos com
  // extensao, para nao pagar o custo do proxy em cada imagem.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.).*)"],
};
