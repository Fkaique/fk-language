import type { Programa } from "./ast/nodes.js";
import { gerarJavaScript } from "./codegen/gerador-js.js";
import { parse } from "./parser.js";
import { analisarSemantica } from "./semantics/verificador.js";

/**
 * O compilador como um todo, da fonte ao JavaScript, para quem só
 * quer traduzir um programa FK Language de uma vez.
 *
 * As etapas rodam em ordem e param no primeiro erro, cada uma com sua
 * classe (`LexError`, `ParseError`, `SemanticError`, `CodegenError`):
 * 1. `parse` — fonte → AST (inclui a análise léxica via adaptador);
 * 2. `analisarSemantica` — AST → tipos registrados (ou erro);
 * 3. `gerarJavaScript` — AST + tipos → código JavaScript.
 */
export interface ResultadoCompilacao {
  /** Árvore sintática produzida pelo parser (útil para depurar/testar). */
  programa: Programa;
  /**
   * Fragmento JavaScript: comandos que chamam `escreva(...)` e
   * `leia(tipo)` do ambiente hospedeiro (ver codegen/gerador-js.ts).
   */
  codigoJavaScript: string;
}

/** Compila um fonte FK Language completo até o JavaScript. Ver `ResultadoCompilacao`. */
export function compilar(source: string): ResultadoCompilacao {
  const programa = parse(source);
  const semantica = analisarSemantica(programa);
  const codigoJavaScript = gerarJavaScript(programa, semantica);
  return { programa, codigoJavaScript };
}
