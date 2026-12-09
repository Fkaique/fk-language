import { describe, expect, it } from "vitest";
import { SemanticError } from "../src/errors.js";
import { TabelaDeSimbolos } from "../src/semantics/tabela-de-simbolos.js";
import type { Simbolo } from "../src/semantics/tabela-de-simbolos.js";
import type { TipoPrimitivo } from "../src/ast/nodes.js";
import type { SourceLocation } from "../src/errors.js";

const LOC: SourceLocation = { line: 1, column: 1, offset: 0 };

/** Monta um símbolo de teste com valores padrão enxutos. */
function simbolo(
  nome: string,
  tipo: TipoPrimitivo = "int",
  loc: SourceLocation = LOC,
): Simbolo {
  return { categoria: "variavel", nome, tipo, loc };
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

describe("TabelaDeSimbolos: declarar e resolver no escopo global", () => {
  it("declara e resolve com nome, tipo e posição preservados", () => {
    const tabela = new TabelaDeSimbolos();
    const loc: SourceLocation = { line: 2, column: 5, offset: 9 };
    tabela.declarar(simbolo("idade", "int", loc));

    expect(tabela.resolver("idade")).toEqual({
      categoria: "variavel",
      nome: "idade",
      tipo: "int",
      loc,
    });
  });

  it("redeclarar no mesmo escopo é SemanticError apontando a nova declaração", () => {
    const tabela = new TabelaDeSimbolos();
    const locNova: SourceLocation = { line: 4, column: 1, offset: 30 };
    tabela.declarar(simbolo("x", "int"));
    const erro = capturarErro(() =>
      tabela.declarar(simbolo("x", "string", locNova)),
    );

    expect(erro).toBeInstanceOf(SemanticError);
    expect((erro as SemanticError).message).toContain("já foi declarado");
    expect((erro as SemanticError).location).toEqual(locNova);
    // A declaração original continua valendo.
    expect(tabela.resolver("x").tipo).toBe("int");
  });

  it("resolver nome inexistente lança SemanticError com a posição do uso", () => {
    const tabela = new TabelaDeSimbolos();
    const locUso: SourceLocation = { line: 7, column: 3, offset: 80 };
    const erro = capturarErro(() => tabela.resolver("fantasma", locUso));

    expect(erro).toBeInstanceOf(SemanticError);
    expect((erro as SemanticError).message).toContain("'fantasma'");
    expect((erro as SemanticError).location).toEqual(locUso);
  });

  it("símbolo de array guarda categoria e tamanho, e colide com escalar", () => {
    const tabela = new TabelaDeSimbolos();
    tabela.declarar({
      categoria: "array",
      nome: "v",
      tipo: "float",
      tamanho: 5,
      loc: LOC,
    });

    expect(tabela.resolver("v")).toMatchObject({
      categoria: "array",
      tipo: "float",
      tamanho: 5,
    });
    expect(() => tabela.declarar(simbolo("v", "int"))).toThrow(SemanticError);
  });

  it("consultar nome inexistente devolve undefined, sem lançar", () => {
    const tabela = new TabelaDeSimbolos();

    expect(tabela.consultar("fantasma")).toBeUndefined();
  });
});

describe("TabelaDeSimbolos: escopos aninhados e sombreamento", () => {
  it("nome interno sombreia o externo e some ao fechar o escopo", () => {
    const tabela = new TabelaDeSimbolos();
    tabela.declarar(simbolo("x", "int"));

    tabela.entrarEscopo();
    tabela.declarar(simbolo("x", "string")); // sombreamento: permitido
    expect(tabela.resolver("x").tipo).toBe("string");

    tabela.sairEscopo();
    expect(tabela.resolver("x").tipo).toBe("int");
  });

  it("escopo interno enxerga nomes de fora quando não há sombreamento", () => {
    const tabela = new TabelaDeSimbolos();
    tabela.declarar(simbolo("x", "int"));
    tabela.entrarEscopo();
    tabela.declarar(simbolo("y", "float"));

    expect(tabela.resolver("x").tipo).toBe("int");
    expect(tabela.resolver("y").tipo).toBe("float");

    tabela.sairEscopo();
    expect(tabela.consultar("y")).toBeUndefined();
    expect(tabela.resolver("x").tipo).toBe("int");
  });

  it("redeclarar dentro do mesmo bloco interno continua sendo erro", () => {
    const tabela = new TabelaDeSimbolos();
    tabela.entrarEscopo();
    tabela.declarar(simbolo("tmp", "int"));

    expect(() => tabela.declarar(simbolo("tmp", "bool"))).toThrow(
      SemanticError,
    );
  });

  it("estaNoEscopoAtual só olha o escopo mais interno", () => {
    const tabela = new TabelaDeSimbolos();
    tabela.declarar(simbolo("global", "int"));
    tabela.entrarEscopo();
    tabela.declarar(simbolo("local", "int"));

    expect(tabela.estaNoEscopoAtual("local")).toBe(true);
    expect(tabela.estaNoEscopoAtual("global")).toBe(false);
    expect(tabela.estaNoEscopoAtual("fantasma")).toBe(false);
  });

  it("profundidade acompanha entrar/sair de escopos", () => {
    const tabela = new TabelaDeSimbolos();
    expect(tabela.profundidade).toBe(1);

    tabela.entrarEscopo();
    tabela.entrarEscopo();
    expect(tabela.profundidade).toBe(3);

    tabela.sairEscopo();
    expect(tabela.profundidade).toBe(2);
  });

  it("fechar o escopo global é erro e não altera a pilha", () => {
    const tabela = new TabelaDeSimbolos();

    expect(() => tabela.sairEscopo()).toThrow(SemanticError);
    expect(tabela.profundidade).toBe(1);
  });
});
