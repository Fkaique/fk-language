# Roteiro de apresentação — FK Language

Duração sugerida: **8–10 minutos** + perguntas. Preparar antes:
`pnpm install && pnpm build` e deixar `node dist/cli.js --help` testado.

## 1. Abertura (1 min)

- “FK Language é uma linguagem imperativa, tipada estaticamente, com fonte
  `.fkl`, compilada para JavaScript e executada em Node.”
- Mostrar o pipeline: **lexer → parser → AST → semântica → codegen →
  runtime**. Cada fase é um módulo testado isoladamente.

## 2. Demonstração principal (2–3 min)

```bash
printf "7\n8\n5\n9\n" | node dist/cli.js exemplos/media-ponderada.fkl
```

- Saída: notas pedidas uma a uma, `Média ponderada: 7.4`, `Aprovado`.
- Apontar no fonte o que exercita o enunciado: arrays (`notas`, `pesos`),
  `para`, `leia(notas[i])`, `se` aninhado para o conceito, `escreva` com
  vários argumentos.
- Mostrar o gerado: `node dist/cli.js exemplos/media-ponderada.fkl --emitir-js`
  e destacar `__dividirReal` (a decisão de tipo veio da semântica) e o
  `let` confinado de cada escopo.

## 3. Como funciona por dentro (3 min)

Ordem curta, um gesto por arquivo:

1. `src/lexer.ts` — Moo: regex por token; a ordem das regras importa
   (`>=` antes de `>`); comentários/espaços filtrados; todo token carrega
   `SourceLocation` (linha/coluna/offset). Erro léxico: guardar um
   `invalidos/01-lexico.fkl` para mostrar `caractere inválido` com posição.
2. `src/grammar.ne` + `src/ast/nodes.ts` — Nearley monta a AST nos
   pós-processadores; precedência por camadas (`||` → `&&` → relacional →
   adição → multiplicação → unário → primário). Mostrar o teste de
   precedência em `tests/parser.test.ts` só se houver tempo.
3. `src/semantics/verificador.ts` — tabela de símbolos com pilha de
   escopos; condição de `se`/laços precisa ser `bool`; única promoção
   `int → float`. Erro: `invalidos/03-semantico.fkl`.
4. `src/codegen/gerador-js.ts` + `src/runtime.ts` — o gerado chama um
   hospedeiro; divisão por zero e índice fora do array são
   `RuntimeError`, não `Infinity`/`undefined` silenciosos. Erro:
   `invalidos/04-execucao.fkl`.

## 4. Ferramentas: Flex/Bison × Moo/Nearley (1 min)

- O papel é o mesmo: **gerador de lexer por regex** (Flex → Moo) e
  **gerador de parser por gramática com ações** (Yacc/Bison → Nearley).
- Diferença assumida: Nearley é Earley (aceita recursão à esquerda;
  devolve todas as análises e exigimos exatamente uma), Bison é LALR(1).
- A escolha foi pelo ecossistema TypeScript pedido no início do projeto.

## 5. Testes e limites (1 min)

- `pnpm test`: suíte por módulo + integração + casos de arquivo
  (`tests/validos`, `tests/invalidos`) — mencionar a quantidade atual.
- Limites honestos: opcionais do enunciado (ternário, funções, matrizes)
  fora da v1; `int`/`float` viram `number` no JS (`2.0` imprime `2`);
  `--emitir-js` gera fragmento para o hospedeiro, não um script solto.

## 6. Perguntas prováveis (respostas curtas)

- **“Por que `Math.trunc`/`__dividirInteira`?”** Porque a spec manda
  `int/int` truncar; em JS, `7/2` daria `3.5`. O tipo vem da semântica.
- **“E se o índice for calculado e passar do fim?”** Erro de execução
  com a mensagem `índice fora dos limites: N (array tem M elementos)`.
- **“Terminal ou pipe?”** Os dois: a leitura é síncrona via
  `readSync(0)` com buffer de linhas; interativo pede Enter por linha.
- **“Onde entram funções/ternário?”** Seriam nós novos na AST + ramos nos
  `switch` exaustivos de semântica e codegen — a arquitetura já força
  esses lugares a existirem; ficou como trabalho futuro de propósito.
