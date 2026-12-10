# FK Language

**FK Language** é uma linguagem de programação educacional, tipada estaticamente,
cujo compilador (em TypeScript) traduz programas para JavaScript e os
executa em Node. Os arquivos-fonte usam a extensão **`.fkl`**.

```text
programa.fkl ─► lexer (Moo) ─► parser (Nearley) ─► AST
            ─► análise semântica ─► código JavaScript ─► runtime Node
```

## Como o projeto funciona

O compilador é uma sequência de etapas; cada uma recebe um artefato e
devolve outro, com erros próprios (sempre com `linha, coluna` quando
ligados a um trecho do fonte):

| Etapa | Entrada → Saída | Implementação |
|---|---|---|
| 1. Léxica | texto → tokens com posição | Moo (`src/lexer.ts`): regex por token; comentários/espaços filtrados; caractere inválido vira `LexError` |
| 2. Sintática | tokens → AST | Nearley (`src/grammar.ne` + `src/parser.ts`): gramática EBNF com pós-processadores que montam os nós; precedência por camadas de regras |
| 3. Semântica | AST → AST validada + mapa de tipos | tabela de símbolos com pilha de escopos + verificador (`src/semantics/`): nomes declarados, tipos de operadores/atribuições/condições/laços, tamanho/índices de arrays |
| 4. Código | AST + tipos → JavaScript | `src/codegen/gerador-js.ts`: emite um fragmento que chama o hospedeiro (`escreva`, `leia`, auxiliares de divisão/índice) |
| 5. Execução | JavaScript → saída no terminal | `src/runtime.ts` + `src/cli.ts`: leitura síncrona do stdin, escrita no stdout, erros de execução próprios (`RuntimeError`) |

Um exemplo atravessando o pipeline:

```text
fonte:            int x = 7 / 2;  escreva(x);
tokens (lexer):   int · identificador(x) · atribuir · inteiro(7) · dividir · inteiro(2) · ; · ...
AST (parser):     Programa → Declaracao(nome x, inicializador: Binario("/"))
semântica:        tipo da divisão registrado como int (logo, trunca)
JavaScript:       let x = __dividirInteira(7, 2);  escreva(x);
execução:         3
```

## Instalação e uso

**Pré-requisitos:** Node.js 20+ e `pnpm` (o lockfile do projeto é do pnpm).
Clone/baixe o repositório, entre na pasta dele e siga os passos:

1. **Instalar as dependências** (Moo, Nearley, TypeScript, Vitest):

   ```bash
   pnpm install
   ```

2. **(Opcional) Regenerar a gramática.** O arquivo gerado já está no
   repositório; rode isto apenas se você editar `src/grammar.ne`:

   ```bash
   pnpm grammar    # nearleyc: grammar.ne → src/grammar.generated.js
   ```

3. **Compilar o compilador** (TypeScript → `dist/`):

   ```bash
   pnpm build
   ```

4. **Rodar os testes** (unitários, integração e casos de arquivo):

   ```bash
   pnpm test
   pnpm typecheck  # só a checagem de tipos, sem emitir nada
   ```

5. **Rodar um programa `.fkl`** (compila e executa; a entrada de `leia`
   vem do terminal ou de um pipe):

```bash
node dist/cli.js exemplos/media-ponderada.fkl
# lê as 4 notas do terminal e imprime a média ponderada e a situação

node dist/cli.js exemplos/media-ponderada.fkl --emitir-js
# só imprime o JavaScript gerado (fragmento; ver "Limitações")
```

O atalho `pnpm cli <arquivo.fkl>` faz a mesma coisa.

#### Registrar o comando `fkc` na máquina (opcional)

O `package.json` já declara `"bin": { "fkc": "dist/cli.js" }`, mas isso
só vira comando de verdade com um link global **na máquina onde você
vai rodar** (uma vez por máquina):

```bash
pnpm build   # o bin aponta para dist/cli.js
npm link     # registra o comando fkc no diretório bin global
pnpm fkc exemplos/media-ponderada.fkl
```

Se o shell responder `command not found`, o diretório bin global do npm
não está no `PATH`. Inclua-o (na sessão atual; para ficar permanente,
coloque a mesma linha no seu `~/.zshrc` ou `~/.bashrc`):

```bash
export PATH="$(npm prefix -g)/bin:$PATH"
```

Sem esse registro, use `pnpm cli <arquivo.fkl>` ou
`node dist/cli.js <arquivo.fkl>`, que não dependem de instalação global.

A CLI exige a extensão `.fkl` e usa os códigos de saída `0` (sucesso),
`1` (erro de compilação ou de execução) e `2` (uso incorreto). Erros de
compilação saem com `linha X, coluna Y`; erros de execução saem como
`erro de execução: ...`.

## Exemplo

```fk
int v[5];
para (int i = 0; i < 5; i = i + 1) {
    leia(v[i]);
}
int soma = 0;
para (int i = 0; i < 5; i = i + 1) {
    soma = soma + v[i];
}
escreva("soma = ", soma);
```

## Programa-problema resolvido

[`exemplos/media-ponderada.fkl`](exemplos/media-ponderada.fkl): média
ponderada de um aluno em 4 avaliações (pesos 1, 2, 3 e 4, guardados em
arrays), com conceito `Excelente`/`Aprovado`/`Reprovado` decidido por
`se` aninhado. Entrada esperada em
[`exemplos/media-ponderada.entrada`](exemplos/media-ponderada.entrada) e
saída em [`exemplos/media-ponderada.saida`](exemplos/media-ponderada.saida):

```bash
printf "7\n8\n5\n9\n" | node dist/cli.js exemplos/media-ponderada.fkl
```

```text
Nota 1: 
Nota 2: 
Nota 3: 
Nota 4: 
Média ponderada: 7.4
Aprovado
```

## A linguagem em resumo

| Tema | Recursos |
|---|---|
| Tipos | `int`, `float`, `string`, `bool`; arrays homogêneos de tamanho literal fixo (`int v[5];`) |
| Comentários | `//` de linha e `/* ... */` de bloco (sem aninhamento) |
| Comandos | declaração, atribuição (escalar e por índice), `leia(alvo)`, `escreva(expr, ...)`, bloco `{ }`, `se`/`senao`, `enquanto`, `para` |
| Operadores | aritméticos `+ - * / %`, relacionais `== != < <= > >=`, lógicos `&& \|\| !`, menos unário `-` — precedência em camadas (`||` mais fraco … primário mais forte) |
| Semântica | escopo de bloco com sombreamento; nome usado antes de declarar é erro; única promoção implícita `int → float`; `string + string` concatena; divisão `int/int` trunca |
| Erros de execução | divisão/resto por zero, índice fora do array, entrada inválida ou esgotada |

> Não há `senao se` nem `else if`: para encadear condições, aninhe um
> `se` completo dentro do bloco do `senao` (o programa-problema acima
> usa esse padrão para os conceitos).

A referência completa (léxico, gramática, regras de tipos, exemplos) está
em [`docs/especificacao-fk-language.md`](docs/especificacao-fk-language.md). Roteiro de
apresentação em [`docs/apresentacao.md`](docs/apresentacao.md).

## Arquitetura

| Arquivo/pasta | Papel |
|---|---|
| `src/errors.ts` | `SourceLocation` e as classes de erro por fase |
| `src/lexer.ts` | lexer Moo: `tokenize()` → tokens com posição |
| `src/grammar.ne` | gramática Nearley; pós-processadores montam a AST |
| `src/grammar.generated.js` | saída do `nearleyc` (gerado por `pnpm grammar`; não editar) |
| `src/parser-lexer.ts` | adaptador da fila de tokens para a interface do Nearley |
| `src/parser.ts` | `parse(fonte)` → AST, com erros convertidos |
| `src/ast/nodes.ts` | tipos dos nós da árvore (uniões discriminadas por `kind`) |
| `src/semantics/tabela-de-simbolos.ts` | pilha de escopos com os símbolos declarados |
| `src/semantics/verificador.ts` | tipos, nomes e regras de operadores/condições/laços |
| `src/codegen/gerador-js.ts` | AST validada → JavaScript (com o mapa de tipos da semântica) |
| `src/runtime.ts` | hospedeiro do JS gerado: `escreva`/`leia`/divisão/índices |
| `src/compiler.ts` | `compilar(fonte) → { programa, codigoJavaScript }` |
| `src/cli.ts` | linha de comando (`.fkl`, `--emitir-js`, códigos de saída) |

Testes ficam em `tests/`: unitários por módulo, integração ponta a ponta e
casos de arquivo em `tests/validos` / `tests/invalidos` (cada `.fkl` com
`.entrada`/`.saida` ou `.erro` companheiros).

## Lex/Flex e Yacc/Bison → Moo e Nearley

O enunciado pedia ferramentas geradoras de lexer/parser no espírito de
Lex/Flex e Yacc/Bison. Este projeto usa os equivalentes do ecossistema
TypeScript, **nos mesmos papéis**:

| Conceito | Clássico | Aqui |
|---|---|---|
| Lexer gerado por regex | Lex/Flex (`.l`) | **Moo** — regras regex em `src/lexer.ts`, com fallback de erro e rastreio de linha/coluna |
| Parser gerado de gramática | Yacc/Bison (`.y`) | **Nearley** — gramática EBNF-like em `src/grammar.ne`, com pós-processadores que montam a AST |

As diferenças honestas, para a apresentação: o Nearley usa parser
**Earley** (aceita recursão à esquerda e gramáticas ambíguas, devolvendo
todas as análises — nós exigimos exatamente uma), enquanto o Bison é
LALR(1). Em troca, a gramática inteira fica declarativa, como num `.y`.

## Limitações conhecidas

- O JavaScript de `--emitir-js` é um **fragmento** que chama o hospedeiro
  (`escreva`, `leia`, auxiliares de divisão/índice): ele roda pela CLI ou
  pelo executor, não solto com `node` direto.
- `int` e `float` colapsam para `number` no JS gerado: `2.0` imprime
  como `2`, e inteiros enormes perdem precisão.
- Sem `pare`/`continue`, sem `++`/`--`, sem funções, ternário ou matrizes
  (itens opcionais do enunciado, fora da v1 — ver §10 da especificação).
- `leia` não lê `bool`; identificadores são só ASCII; literal `float`
  exige dígitos dos dois lados do ponto.
- A leitura síncrona do terminal usa `fs.readSync` no stdin (POSIX,
  modo canônico do TTY) — ver `src/runtime.ts`.
- A execução usa `new Function` sobre o código gerado: é para programas
  locais e confiáveis, não para expor a entrada de terceiros.
