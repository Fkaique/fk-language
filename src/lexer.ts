import moo from "moo";
import { LexError } from "./errors.js";
import type { SourceLocation } from "./errors.js";

/**
 * Vocabulário de símbolos da linguagem: todo `Token.type` possível.
 *
 * Cada nome tem dois empregos ao mesmo tempo:
 * 1. é a chave da regra correspondente em `moo.compile` abaixo;
 * 2. é o tipo que o Nearley espera encontrar (`%nome` na gramática vira
 *    um símbolo `{ type: "nome" }` no código gerado).
 * Renomear um tipo aqui sem ajustar os dois lugares quebra o parser.
 */
export type TokenType =
  // Palavras reservadas da linguagem
  | "int"
  | "float"
  | "string"
  | "bool"
  | "se"
  | "senao"
  | "enquanto"
  | "para"
  | "leia"
  | "escreva"
  | "verdadeiro"
  | "falso"
  // Literais e nomes
  | "identificador"
  | "inteiro"
  | "flutuante"
  | "texto"
  // Aritméticos
  | "mais"
  | "menos"
  | "vezes"
  | "dividir"
  | "resto"
  // Relacionais
  | "igual"
  | "diferente"
  | "menor"
  | "menor_igual"
  | "maior"
  | "maior_igual"
  // Lógicos
  | "e_logico"
  | "ou_logico"
  | "nao"
  // Símbolos
  | "atribuir"
  | "abre_parentese"
  | "fecha_parentese"
  | "abre_chave"
  | "fecha_chave"
  | "abre_colchete"
  | "fecha_colchete"
  | "virgula"
  | "ponto_virgula";

/**
 * Um pedaço do fonte já classificado pelo lexer.
 *
 * `value` e `text` quase sempre coincidem; a exceção é a string, onde
 * `text` guarda as aspas e os escapes como escritos e `value` guarda o
 * conteúdo já decodificado — é o `value` que vira literal na AST.
 */
export interface Token {
  /** Categoria do token (ver TokenType). */
  type: TokenType;
  /** Valor já interpretado (em strings, os escapes são decodificados). */
  value: string;
  /** Texto exatamente como aparece no fonte. */
  text: string;
  /** Onde o token começa no fonte (linha/coluna base 1, offset base 0). */
  location: SourceLocation;
}

/**
 * Função de transformação (`value`) da regra `texto` do Moo.
 *
 * Recebe o literal completo, com aspas. Só é chamada quando a regex já
 * garantiu que os únicos escapes possíveis são \n, \t, \" e \\; aqui
 * removemos as aspas e trocamos cada escape pelo caractere real. Qualquer
 * outro escape nem casa a regex e cai no erro léxico (ver `tokenize`).
 */
function decodificarTexto(bruto: string): string {
  return bruto
    .slice(1, -1)
    .replace(/\\(.)/g, (_match, escapado: string) => {
      if (escapado === "n") return "\n";
      if (escapado === "t") return "\t";
      return escapado;
    });
}

// A ordem das regras importa: o Moo usa a primeira que casar na posição.
// `lineBreaks: true` marca as regras que podem conter "\n" (espaços e
// comentários de bloco): é o que permite ao Moo contar linhas/colunas.
const lexer = moo.compile({
  espaco: { match: /[ \t\r\n]+/, lineBreaks: true },
  comentario_linha: /\/\/.*/,
  comentario_bloco: { match: /\/\*[^]*?\*\//, lineBreaks: true },
  // Só é alcançada quando não há "*/" depois: o Moo permite uma única
  // regra de erro (o moo.error no fim), por isso esta é uma regra comum.
  comentario_nao_fechado: { match: /\/\*[^]*$/, lineBreaks: true },

  texto: {
    match: /"(?:\\["\\nt]|[^"\\\n])*"/,
    value: decodificarTexto,
  },
  flutuante: /\d+\.\d+/,
  inteiro: /\d+/,

  // \b nas palavras-chave: sem fronteira de palavra, "separado" viraria
  // o token "se" seguido de "parado". Com \b, só casa palavra inteira.
  int: /\bint\b/,
  float: /\bfloat\b/,
  string: /\bstring\b/,
  bool: /\bbool\b/,
  se: /\bse\b/,
  senao: /\bsenao\b/,
  enquanto: /\benquanto\b/,
  para: /\bpara\b/,
  leia: /\bleia\b/,
  escreva: /\bescreva\b/,
  verdadeiro: /\bverdadeiro\b/,
  falso: /\bfalso\b/,

  identificador: /[A-Za-z_][A-Za-z0-9_]*/,

  igual: "==",
  diferente: "!=",
  menor_igual: "<=",
  maior_igual: ">=",
  e_logico: "&&",
  ou_logico: "||",

  atribuir: "=",
  mais: "+",
  menos: "-",
  vezes: "*",
  dividir: "/",
  resto: "%",
  menor: "<",
  maior: ">",
  nao: "!",

  abre_parentese: "(",
  fecha_parentese: ")",
  abre_chave: "{",
  fecha_chave: "}",
  abre_colchete: "[",
  fecha_colchete: "]",
  virgula: ",",
  ponto_virgula: ";",

  // Fallback do Moo: quando nenhuma regra casa, ele devolve um token de
  // erro contendo o resto do texto; `tokenize` o transforma em LexError.
  erro: moo.error,
});

// Tipos internos do Moo que nunca chegam ao chamador: não são TokenType
// e representam só ruído visual (espaços e comentários) do fonte.
const IGNORADOS = new Set(["espaco", "comentario_linha", "comentario_bloco"]);

/**
 * Converte o código-fonte em tokens, já sem espaços e comentários.
 *
 * Contrato:
 * - devolve os tokens na ordem em que aparecem, cada um com sua
 *   `SourceLocation` (o `col` do Moo vira `column`);
 * - NÃO emite token de fim de arquivo: o fim da lista é o fim do fonte;
 * - lança `LexError` com posição para caractere inválido (inclui string
 *   não terminada ou com escape inválido, que não casam a regex de texto
 *   e caem no fallback `erro`) e para comentário de bloco não fechado.
 *
 * O lexer do Moo é um objeto com estado reutilizado a cada chamada
 * (`reset` no início), então `tokenize` é para uso sequencial: chamadas
 * concorrentes/intercaladas dividiriam o mesmo cursor.
 */
export function tokenize(source: string): Token[] {
  lexer.reset(source);
  const tokens: Token[] = [];

  for (let atual = lexer.next(); atual !== undefined; atual = lexer.next()) {
    const location: SourceLocation = {
      line: atual.line,
      column: atual.col,
      offset: atual.offset,
    };

    if (atual.type === "comentario_nao_fechado") {
      throw new LexError("comentário de bloco não fechado", location);
    }
    if (atual.type === "erro") {
      const invalido = atual.text.charAt(0);
      throw new LexError(`caractere inválido: '${invalido}'`, location);
    }
    if (atual.type === undefined || IGNORADOS.has(atual.type)) {
      continue;
    }

    tokens.push({
      type: atual.type as TokenType,
      value: atual.value,
      text: atual.text,
      location,
    });
  }

  return tokens;
}
