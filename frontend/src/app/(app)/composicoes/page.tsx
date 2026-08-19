import type { Metadata } from "next";

import { PageHeader } from "@/components/app-shell/page-header";
import { CatalogoBrowser } from "@/components/catalogo/catalogo-browser";

export const metadata: Metadata = { title: "Composições" };

export default function ComposicoesPage() {
  return (
    <>
      <PageHeader
        titulo="Composições"
        descricao="Catálogo das bases oficiais e das composições próprias da sua organização."
      />

      <div className="p-6">
        <CatalogoBrowser />
      </div>
    </>
  );
}
