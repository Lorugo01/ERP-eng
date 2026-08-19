# Motor de cálculo

Código em `backend/src/calc/`. Exposto como `@orcaeng/backend/calc`.

## Contrato do módulo

Três regras valem para tudo aqui dentro:

1. **Sem I/O.** Nenhum acesso a banco, rede ou variável de ambiente. O motor
   recebe mapas em memória e devolve resultado.
2. **Sem ponto flutuante** em valor monetário ou coeficiente. Tudo passa por
   `decimal.js`.
3. **Sem arredondamento implícito.** Todo arredondamento passa por `round()`.

Isso é o que permite rodar o mesmo motor no servidor (fonte da verdade) e no
navegador (feedback imediato ao digitar), com a garantia de que os dois chegam
ao mesmo centavo.

## Por que decimal.js

`0.1 + 0.2 === 0.30000000000000004`. Num orçamento com três mil linhas, o erro
acumulado aparece como divergência de reais no total — e a primeira coisa que o
cliente faz é conferir a soma na planilha dele.

Valores atravessam a fronteira servidor → cliente como **string** decimal, nunca
como `number`. A conversão para `Number` acontece apenas na formatação para
exibição (`frontend/src/lib/format.ts`).

## Custo unitário de composição

```ts
import { computeCompositionUnitCost } from "@orcaeng/backend/calc";

const custo = computeCompositionUnitCost("comp-alvenaria", {
  compositions,          // Map<string, CalcComposition>
  inputs,                // Map<string, CalcInput>
  socialCharges: { horista: 114.5, mensalista: 79.4 },
  rounding: { mode: "HALF_UP", scale: 2 },
});
```

A resolução é recursiva: uma composição de alvenaria contém argamassa, que
contém cimento, areia e pedreiro. Cada composição é resolvida **uma única vez**
por chamada (memoização), então reuso pesado não multiplica o custo.

### Encargos sociais

Incidem apenas sobre insumos de categoria `MAO_DE_OBRA`, e o percentual depende
do regime:

```
preço efetivo do insumo = preço × (1 + encargos% / 100)
```

Quando o regime não está informado, assume-se `HORISTA` — o caso dominante em
composição de obra e o mais conservador, porque o percentual é maior nas tabelas
SINAPI.

### Ciclos

Se A contém B que contém A, a recursão travaria. O motor detecta o ciclo e lança
`CalcError("CICLO_COMPOSICAO")` **com o caminho completo** (`A -> B -> A`), que é
muito mais útil do que um stack overflow.

### Arredondamento por nível

Por padrão (`roundSubCompositions: true`), cada subcomposição é arredondada antes
de entrar no cálculo da composição pai — é assim que as bases oficiais publicam,
e é o que faz o número bater com a planilha do SINAPI. Orçamentos que exigem
precisão plena podem desligar a opção.

### Memória de cálculo

`computeCompositionBreakdown` devolve o mesmo custo mais a lista linha a linha
(coeficiente, preço unitário, total). É o antídoto para a sensação de caixa
preta: o orçamentista consegue mostrar ao cliente de onde veio cada centavo.

## Totais do orçamento

```ts
import { computeBudgetTotals } from "@orcaeng/backend/calc";

const totais = computeBudgetTotals(nodes, {
  bdiMode: "GLOBAL",
  bdiPercent: "22",
  rounding: { mode: "HALF_UP", scale: 2 },
});

totais.totalDirectCost;         // "184320.55"
totais.totalWithBdi;            // "224871.07"
totais.nodes.get(id)?.sharePercent;  // participação no custo direto
```

O algoritmo tem três fases:

1. **Validação** — todo `parentId` existe e não há ciclo na árvore.
2. **Itens** — `quantidade × custo unitário`, depois BDI.
3. **Propagação** — soma de baixo para cima, ordenando por profundidade
   decrescente.

A propagação é iterativa, não recursiva: orçamentos reais chegam a milhares de
nós e a pilha de recursão não é um limite que valha a pena arriscar.

### BDI

| Modo | Comportamento |
| --- | --- |
| `GLOBAL` | O percentual do orçamento vale para todos os itens; `bdiPercentOverride` é ignorado |
| `POR_ITEM` | Cada item pode ter seu próprio percentual; sem override, cai no do orçamento |

O BDI é aplicado item a item, não uma vez no total. Matematicamente dá o mesmo
resultado, mas permite mostrar o preço de venda de cada linha — que é o que o
cliente pede quando questiona um item específico.

Para grupos, `appliedBdiPercent` é deduzido dos totais já somados
(`withBdi / direct - 1`), representando o BDI médio efetivo daquela etapa.

## Erros

`CalcError` carrega um código e o contexto do problema:

| Código | Quando |
| --- | --- |
| `CICLO_COMPOSICAO` | Composição que contém a si mesma, direta ou indiretamente |
| `CICLO_ARVORE` | Ciclo no `parentId` dos nós do orçamento |
| `NO_ORFAO` | Nó aponta para um pai que não está no conjunto |
| `COMPOSICAO_NAO_ENCONTRADA` / `INSUMO_NAO_ENCONTRADO` | Referência ausente nos mapas |
| `COMPONENTE_INVALIDO` | Componente aponta para insumo e composição ao mesmo tempo, ou para nenhum |
| `VALOR_INVALIDO` | Quantidade negativa |

Na árvore do orçamento, o cliente captura essas exceções e mantém o último total
válido: uma árvore momentaneamente inconsistente durante a edição não deve
apagar o número da tela — e o servidor recusaria a operação de qualquer forma.

## Testes

```bash
npm test
```

A suíte cobre composição recursiva, detecção de ciclo, encargos por regime,
modos de BDI, políticas de arredondamento e propagação em árvore. Por ser um
módulo puro, não precisa de banco nem de mocks.
