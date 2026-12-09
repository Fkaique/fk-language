import { describe, expect, it } from "vitest";
import { tokenize } from "../src/lexer.js";
import { LexError } from "../src/errors.js";

/** Reduz cada token a {type, value} para comparar sequências nos testes. */
function projetar(fonte: string) {
  return tokenize(fonte).map((token) => ({
    type: token.type,
    value: token.value,
  }));
}

describe("tokenize: tipos, literais e palavras reservadas", () => {
  it("reconhece declarações dos quatro tipos", () => {
    expect(
      projetar(
        'int idade = 20; float altura = 1.75; string nome = "Ana"; bool ok = verdadeiro;',
      ),
    ).toEqual([
      { type: "int", value: "int" },
      { type: "identificador", value: "idade" },
      { type: "atribuir", value: "=" },
      { type: "inteiro", value: "20" },
      { type: "ponto_virgula", value: ";" },
      { type: "float", value: "float" },
      { type: "identificador", value: "altura" },
      { type: "atribuir", value: "=" },
      { type: "flutuante", value: "1.75" },
      { type: "ponto_virgula", value: ";" },
      { type: "string", value: "string" },
      { type: "identificador", value: "nome" },
      { type: "atribuir", value: "=" },
      { type: "texto", value: "Ana" },
      { type: "ponto_virgula", value: ";" },
      { type: "bool", value: "bool" },
      { type: "identificador", value: "ok" },
      { type: "atribuir", value: "=" },
      { type: "verdadeiro", value: "verdadeiro" },
      { type: "ponto_virgula", value: ";" },
    ]);
  });

  it("decodifica os escapes de uma string mantendo o texto original", () => {
    const token = tokenize(String.raw`escreva("a\nb\t\"c\\");`).find(
      (atual) => atual.type === "texto",
    );

    expect(token?.value).toBe('a\nb\t"c\\');
    expect(token?.text).toBe(String.raw`"a\nb\t\"c\\"`);
  });

  it("não confunde identificadores que começam com palavra reservada", () => {
    expect(projetar("Se separado intx se")).toEqual([
      { type: "identificador", value: "Se" },
      { type: "identificador", value: "separado" },
      { type: "identificador", value: "intx" },
      { type: "se", value: "se" },
    ]);
  });

  it("trata o sinal de menos como operador separado, não parte do número", () => {
    expect(projetar("-5")).toEqual([
      { type: "menos", value: "-" },
      { type: "inteiro", value: "5" },
    ]);
  });
});

describe("tokenize: operadores e pontuação", () => {
  it("reconhece relacionais e lógicos antes dos símbolos de um caractere", () => {
    expect(projetar("a == b")).toEqual([
      { type: "identificador", value: "a" },
      { type: "igual", value: "==" },
      { type: "identificador", value: "b" },
    ]);

    expect(projetar("a = b a <= b a < b a >= b a > b a != b !a a && b a || b")).toEqual([
      { type: "identificador", value: "a" },
      { type: "atribuir", value: "=" },
      { type: "identificador", value: "b" },
      { type: "identificador", value: "a" },
      { type: "menor_igual", value: "<=" },
      { type: "identificador", value: "b" },
      { type: "identificador", value: "a" },
      { type: "menor", value: "<" },
      { type: "identificador", value: "b" },
      { type: "identificador", value: "a" },
      { type: "maior_igual", value: ">=" },
      { type: "identificador", value: "b" },
      { type: "identificador", value: "a" },
      { type: "maior", value: ">" },
      { type: "identificador", value: "b" },
      { type: "identificador", value: "a" },
      { type: "diferente", value: "!=" },
      { type: "identificador", value: "b" },
      { type: "nao", value: "!" },
      { type: "identificador", value: "a" },
      { type: "identificador", value: "a" },
      { type: "e_logico", value: "&&" },
      { type: "identificador", value: "b" },
      { type: "identificador", value: "a" },
      { type: "ou_logico", value: "||" },
      { type: "identificador", value: "b" },
    ]);
  });

  it("reconhece aritmética e pontuação restantes", () => {
    expect(projetar("x = a + b - c * d / e % f;")).toEqual([
      { type: "identificador", value: "x" },
      { type: "atribuir", value: "=" },
      { type: "identificador", value: "a" },
      { type: "mais", value: "+" },
      { type: "identificador", value: "b" },
      { type: "menos", value: "-" },
      { type: "identificador", value: "c" },
      { type: "vezes", value: "*" },
      { type: "identificador", value: "d" },
      { type: "dividir", value: "/" },
      { type: "identificador", value: "e" },
      { type: "resto", value: "%" },
      { type: "identificador", value: "f" },
      { type: "ponto_virgula", value: ";" },
    ]);

    expect(projetar("se (x) { escreva(v[i], 1); }")).toEqual([
      { type: "se", value: "se" },
      { type: "abre_parentese", value: "(" },
      { type: "identificador", value: "x" },
      { type: "fecha_parentese", value: ")" },
      { type: "abre_chave", value: "{" },
      { type: "escreva", value: "escreva" },
      { type: "abre_parentese", value: "(" },
      { type: "identificador", value: "v" },
      { type: "abre_colchete", value: "[" },
      { type: "identificador", value: "i" },
      { type: "fecha_colchete", value: "]" },
      { type: "virgula", value: "," },
      { type: "inteiro", value: "1" },
      { type: "fecha_parentese", value: ")" },
      { type: "ponto_virgula", value: ";" },
      { type: "fecha_chave", value: "}" },
    ]);
  });
});

describe("tokenize: comentários, espaços e posições", () => {
  it("ignora comentários de linha e de bloco e mantém linha/coluna corretas", () => {
    const tokens = tokenize(
      "int x; // comentário\n/* bloco\ncontinua */\nfloat y;",
    );

    expect(tokens.map((token) => token.type)).toEqual([
      "int",
      "identificador",
      "ponto_virgula",
      "float",
      "identificador",
      "ponto_virgula",
    ]);
    expect(tokens[3]?.location).toEqual({ line: 4, column: 1, offset: 42 });
  });

  it("comentário de bloco termina no primeiro */ (não aninha)", () => {
    expect(projetar("/* externo /* interno */ resto")).toEqual([
      { type: "identificador", value: "resto" },
    ]);
  });

  it("fonte só com espaços e comentários não gera tokens", () => {
    expect(tokenize("  \n // só isto\n /* e isto */ ")).toEqual([]);
  });
});

describe("tokenize: erros léxicos", () => {
  it("caractere inválido vira LexError com posição", () => {
    let erro: unknown;
    try {
      tokenize("int x = @;");
    } catch (e) {
      erro = e;
    }

    expect(erro).toBeInstanceOf(LexError);
    expect((erro as LexError).location).toEqual({
      line: 1,
      column: 9,
      offset: 8,
    });
    expect((erro as LexError).message).toContain("@");
  });

  it("string não terminada vira LexError", () => {
    expect(() => tokenize('escreva("abc);')).toThrow(LexError);
  });

  it("escape não permitido vira LexError", () => {
    expect(() => tokenize(String.raw`escreva("a\xb");`)).toThrow(LexError);
  });

  it("comentário de bloco não fechado vira LexError específico", () => {
    expect(() => tokenize("int x; /* abc")).toThrow(
      "comentário de bloco não fechado",
    );
  });

  it("ponto solto fora de número vira LexError", () => {
    expect(() => tokenize("float x = 1.;")).toThrow(LexError);
  });
});
