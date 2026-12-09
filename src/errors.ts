/**
 * Posição de um trecho do código-fonte (um token ou um nó da AST).
 *
 * - `line` e `column` são base 1, como editores e mensagens de erro
 *   esperam: a primeira linha é a linha 1, a primeira coluna é a coluna 1.
 * - `offset` é base 0: é o índice do caractere no texto completo.
 *   Serve, por exemplo, para recortar o fonte em volta do erro.
 *
 * O lexer copia esses valores do token do Moo (`line`, `col`, `offset`)
 * para `Token.location`; o parser copia o local do primeiro token de um
 * comando/expressão para o campo `loc` do nó da AST. Assim, qualquer erro
 * de compilação consegue dizer "linha X, coluna Y" mesmo sem reler o fonte.
 *
 * Atenção: não confundir com o `offset` do erro do Nearley, que é o
 * índice do token na lista de tokens — outra unidade, outro significado.
 */
export interface SourceLocation {
  /** Linha no fonte, base 1. */
  line: number;
  /** Coluna no fonte, base 1. */
  column: number;
  /** Índice do caractere no texto completo, base 0. */
  offset: number;
}

/**
 * Formata uma posição para aparecer em mensagens ao usuário.
 * Usa só linha/coluna (base 1): o `offset` é um índice para a máquina
 * e não diz nada para quem está lendo o erro.
 */
export function formatSourceLocation(location: SourceLocation): string {
  return `linha ${location.line}, coluna ${location.column}`;
}

/**
 * Base de todos os erros de compilação.
 *
 * Além da `message` herdada de `Error`, carrega a `location` no fonte
 * quando o erro está ligado a um token/nó específico. Ela é opcional:
 * erros sobre o arquivo inteiro (ex.: fim de arquivo prematuro, gramática
 * ambígua) não têm um único ponto para apontar.
 *
 * As subclasses abaixo permitem ao chamador distinguir *em que etapa*
 * falhou usando `instanceof`, sem comparar strings de mensagem.
 */
export class CompilerError extends Error {
  readonly location?: SourceLocation;

  /**
   * @param message texto voltado ao usuário/programador
   * @param location posição no fonte, quando houver uma
   */
  constructor(message: string, location?: SourceLocation) {
    super(message);
    this.name = new.target.name;
    this.location = location;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Erro da análise léxica: caractere inválido, string/comentário abertos. */
export class LexError extends CompilerError {}

/** Erro da análise sintática: tokens válidos em uma ordem impossível. */
export class ParseError extends CompilerError {}

/** Erro de significado: nome não declarado, tipos incompatíveis etc. */
export class SemanticError extends CompilerError {}

/** Erro interno ao gerar JavaScript a partir de uma AST válida. */
export class CodegenError extends CompilerError {}

/**
 * Erro de EXECUÇÃO de um programa já compilado (divisão por zero,
 * entrada inválida etc.). Não é subclasse de `CompilerError` de
 * propósito: erros de compilação são do elaborador do programa,
 * erros de runtime são do programa rodando — quem chama o compilador
 * precisa distinguir os dois mundos.
 */
export class RuntimeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
