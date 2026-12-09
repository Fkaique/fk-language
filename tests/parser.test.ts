import { describe, expect, it } from "vitest";
import { parse } from "../src/parser.js";
import { LexError, ParseError } from "../src/errors.js";
import type { Expressao } from "../src/ast/nodes.js";

/**
 * Extrai o "conteúdo" de uma expressão de teste (valor, nome ou operador).
 * O `switch` pelo `kind` é o idioma das uniões discriminadas: em cada
 * ramo, o TypeScript sabe exatamente quais campos existem.
 */
function conteudo(argumento: Expressao): string | number | boolean {
  switch (argumento.kind) {
    case "LiteralInteiro":
    case "LiteralFlutuante":
    case "LiteralTexto":
    case "LiteralBooleano":
      return argumento.valor;
    case "Identificador":
    case "Indice":
      return argumento.nome;
    case "Binario":
    case "Unario":
      return argumento.operador;
  }
}

/** Captura o erro lançado por uma função, ou `undefined` se nada foi lançado. */
function capturarErro(fn: () => unknown): unknown {
  try {
    fn();
  } catch (erro) {
    return erro;
  }
  return undefined;
}

describe("parse: comandos da Etapa 4", () => {
  it("monta a AST completa de uma declaração com precedência, incluindo loc", () => {
    expect(parse("int x = 2 + 3 * 4;")).toEqual({
      kind: "Programa",
      loc: { line: 1, column: 1, offset: 0 },
      corpo: [
        {
          kind: "Declaracao",
          tipo: "int",
          nome: "x",
          loc: { line: 1, column: 1, offset: 0 },
          inicializador: {
            kind: "Binario",
            operador: "+",
            loc: { line: 1, column: 9, offset: 8 },
            esquerda: {
              kind: "LiteralInteiro",
              valor: 2,
              loc: { line: 1, column: 9, offset: 8 },
            },
            direita: {
              kind: "Binario",
              operador: "*",
              loc: { line: 1, column: 13, offset: 12 },
              esquerda: {
                kind: "LiteralInteiro",
                valor: 3,
                loc: { line: 1, column: 13, offset: 12 },
              },
              direita: {
                kind: "LiteralInteiro",
                valor: 4,
                loc: { line: 1, column: 17, offset: 16 },
              },
            },
          },
        },
      ],
    });
  });

  it("declaração sem inicializador guarda inicializador null", () => {
    const programa = parse("float altura;");

    expect(programa.corpo[0]).toMatchObject({
      kind: "Declaracao",
      tipo: "float",
      nome: "altura",
      inicializador: null,
    });
  });

  it("atribuição, menos unário, parênteses e resto montam a estrutura esperada", () => {
    const programa = parse("altura = -(1.5 + 2.5) * 2.0 % 2.0;");
    const atribuicao = programa.corpo[0];

    expect(atribuicao?.kind).toBe("Atribuicao");
    const valor = atribuicao?.kind === "Atribuicao" ? atribuicao.valor : null;
    // ((-(1.5 + 2.5)) * 2.0) % 2.0
    expect(valor).toMatchObject({ kind: "Binario", operador: "%" });
    const restoDireita =
      valor?.kind === "Binario" ? valor.direita : null;
    expect(restoDireita).toMatchObject({
      kind: "LiteralFlutuante",
      valor: 2,
    });
    const multiplicacao =
      valor?.kind === "Binario" ? valor.esquerda : null;
    expect(multiplicacao).toMatchObject({
      kind: "Binario",
      operador: "*",
    });
    const unario =
      multiplicacao?.kind === "Binario" ? multiplicacao.esquerda : null;
    expect(unario).toMatchObject({ kind: "Unario", operador: "-" });
    const soma =
      unario?.kind === "Unario" ? unario.operando : null;
    expect(soma).toMatchObject({
      kind: "Binario",
      operador: "+",
      esquerda: { kind: "LiteralFlutuante", valor: 1.5 },
      direita: { kind: "LiteralFlutuante", valor: 2.5 },
    });
  });

  it("subtração é associativa à esquerda: 10 - 3 - 2 vira (10 - 3) - 2", () => {
    const programa = parse("int x = 10 - 3 - 2;");
    const declaracao = programa.corpo[0];
    const inicializador =
      declaracao?.kind === "Declaracao" ? declaracao.inicializador : null;

    expect(inicializador).toMatchObject({ kind: "Binario", operador: "-" });
    const esquerda =
      inicializador?.kind === "Binario" ? inicializador.esquerda : null;
    expect(esquerda).toMatchObject({
      kind: "Binario",
      operador: "-",
      esquerda: { kind: "LiteralInteiro", valor: 10 },
      direita: { kind: "LiteralInteiro", valor: 3 },
    });
  });

  it("leia e escreva com vários argumentos, incluindo todos os literais", () => {
    const programa = parse(
      'leia(nome); escreva("Oi ", nome, 42, 1.5, verdadeiro, falso);',
    );

    expect(programa.corpo[0]).toMatchObject({
      kind: "Leitura",
      alvo: { kind: "Identificador", nome: "nome" },
    });
    const escrita = programa.corpo[1];
    expect(escrita?.kind).toBe("Escrita");
    const argumentos =
      escrita?.kind === "Escrita" ? escrita.argumentos : [];
    expect(
      argumentos.map((argumento) => [argumento.kind, conteudo(argumento)]),
    ).toEqual([
      ["LiteralTexto", "Oi "],
      ["Identificador", "nome"],
      ["LiteralInteiro", 42],
      ["LiteralFlutuante", 1.5],
      ["LiteralBooleano", true],
      ["LiteralBooleano", false],
    ]);
  });

  it("precedência lógica: || é o nível mais fraco, && acima do ==", () => {
    const programa = parse("int x = 1 + 2 * 3 == 7 && !falso || falso;");
    const declaracao = programa.corpo[0];
    const inicializador =
      declaracao?.kind === "Declaracao" ? declaracao.inicializador : null;

    // ((1 + (2 * 3)) == 7 && !falso) || falso
    expect(inicializador).toMatchObject({
      kind: "Binario",
      operador: "||",
      esquerda: {
        kind: "Binario",
        operador: "&&",
        esquerda: {
          kind: "Binario",
          operador: "==",
          esquerda: {
            kind: "Binario",
            operador: "+",
            direita: { kind: "Binario", operador: "*" },
          },
          direita: { kind: "LiteralInteiro", valor: 7 },
        },
        direita: { kind: "Unario", operador: "!" },
      },
      direita: { kind: "LiteralBooleano", valor: false },
    });
  });

  it("se com senao monta Se com dois Blocos e suas posições", () => {
    const programa = parse(`se (x >= 18) {
  escreva("maior");
} senao {
  escreva("menor");
}`);

    expect(programa.corpo[0]).toMatchObject({
      kind: "Se",
      loc: { line: 1, column: 1, offset: 0 },
      condicao: {
        kind: "Binario",
        operador: ">=",
        esquerda: { kind: "Identificador", nome: "x" },
        direita: { kind: "LiteralInteiro", valor: 18 },
      },
      entao: {
        kind: "Bloco",
        loc: { line: 1, column: 14, offset: 13 },
        corpo: [{ kind: "Escrita" }],
      },
      senao: {
        kind: "Bloco",
        loc: { line: 3, column: 9, offset: 43 },
        corpo: [{ kind: "Escrita" }],
      },
    });
  });

  it("se sem senao guarda senao null; bloco solto é um comando", () => {
    const programa = parse("se (verdadeiro) { int y = 1; } { int z = 2; }");

    expect(programa.corpo[0]).toMatchObject({ kind: "Se", senao: null });
    expect(programa.corpo[1]).toMatchObject({
      kind: "Bloco",
      corpo: [{ kind: "Declaracao", nome: "z" }],
    });
  });

  it("enquanto monta Enquanto com condição e Bloco de corpo", () => {
    const programa = parse("enquanto (x < 3) { x = x + 1; }");

    expect(programa.corpo[0]).toMatchObject({
      kind: "Enquanto",
      loc: { line: 1, column: 1, offset: 0 },
      condicao: {
        kind: "Binario",
        operador: "<",
        esquerda: { kind: "Identificador", nome: "x" },
        direita: { kind: "LiteralInteiro", valor: 3 },
      },
      corpo: {
        kind: "Bloco",
        loc: { line: 1, column: 18, offset: 17 },
        corpo: [{ kind: "Atribuicao", nome: "x" }],
      },
    });
  });

  it("para com declaração monta inicialização, condição, passo e corpo", () => {
    const programa = parse(
      "para (int i = 0; i < 3; i = i + 1) { escreva(i); }",
    );

    expect(programa.corpo[0]).toMatchObject({
      kind: "Para",
      inicializacao: {
        kind: "Declaracao",
        tipo: "int",
        nome: "i",
        inicializador: { kind: "LiteralInteiro", valor: 0 },
      },
      condicao: { kind: "Binario", operador: "<" },
      passo: {
        kind: "Atribuicao",
        nome: "i",
        valor: { kind: "Binario", operador: "+" },
      },
      corpo: { kind: "Bloco", corpo: [{ kind: "Escrita" }] },
    });
  });

  it("para com atribuição no cabeçalho usa Atribuicao como inicialização", () => {
    const programa = parse("int i; para (i = 0; i < 3; i = i + 1) { }");

    expect(programa.corpo[1]).toMatchObject({
      kind: "Para",
      inicializacao: { kind: "Atribuicao", nome: "i" },
    });
  });

  it("arrays: declaração, índice, atribuição, leia e passo do para", () => {
    const programa = parse(`
      int v[5];
      v[0] = 42;
      leia(v[1]);
      escreva(v[0] + v[1]);
      para (int i = 0; i < 5; v[i] = 0) { }
    `);

    expect(programa.corpo[0]).toMatchObject({
      kind: "DeclaracaoArray",
      tipo: "int",
      nome: "v",
      tamanho: 5,
    });
    expect(programa.corpo[1]).toMatchObject({
      kind: "AtribuicaoIndice",
      alvo: {
        kind: "Indice",
        nome: "v",
        indice: { kind: "LiteralInteiro", valor: 0 },
      },
      valor: { kind: "LiteralInteiro", valor: 42 },
    });
    expect(programa.corpo[2]).toMatchObject({
      kind: "Leitura",
      alvo: { kind: "Indice", nome: "v" },
    });
    expect(programa.corpo[3]).toMatchObject({
      kind: "Escrita",
      argumentos: [
        {
          kind: "Binario",
          operador: "+",
          esquerda: { kind: "Indice", nome: "v" },
          direita: { kind: "Indice", nome: "v" },
        },
      ],
    });
    expect(programa.corpo[4]).toMatchObject({
      kind: "Para",
      passo: { kind: "AtribuicaoIndice" },
    });
  });

  it("programa vazio é um Programa sem comandos", () => {
    expect(parse("// só um comentário\n")).toEqual({
      kind: "Programa",
      corpo: [],
      loc: { line: 1, column: 1, offset: 0 },
    });
  });
});

describe("parse: erros", () => {
  it("token inesperado vira ParseError com linha e coluna", () => {
    const erro = capturarErro(() => parse("int x = ;"));

    expect(erro).toBeInstanceOf(ParseError);
    expect((erro as ParseError).location).toEqual({
      line: 1,
      column: 9,
      offset: 8,
    });
  });

  it("operador sem operando à direita é ParseError", () => {
    const erro = capturarErro(() => parse("int x = 1 +;"));

    expect(erro).toBeInstanceOf(ParseError);
    expect((erro as ParseError).location).toEqual({
      line: 1,
      column: 12,
      offset: 11,
    });
  });

  it("falta de ponto e vírgula no fim é ParseError", () => {
    expect(() => parse("int x")).toThrow(ParseError);
  });

  it("erro léxico continua sendo LexError, não vira erro sintático", () => {
    expect(() => parse("int @;")).toThrow(LexError);
  });

  it("tamanho de array precisa ser literal inteiro, não expressão", () => {
    expect(() => parse("int v[1 + 2];")).toThrow(ParseError);
  });
});
