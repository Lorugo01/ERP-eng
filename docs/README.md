# Documentação técnica do OrçaEng

Plataforma de orçamento de obras: bases oficiais de preço, composições próprias
e filtros avançados sobre a árvore do orçamento.

## Índice

| Documento | Para quê |
| --- | --- |
| [setup.md](./setup.md) | Subir o ambiente local do zero |
| [arquitetura.md](./arquitetura.md) | Como o repositório se organiza e por quê |
| [modelo-de-dados.md](./modelo-de-dados.md) | Entidades, relacionamentos e decisões do schema |
| [motor-de-calculo.md](./motor-de-calculo.md) | Regras de cálculo, precisão e arredondamento |
| [importacao-sinapi.md](./importacao-sinapi.md) | Importar planilhas oficiais |
| [busca-e-filtros.md](./busca-e-filtros.md) | Gramática do command palette e indexação |

## Convenções do projeto

- **Idioma**: identificadores de domínio em português (`orcamento`, `insumo`,
  `composicao`), infraestrutura em inglês (`prisma`, `session`, `adapter`).
  Comentários explicam a decisão, não o que a linha faz.
- **Dinheiro nunca é `number`**. Valores monetários e coeficientes trafegam como
  `string` decimal e são calculados com `decimal.js`. A conversão para `Number`
  acontece só na formatação para exibição.
- **Multi-tenant por consulta**: toda leitura recebe `organizationId` e filtra na
  cláusula `where`. Nunca "busca por id e confere depois" — isso vazaria a
  existência do registro pela diferença entre 403 e 404.
