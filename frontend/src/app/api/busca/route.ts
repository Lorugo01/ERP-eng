import { AuthError, requireContext } from "@orcaeng/backend/auth/session";
import { buscarCatalogo } from "@orcaeng/backend/search";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

/**
 * Busca do catalogo.
 *
 * GET /api/busca?q=alvenaria+un:m2&tipo=composicao&pagina=1
 *
 * A organizacao vem sempre da sessao, nunca da query string: aceitar
 * organizationId do cliente seria entregar o catalogo proprio de qualquer
 * outra empresa para quem trocasse o parametro na URL.
 */
const paramsSchema = z.object({
  q: z.string().max(300).default(""),
  tipo: z.enum(["composicao", "insumo"]).default("composicao"),
  pagina: z.coerce.number().int().min(1).max(200).default(1),
  porPagina: z.coerce.number().int().min(1).max(100).default(25),
});

export async function GET(request: NextRequest) {
  let contexto;
  try {
    contexto = await requireContext(request.headers);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ erro: error.message }, { status: error.status });
    }
    throw error;
  }

  const parsed = paramsSchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );

  if (!parsed.success) {
    return NextResponse.json({ erro: "Parâmetros de busca inválidos." }, { status: 400 });
  }

  const resposta = await buscarCatalogo({
    consulta: parsed.data.q,
    organizationId: contexto.organizationId,
    tipo: parsed.data.tipo,
    pagina: parsed.data.pagina,
    porPagina: parsed.data.porPagina,
  });

  return NextResponse.json(resposta, {
    // Resultado depende da sessao; nenhum cache compartilhado deve guardar.
    headers: { "Cache-Control": "private, no-store" },
  });
}
