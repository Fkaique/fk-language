import { describe, expect, it } from "vitest";
import { parse } from "../src/parser.js";
import { analisarSemantica } from "../src/semantics/verificador.js";
import { SemanticError } from "../src/errors.js";

/** Analisa um trecho-fonte esperando sucesso total do parser ao verificador. */
function analisar(fonte: string): void {
  analisarSemantica(parse(fonte));
}

/** Analisa um trecho-fonte esperando um SemanticError (devolve-o p/ inspeção). */
function analisarComErro(fonte: string): SemanticError {
  let erro: unknown;
  try {
    analisar(fonte);
  } catch (e) {
    erro = e;
  }
  expect(erro).toBeInstanceOf(SemanticError);
  return erro as SemanticError;
}

describe("analisarSemantica: programas válidos", () => {
  it("aceita declarações dos quatro tipos, com e sem inicializador", () => {
    expect(() =>
      analisar(
        'int idade = 20; float altura = 1.75; string nome = "Ana"; bool ok = verdadeiro; int semTipo;',
      ),
    ).not.toThrow();
  });

  it("aceita a promoção int → float em atribuição e em mistura numérica", () => {
    expect(() =>
      analisar("float f; f = 2; int i = 1; f = i + 2.5; f = 5 / 2;"),
    ).not.toThrow();
  });

  it("aceita concatenação de strings e escrita de qualquer tipo", () => {
    expect(() =>
      analisar(
        'string s = "a" + "b"; leia(s); escreva(s, 1, 1.5, verdadeiro); int n; leia(n); float f; leia(f);',
      ),
    ).not.toThrow();
  });
});

describe("analisarSemantica: nomes", () => {
  it("uso de nome não declarado no inicializador, com a posição do uso", () => {
    const erro = analisarComErro("int x = y;");

    expect(erro.message).toContain("'y'");
    expect(erro.location).toEqual({ line: 1, column: 9, offset: 8 });
  });

  it("o próprio nome na inicialização ainda não existe", () => {
    const erro = analisarComErro("int x = x;");

    expect(erro.message).toContain("'x' não foi declarado");
  });

  it("atribuição a nome não declarado é erro", () => {
    expect(() => analisar("z = 1;")).toThrow(SemanticError);
  });

  it("leia para nome não declarado é erro", () => {
    expect(() => analisar("leia(z);")).toThrow(SemanticError);
  });

  it("redeclarar no mesmo escopo é erro na posição da segunda declaração", () => {
    const erro = analisarComErro("int x; float x;");

    expect(erro.message).toContain("já foi declarado");
    expect(erro.location).toEqual({ line: 1, column: 8, offset: 7 });
  });
});

describe("analisarSemantica: compatibilidade de tipos", () => {
  it("float em variável int é erro (sem truncamento implícito)", () => {
    expect(() => analisar("int x = 1.5;")).toThrow(
      "não é possível atribuir float a um destino int",
    );
    expect(() => analisar("int x; x = 2.5;")).toThrow(SemanticError);
  });

  it("expressão que resulta float não cabe em int (1 + 2.5)", () => {
    expect(() => analisar("int x = 1 + 2.5;")).toThrow(SemanticError);
  });

  it("string em variável numérica e bool em variável string são erros", () => {
    expect(() => analisar('int x = "texto";')).toThrow(SemanticError);
    expect(() => analisar('string s = verdadeiro;')).toThrow(SemanticError);
    expect(() => analisar("bool b = 1;")).toThrow(SemanticError);
  });

  it("leia em alvo bool é erro (regra C4)", () => {
    const erro = analisarComErro("bool b; leia(b);");

    expect(erro.message).toContain("bool");
  });
});

describe("analisarSemantica: operadores", () => {
  it("string + int é erro apontando o operador", () => {
    const erro = analisarComErro('string s = "a" + 1;');

    expect(erro.message).toContain("operador '+' não aceita string e int");
    expect(erro.location).toEqual({ line: 1, column: 12, offset: 11 });
  });

  it("string - string e bool + int são erros", () => {
    expect(() => analisar('string s = "a" - "b";')).toThrow(SemanticError);
    expect(() => analisar("int x = verdadeiro + 1;")).toThrow(SemanticError);
  });

  it("% com float é erro; % com int é aceito", () => {
    expect(() => analisar("float f = 5.0 % 2.0;")).toThrow(SemanticError);
    expect(() => analisar("int r = 5 % 2;")).not.toThrow();
  });

  it("menos unário sobre string ou bool é erro; sobre número, aceito", () => {
    expect(() => analisar('int x = -"a";')).toThrow(SemanticError);
    expect(() => analisar("int x = -verdadeiro;")).toThrow(SemanticError);
    expect(() => analisar("float f = -1.5; int i = -2;")).not.toThrow();
  });

  it("divisão int/int tem tipo int; com float, tipo float", () => {
    expect(() => analisar("int x = 5 / 2;")).not.toThrow();
    expect(() => analisar("int x = 5.0 / 2;")).toThrow(SemanticError);
  });
});

describe("analisarSemantica: relacionais e lógicos", () => {
  it("aceita comparações numéricas, de strings e igualdade entre tipos iguais", () => {
    expect(() =>
      analisar(
        'bool a = 1 < 2.5; bool b = "ana" <= "bia"; bool c = 1 == 1.0; bool d = "x" != "y"; bool e = verdadeiro == falso;',
      ),
    ).not.toThrow();
  });

  it("aceita &&, || e ! sobre bool", () => {
    expect(() =>
      analisar("bool a = verdadeiro && !falso || falso;"),
    ).not.toThrow();
  });

  it("&&/|| com int, ! sobre int são erros", () => {
    expect(() => analisar("bool a = verdadeiro && 1;")).toThrow(SemanticError);
    expect(() => analisar("bool a = 1 || falso;")).toThrow(SemanticError);
    expect(() => analisar("bool a = !1;")).toThrow(SemanticError);
  });

  it("relacional entre bool ou string com int é erro", () => {
    expect(() => analisar("bool a = verdadeiro < falso;")).toThrow(SemanticError);
    expect(() => analisar('bool a = "x" < 1;')).toThrow(SemanticError);
  });

  it("igualdade entre categorias diferentes é erro", () => {
    expect(() => analisar('bool a = "x" == 1;')).toThrow(SemanticError);
    expect(() => analisar("bool a = verdadeiro == 1;")).toThrow(SemanticError);
  });
});

describe("analisarSemantica: se e escopos de bloco", () => {
  it("condição não-bool é erro na posição do se", () => {
    const erro = analisarComErro("int x = 1; se (x) { escreva(x); }");

    expect(erro.message).toContain("precisa ser bool, mas é int");
    expect(erro.location).toEqual({ line: 1, column: 12, offset: 11 });
  });

  it("aceita se somente com condição relacional/lógica", () => {
    expect(() =>
      analisar('int idade = 20; se (idade >= 18 && idade < 65) { escreva("ok"); }'),
    ).not.toThrow();
  });

  it("nome declarado dentro do bloco não vaza para fora", () => {
    expect(() =>
      analisar("se (verdadeiro) { int y = 1; } escreva(y);"),
    ).toThrow(SemanticError);
    expect(() =>
      analisar("{ int y = 1; } escreva(y);"),
    ).toThrow(SemanticError);
  });

  it("sombreamento em bloco é aceito e não interfere no nome externo", () => {
    expect(() =>
      analisar(
        'int x = 1; se (verdadeiro) { string x = "a"; escreva(x); } escreva(x);',
      ),
    ).not.toThrow();
  });

  it("redeclarar duas vezes no mesmo bloco continua sendo erro", () => {
    expect(() =>
      analisar("se (verdadeiro) { int y = 1; float y = 2.0; }"),
    ).toThrow(SemanticError);
  });
});

describe("analisarSemantica: laços", () => {
  it("aceita enquanto e para com condições bool", () => {
    expect(() =>
      analisar(
        "int i = 0; enquanto (i < 3) { i = i + 1; } para (int j = 0; j < 3; j = j + 1) { escreva(j); }",
      ),
    ).not.toThrow();
  });

  it("condição não-bool no enquanto e no para é erro", () => {
    const erroEnquanto = analisarComErro("enquanto (1) { }");
    expect(erroEnquanto.message).toContain("condição do `enquanto`");

    const erroPara = analisarComErro(
      'para (int i = 0; "x"; i = i + 1) { }',
    );
    expect(erroPara.message).toContain("condição do `para`");
  });

  it("variável declarada no cabeçalho do para não existe depois dele", () => {
    expect(() =>
      analisar(
        "para (int i = 0; i < 3; i = i + 1) { escreva(i); } escreva(i);",
      ),
    ).toThrow(SemanticError);
  });

  it("variável de fora usada como inicialização do para continua viva depois", () => {
    expect(() =>
      analisar("int i; para (i = 0; i < 3; i = i + 1) { } escreva(i);"),
    ).not.toThrow();
  });

  it("inicialização do para pode sombrear nome externo", () => {
    expect(() =>
      analisar(
        'int i = 99; para (string i = "a"; i == "a"; i = "b") { escreva(i); } escreva(i);',
      ),
    ).not.toThrow();
  });

  it("passo com tipo incompatível ou nome inexistente é erro", () => {
    expect(() =>
      analisar("para (int i = 0; i < 3; i = 1.5) { }"),
    ).toThrow(SemanticError);
    expect(() =>
      analisar("para (int i = 0; i < 3; j = j + 1) { }"),
    ).toThrow(SemanticError);
  });

  it("declaração no corpo do laço não vaza para fora dele", () => {
    expect(() =>
      analisar("enquanto (falso) { int y = 1; } escreva(y);"),
    ).toThrow(SemanticError);
  });
});

describe("analisarSemantica: arrays", () => {
  it("aceita declaração, leitura, atribuição e escrita por índice", () => {
    expect(() =>
      analisar(
        'int v[5]; float w[2]; string s[3]; v[0] = 1; w[1] = 2; s[2] = "x"; leia(v[4]); escreva(v[0] + v[4], w[1], s[2]);',
      ),
    ).not.toThrow();
  });

  it("aceita promoção int → float em elemento float", () => {
    expect(() => analisar("float v[2]; v[0] = 1;")).not.toThrow();
  });

  it("tamanho zero é erro na declaração", () => {
    const erro = analisarComErro("int v[0];");

    expect(erro.message).toContain("precisa ser positivo");
  });

  it("usar array como escalar é erro (expressão, atribuição e leia)", () => {
    expect(() => analisar("int v[5]; escreva(v);")).toThrow(
      "é um array",
    );
    expect(() => analisar("int v[5]; v = 1;")).toThrow(SemanticError);
    expect(() => analisar("int v[5]; leia(v);")).toThrow(SemanticError);
  });

  it("indexar variável escalar é erro", () => {
    expect(() => analisar("int x; escreva(x[0]);")).toThrow("não é um array");
    expect(() => analisar("int x; x[0] = 1;")).toThrow(SemanticError);
  });

  it("índice que não é int é erro, apontando a expressão do índice", () => {
    const erro = analisarComErro('int v[5]; escreva(v["um"]);');

    expect(erro.message).toContain("precisa ser int, mas é string");
    expect(erro.location).toEqual({ line: 1, column: 21, offset: 20 });
    expect(() => analisar("int v[5]; v[1.5] = 2;")).toThrow(SemanticError);
  });

  it("valor incompatível com o tipo do elemento é erro", () => {
    expect(() => analisar('int v[3]; v[0] = "texto";')).toThrow(SemanticError);
    expect(() => analisar("int v[3]; v[0] = 1.5;")).toThrow(SemanticError);
  });

  it("leia em elemento bool é erro (C4 vale para elemento)", () => {
    expect(() => analisar("bool v[2]; leia(v[0]);")).toThrow(SemanticError);
  });

  it("nome de array não declarado é erro como qualquer nome", () => {
    expect(() => analisar("escreva(v[0]);")).toThrow(
      "'v' não foi declarado",
    );
  });
});
