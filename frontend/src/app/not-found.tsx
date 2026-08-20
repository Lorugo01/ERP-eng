import Link from "next/link";

export default function NaoEncontrado() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Página não encontrada</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Esse endereço não existe neste banco. Se você veio de um orçamento antigo,
        abra Projetos e escolha o orçamento atual.
      </p>
      <Link href="/" className="text-sm font-medium underline-offset-4 hover:underline">
        Ir para o painel
      </Link>
    </div>
  );
}
