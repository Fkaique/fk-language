import { describe, expect, it } from "vitest";
import { parse } from "../src/parser.js";
import { analisarSemantica } from "../src/semantics/verificador.js";
import { gerarJavaScript } from "../src/codegen/gerador-js.js";
import { CodegenError } from "../src/errors.js";

/** Pipeline só até o código: fonte válida → JavaScript gerado. */
function gerar(fonte: string): string {
  const programa = parse(fonte);
  return gerarJavaScript(programa, analisarSemantica(programa));
}

describe("gerarJavaScript: declarações e atribuições", () => {
  it("sem inicializador, usa o valor-padrão do tipo (regra C3)", () => {
    expect(gerar("int a; float b; string c; bool d;")).toBe(
      ['let a = 0;', 'let b = 0;', 'let c = "";', "let d = false;"].join("\n"),
    );
  });

  it("com inicializador e atribuição posterior", () => {
    expect(gerar("int x = 1; x = x + 2;")).toBe(
      ["let x = 1;", "x = (x + 2);"].join("\n"),
    );
  });

  it("literais: texto reescapado, float com .0, bool e unário", () => {
    expect(gerar(String.raw`string s = "a\"b\nc";`)).toBe(
      String.raw`let s = "a\"b\nc";`,
    );
    expect(gerar("float f = 2.0; bool b = verdadeiro; int n = -5 % 2;")).toBe(
      ["let f = 2.0;", "let b = true;", "let n = __resto((-5), 2);"].join("\n"),
    );
  });
});

describe("gerarJavaScript: divisão chama o helper pelo tipo", () => {
  it("int / int usa __dividirInteira; com float, __dividirReal", () => {
    expect(
      gerar("int a = 5; int b = 2; int x = a / b; float y = 5.0 / 2; float z = 5 / 2.0;"),
    ).toBe(
      [
        "let a = 5;",
        "let b = 2;",
        "let x = __dividirInteira(a, b);",
        "let y = __dividirReal(5.0, 2);",
        "let z = __dividirReal(5, 2.0);",
      ].join("\n"),
    );
  });

  it("sem o tipo da semântica, a divisão é CodegenError (pré-condição)", () => {
    const programa = parse("int x = 5 / 2;");
    const vazio = { tiposExpressao: new Map(), tiposLeitura: new Map() };

    expect(() => gerarJavaScript(programa, vazio)).toThrow(CodegenError);
  });
});

describe("gerarJavaScript: leia e escreva", () => {
  it("leia pede a conversão pelo tipo registrado de cada alvo", () => {
    expect(
      gerar("int i; float f; string s; leia(i); leia(f); leia(s);"),
    ).toBe(
      [
        "let i = 0;",
        "let f = 0;",
        'let s = "";',
        'i = leia("int");',
        'f = leia("float");',
        's = leia("string");',
      ].join("\n"),
    );
  });

  it("escreva vira uma chamada com os argumentos na ordem", () => {
    expect(gerar('int soma; escreva("soma = ", soma, verdadeiro);')).toBe(
      ["let soma = 0;", 'escreva("soma = ", soma, true);'].join("\n"),
    );
  });
});

describe("gerarJavaScript: relacionais, lógicos e se", () => {
  it("igualdade vira estrita (===/!==) e ! é preservado", () => {
    expect(
      gerar("int x = 1; bool a = x == 1; bool b = x != 2; bool c = !a;"),
    ).toBe(
      [
        "let x = 1;",
        "let a = (x === 1);",
        "let b = (x !== 2);",
        "let c = (!a);",
      ].join("\n"),
    );
  });

  it("se com senao vira if/else com blocos indentados", () => {
    expect(
      gerar(
        'int idade = 20; se (idade >= 18) { escreva("maior"); } senao { escreva("menor"); }',
      ),
    ).toBe(
      [
        "let idade = 20;",
        "if ((idade >= 18)) {",
        '  escreva("maior");',
        "} else {",
        '  escreva("menor");',
        "}",
      ].join("\n"),
    );
  });

  it("se sem senao não ganha else; bloco vazio vira {}", () => {
    expect(gerar("se (verdadeiro) { }")).toBe("if (true) {}");
  });

  it("bloco solto indentado preserva o aninhamento", () => {
    expect(gerar("{ int y = 1; escreva(y); }")).toBe(
      ["{", "  let y = 1;", "  escreva(y);", "}"].join("\n"),
    );
  });
});

describe("gerarJavaScript: laços", () => {
  it("enquanto vira while com o bloco indentado", () => {
    expect(
      gerar("int i = 1; enquanto (i <= 3) { escreva(i); i = i + 1; }"),
    ).toBe(
      [
        "let i = 1;",
        "while ((i <= 3)) {",
        "  escreva(i);",
        "  i = (i + 1);",
        "}",
      ].join("\n"),
    );
  });

  it("para com declaração vira for com let no cabeçalho, sem ; duplicado", () => {
    expect(
      gerar("para (int i = 1; i <= 3; i = i + 1) { escreva(i); }"),
    ).toBe(
      [
        "for (let i = 1; (i <= 3); i = (i + 1)) {",
        "  escreva(i);",
        "}",
      ].join("\n"),
    );
  });

  it("para com atribuição no cabeçalho não declara nada de novo", () => {
    expect(
      gerar("int i; para (i = 0; i < 3; i = i + 1) { escreva(i); }"),
    ).toBe(
      [
        "let i = 0;",
        "for (i = 0; (i < 3); i = (i + 1)) {",
        "  escreva(i);",
        "}",
      ].join("\n"),
    );
  });
});

describe("gerarJavaScript: arrays", () => {
  it("declaração vira Array preenchido com o valor-padrão do elemento", () => {
    expect(gerar('int v[3]; string s[2]; bool b[1];')).toBe(
      [
        "let v = new Array(3).fill(0);",
        'let s = new Array(2).fill("");',
        "let b = new Array(1).fill(false);",
      ].join("\n"),
    );
  });

  it("leitura, atribuição e leia por índice chamam os helpers do hospedeiro", () => {
    expect(
      gerar("int v[5]; leia(v[1]); v[0] = v[1] + 1; escreva(v[0]);"),
    ).toBe(
      [
        "let v = new Array(5).fill(0);",
        '__leiaIndice(v, 1, "int", leia);',
        "__escreverIndice(v, 0, (__lerIndice(v, 1) + 1));",
        "escreva(__lerIndice(v, 0));",
      ].join("\n"),
    );
  });
});
