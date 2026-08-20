export interface FiltroSalvoDTO {
  id: string;
  nome: string;
  consulta: string;
  escopo: "ORGANIZACAO" | "PROJETO";
  compartilhado: boolean;
  projectId: string | null;
  proprio: boolean;
}
