// Declaração manual de tipos para o grammar.generated.js, que o
// nearleyc produz sem nenhuma tipagem. `CompiledRules` é o formato que
// `Grammar.fromCompiled` espera: { Lexer, ParserRules, ParserStart }.
// Se a saída do gerador mudar, este arquivo é o lugar de ajustar.
import type { CompiledRules } from "nearley";

declare const grammar: CompiledRules;

export default grammar;
