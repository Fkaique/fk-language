// O nearley é CommonJS: em ESM puro, o Node só expõe o objeto inteiro
// como default (os named exports Grammar/Parser não são detectados).
// Desestruturamos dele — o Vitest mascarava isso com sua interop.
import nearley from "nearley";

const { Grammar, Parser } = nearley;
import { LexError, ParseError } from "./errors.js";
import compiledGrammar from "./grammar.generated.js";
import { tokenize } from "./lexer.js";
import type { Programa } from "./ast/nodes.js";
import type { SourceLocation } from "./errors.js";

/**
 * Traduz um erro lançado pelo Nearley para o nosso `ParseError`.
 *
 * Dois detalhes fazem a tradução valer a pena:
 * 1. O `offset` do erro do Nearley é o ÍNDICE do token na lista (não uma
 *    posição no texto). Re-tokenizamos só no caminho de erro para mapear
 *    índice → `tokens[indice].location`.
 * 2. A mensagem do Nearley continua com a tabela de estados do parser
 *    inteira; ficamos só com a primeira linha, legível para o usuário.
 * Sem índice aproveitável (ex.: fim de arquivo), a localização fica
 * indefinida. `LexError` nunca chega aqui: `parse` o relança antes.
 */
function converterErro(error: unknown, source: string): ParseError {
  const offset =
    typeof error === "object" && error !== null && "offset" in error
      ? (error as { offset: unknown }).offset
      : undefined;

  let location: SourceLocation | undefined;
  if (typeof offset === "number") {
    location = tokenize(source)[offset]?.location;
  }

  const mensagem =
    error instanceof Error
      ? (error.message.split("\n")[0] ?? "erro sintático")
      : "erro sintático";
  return new ParseError(mensagem, location);
}

/**
 * Converte código-fonte FK Language na AST (`Programa`).
 *
 * Linguagem completa da v1 (Etapa 11): declarações escalares e de
 * arrays, atribuições, `leia`, `escreva`, expressões
 * aritméticas/relacionais/lógicas, `se`/`senao`, laços `enquanto`/
 * `para` e acessos por índice.
 *
 * Como funciona por dentro:
 * 1. `Grammar.fromCompiled` monta o objeto Grammar a partir do arquivo
 *    gerado (`Lexer`, `ParserRules`, `ParserStart`);
 * 2. `parser.feed(source)` entrega a fonte inteira — quem tokeniza é o
 *    nosso adaptador (`parser-lexer.ts`), chamado por dentro do Nearley;
 *    os pós-processadores da gramática montam os nós da AST;
 * 3. `parser.finish()` devolve TODAS as análises possíveis. Exigimos
 *    exatamente uma: zero é erro sintático; mais de uma significaria
 *    gramática ambígua, que é bug nosso, não do programa do usuário.
 *
 * Erros léxicos (`LexError`) atravessam sem tradução; erros sintáticos
 * do Nearley viram `ParseError` via `converterErro`. Esta função NÃO
 * verifica tipos nem declarações: isso é a análise semântica (Etapa 6).
 */
export function parse(source: string): Programa {
  const parser = new Parser(Grammar.fromCompiled(compiledGrammar));

  let resultados: unknown;
  try {
    parser.feed(source);
    resultados = parser.finish();
  } catch (error) {
    if (error instanceof LexError) {
      throw error;
    }
    throw converterErro(error, source);
  }

  if (!Array.isArray(resultados) || resultados.length !== 1) {
    const encontrados = Array.isArray(resultados) ? resultados.length : 0;
    throw new ParseError(
      `esperava exatamente uma análise sintática, mas houve ${encontrados}`,
    );
  }

  return resultados[0] as Programa;
}
