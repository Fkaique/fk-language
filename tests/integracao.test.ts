import { describe, expect, it } from "vitest";
import { compilar } from "../src/compiler.js";
import { executarJavaScript } from "./execute.js";
import { RuntimeError, SemanticError } from "../src/errors.js";

/** Ponta a ponta: fonte FK Language → compilar → executar o JS → linhas de saída. */
function executarPrograma(fonte: string, entradas: string[] = []): string[] {
  return executarJavaScript(compilar(fonte).codigoJavaScript, entradas);
}

describe("integração: programas FK Language executando de ponta a ponta", () => {
  it("aritmética com precedência e divisão int/float (exemplo 8.2 da spec)", () => {
    const saidas = executarPrograma(`
      int a = 2 + 3 * 4;
      int b = (2 + 3) * 4;
      float c = 7.0 / 2;
      int d = 7 / 2;
      escreva(a, " ", b, " ", c, " ", d);
    `);

    expect(saidas).toEqual(["14 20 3.5 3"]);
  });

  it("valores-padrão, concatenação e bool impresso em português", () => {
    const saidas = executarPrograma(`
      string nome = "Ana";
      int idade;
      bool ok = verdadeiro;
      escreva(nome, " ", idade, " ", ok);
    `);

    expect(saidas).toEqual(["Ana 0 verdadeiro"]);
  });

  it("leia converte cada entrada conforme o tipo declarado do alvo", () => {
    const saidas = executarPrograma(
      `
      string nome;
      int idade;
      float altura;
      leia(nome);
      leia(idade);
      leia(altura);
      escreva(nome, " terá ", idade + 1, " anos; altura ", altura);
      `,
      ["Ana", "20", "1.75"],
    );

    expect(saidas).toEqual(["Ana terá 21 anos; altura 1.75"]);
  });

  it("escape \\n dentro da string vira quebra de linha na saída", () => {
    const saidas = executarPrograma(String.raw`escreva("linha1\nlinha2");`);

    expect(saidas).toEqual(["linha1\nlinha2"]);
  });

  it("entrada inválida para int é erro de execução", () => {
    expect(() => executarPrograma("int n; leia(n);", ["abc"])).toThrow(
      "entrada inválida para int",
    );
  });

  it("divisão e resto por zero são RuntimeError, não Infinity/NaN", () => {
    expect(() => executarPrograma("int x = 1 / 0;")).toThrow(RuntimeError);
    expect(() => executarPrograma("int x = 1 % 0;")).toThrow("resto por zero");
  });

  it("pedir dado além da fila fornecida é erro de execução", () => {
    expect(() => executarPrograma("int n; leia(n);", [])).toThrow("entrada esgotada");
  });

  it("compilar devolve a AST junto do código", () => {
    const resultado = compilar("int x = 1;");

    expect(resultado.programa.kind).toBe("Programa");
    expect(resultado.codigoJavaScript).toBe("let x = 1;");
  });

  it("erro semântico impede a geração (a cadeia para antes do codegen)", () => {
    expect(() => compilar('int x = "texto";')).toThrow(SemanticError);
  });
});

describe("integração: condicionais em execução", () => {
  it("se/senao com leitura de idade (exemplo 8.3 da spec)", () => {
    const fonte = `
      int idade;
      leia(idade);
      se (idade >= 18) {
        escreva("maior de idade");
      } senao {
        escreva("menor de idade");
      }
    `;

    expect(executarPrograma(fonte, ["20"])).toEqual(["maior de idade"]);
    expect(executarPrograma(fonte, ["15"])).toEqual(["menor de idade"]);
  });

  it("condição lógica composta com && e ! (exemplo 8.4 da spec)", () => {
    const saidas = executarPrograma(`
      int nota = 7;
      bool aprovado = nota >= 6 && nota <= 10 && !falso;
      se (aprovado) {
        escreva("aprovado");
      } senao {
        escreva("reprovado");
      }
    `);

    expect(saidas).toEqual(["aprovado"]);
  });

  it("se dentro de se: escopos aninhados executam sem colisão de let", () => {
    const saidas = executarPrograma(`
      int x = 1;
      se (verdadeiro) {
        string x = "sombra";
        escreva(x);
        se (x == "sombra") {
          escreva("viu a sombra");
        }
      }
      escreva(x);
    `);

    expect(saidas).toEqual(["sombra", "viu a sombra", "1"]);
  });

  it("comparação de strings escolhe o ramo lexicograficamente", () => {
    const saidas = executarPrograma(`
      string nome = "bia";
      se (nome > "ana") {
        escreva("depois de ana");
      } senao {
        escreva("antes");
      }
    `);

    expect(saidas).toEqual(["depois de ana"]);
  });
});

describe("integração: laços em execução", () => {
  it("enquanto conta até 3 (exemplo 8.5 da spec)", () => {
    const saidas = executarPrograma(`
      int i = 1;
      enquanto (i <= 3) {
        escreva("volta ", i);
        i = i + 1;
      }
    `);

    expect(saidas).toEqual(["volta 1", "volta 2", "volta 3"]);
  });

  it("para soma de 1 a 10 e o i externo sombreado sobrevive (exemplo 8.6)", () => {
    const saidas = executarPrograma(`
      int i = 99;
      int soma = 0;
      para (int i = 1; i <= 10; i = i + 1) {
        soma = soma + i;
      }
      escreva(soma, " ", i);
    `);

    expect(saidas).toEqual(["55 99"]);
  });

  it("para com inicialização por atribuição deixa a variável viva depois", () => {
    const saidas = executarPrograma(`
      int i;
      para (i = 0; i < 3; i = i + 1) {
        escreva(i);
      }
      escreva("fim ", i);
    `);

    expect(saidas).toEqual(["0", "1", "2", "fim 3"]);
  });

  it("laços aninhados produzem a tabuada de 2 até onde a condição manda", () => {
    const saidas = executarPrograma(`
      int n = 2;
      enquanto (n <= 3) {
        int m = 1;
        enquanto (m <= 2) {
          escreva(n, " x ", m, " = ", n * m);
          m = m + 1;
        }
        n = n + 1;
      }
    `);

    expect(saidas).toEqual(["2 x 1 = 2", "2 x 2 = 4", "3 x 1 = 3", "3 x 2 = 6"]);
  });
});

describe("integração: arrays em execução", () => {
  it("preenche um vetor com leia e soma os valores (exemplo 8.7 da spec)", () => {
    const saidas = executarPrograma(
      `
      int v[5];
      para (int i = 0; i < 5; i = i + 1) {
        leia(v[i]);
      }
      int soma = 0;
      para (int i = 0; i < 5; i = i + 1) {
        soma = soma + v[i];
      }
      escreva("soma = ", soma);
      `,
      ["1", "2", "3", "4", "5"],
    );

    expect(saidas).toEqual(["soma = 15"]);
  });

  it("elementos começam com o valor-padrão do tipo", () => {
    const saidas = executarPrograma(`
      int v[3];
      string nomes[2];
      escreva(v[2], " ", nomes[1], "fim");
    `);

    expect(saidas).toEqual(["0 fim"]);
  });

  it("índice calculado fora dos limites é RuntimeError ao ler", () => {
    expect(() =>
      executarPrograma(`
        int v[3];
        int i = 3;
        escreva(v[i]);
      `),
    ).toThrow("índice fora dos limites: 3");
  });

  it("índice negativo calculado é RuntimeError ao escrever", () => {
    expect(() =>
      executarPrograma(`
        int v[3];
        int i = 0 - 1;
        v[i] = 9;
      `),
    ).toThrow(RuntimeError);
  });

  it("leia com índice inválido não consome a entrada (erro antes da leitura)", () => {
    expect(() =>
      executarPrograma("int v[2]; leia(v[9]);", ["123"]),
    ).toThrow("índice fora dos limites");
  });
});
