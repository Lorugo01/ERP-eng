# Modelo de dados

Schema completo em `backend/prisma/schema.prisma`. Este documento explica as
decisões que não são óbvias lendo o arquivo.

## Grupos de entidades

```
Autenticação      User · Session · Account · Verification
Multi-tenant      Organization · Member · Invitation
Bases de preço    PriceBase · PriceBaseRelease · Price
Catálogo          Input · Composition · CompositionItem
Orçamento         Project · Budget · BudgetNode · Revision
Filtros           SavedFilter · FilterMemory
Auditoria         AuditLog
```

## Convenções

| Regra | Motivo |
| --- | --- |
| Valor monetário é `Decimal(18,6)`, nunca `Float` | Ponto flutuante acumula erro de centavo em soma de milhares de linhas |
| Coeficiente é `Decimal(18,8)` | SINAPI e SICRO publicam consumo com 8 casas |
| Percentual guardado como percentual | `25.5` significa 25,5%. Guardar `0.255` convida a erro de escala na leitura |
| Enums em português | São vocabulário de domínio e aparecem na interface |

## Bases de preço

`PriceBase` é o catálogo (SINAPI, SICRO). `PriceBaseRelease` é uma publicação
específica, com chave composta por **base + UF + ano + mês + desoneração** —
porque o SINAPI publica, todo mês, um arquivo por UF em duas versões (com e sem
desoneração da folha).

`Price` liga uma publicação a um insumo ou a uma composição. Um insumo tem um
preço diferente em cada publicação, e é isso que permite comparar orçamentos de
meses distintos.

O `sourceChecksum` guarda o SHA-256 do arquivo importado. Reimportar a mesma
planilha é detectado e ignorado sem `--force`.

**A base é compartilhada entre organizações.** SINAPI é dado público; duplicar
cem mil linhas por cliente não traria benefício. O que é privado são as
composições próprias, que carregam `organizationId`.

## Catálogo

`Input` (insumo) e `Composition` seguem o mesmo padrão: `priceBaseId` preenchido
quando vêm de uma base oficial, `organizationId` preenchido quando são próprios
da organização. Os dois `@@unique` (`[priceBaseId, code]` e
`[organizationId, code]`) garantem que o código não se repita dentro do seu
escopo, sem impedir que uma organização use o mesmo código de uma base oficial.

`CompositionItem` liga uma composição ao seu componente, que é **ou** um insumo
**ou** uma subcomposição — nunca os dois. É essa recursividade que faz uma
composição de alvenaria conter argamassa, que por sua vez é composta de cimento,
areia e mão de obra.

`Input.laborRegime` (`HORISTA` / `MENSALISTA`) determina qual percentual de
encargos sociais o motor aplica sobre aquele insumo. Só faz sentido em insumos de
mão de obra.

## Orçamento

`Project` agrupa versões. `Budget` é uma versão, identificada por
`@@unique([projectId, version])`, com `parentBudgetId` apontando para a versão de
origem quando foi criada como cópia.

Um orçamento aprovado não volta a ser editável: a proposta enviada ao cliente
continua sendo exatamente o que ele recebeu. Para mudar, cria-se a próxima
versão a partir dela.

Cada `Budget` carrega os parâmetros do cálculo — `bdiMode`, `bdiPercent`,
encargos horista e mensalista, modo e escala de arredondamento. Ficam no
orçamento, não numa configuração global, porque duas propostas da mesma empresa
podem ter BDIs diferentes.

`totalDirectCost` e `totalWithBdi` são **cache**. A fonte da verdade é o motor de
cálculo; esses campos existem para listar orçamentos sem recalcular a árvore
inteira em cada card.

### BudgetNode: uma tabela para a árvore inteira

Etapa, subetapa e item são o mesmo modelo, diferenciados por `kind`
(`GROUP` / `ITEM`). Não há limite de profundidade, e mover um item entre etapas
é trocar o `parentId`.

`path` é o caminho materializado (ex.: `001.003.002`). Ordenar por `path`
devolve a árvore já na ordem de exibição, e um filho sempre vem depois do pai —
o que permite achatar a árvore, calcular níveis e resolver ancestrais numa única
passada, sem recursão.

`unitCostSnapshot` é o campo mais importante do modelo:

> O custo unitário é **congelado** no momento em que o item entra no orçamento.
> Atualizar a base oficial nunca altera um orçamento existente em silêncio.

Sem isso, o orçamento entregue ao cliente mudaria sozinho quando a Caixa
publicasse a referência do mês seguinte. A atualização de preços é uma ação
explícita, que mostra o diff antes de aplicar.

`priceReleaseId` registra de qual publicação aquele snapshot saiu, o que permite
responder "este item está com preço de qual mês?".

`reviewStatus` (`PENDENTE` / `APROVADO` / `DIVERGENTE`) é a etiqueta de
conferência por item, e `Revision` guarda o histórico de mudanças de status com
comentário.

## Filtros

`SavedFilter` é explícito: o usuário nomeia o filtro e o reutiliza, podendo
compartilhar com a equipe (`isShared`). `FilterMemory` é implícito: guarda o
último filtro aplicado por usuário em cada orçamento, para que reabrir a tela
devolva a visão anterior.

Os dois guardam a consulta como JSON `{ consulta: string }` — só a string do
command palette. O parser reconstrói tokens e texto livre na leitura, então mudar
a gramática não exige migração de dados.

## Migrations

```bash
npm run db:migrate            # cria e aplica em desenvolvimento
npm run db:deploy             # aplica em produção
npm run db:reset              # derruba e recria (destrutivo)
```

A partir do Prisma 7 a `url` não fica no `schema.prisma`. O CLI lê de
`backend/prisma.config.ts` e o runtime recebe um driver adapter em
`backend/src/db.ts`.
