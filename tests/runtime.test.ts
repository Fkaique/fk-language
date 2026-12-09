import { describe, expect, it } from "vitest";
import { criarHospedeiro } from "../src/runtime.js";
import { RuntimeError } from "../src/errors.js";

/** Monta um hospedeiro com entrada em fila e saída coletada em memória. */
function hospedeiroCom(entradas: string[]) {
  const saidas: string[] = [];
  let proxima = 0;
  const hospedeiro = criarHospedeiro(
    {
      lerLinha(): string | undefined {
        const linha = entradas[proxima];
        proxima += 1;
        return linha;
      },
    },
    {
      escreverLinha(linha: string): void {
        saidas.push(linha);
      },
    },
  );
  return { hospedeiro, saidas };
}

describe("runtime: escreva", () => {
  it("junta os valores sem separador e formata bool em português", () => {
    const { hospedeiro, saidas } = hospedeiroCom([]);

    hospedeiro.escreva("soma = ", 42, " ", 1.5, " ", true, "/", false);

    expect(saidas).toEqual(["soma = 42 1.5 verdadeiro/falso"]);
  });
});

describe("runtime: leia por tipo", () => {
  it("converte int, float e string a partir das linhas seguintes", () => {
    const { hospedeiro } = hospedeiroCom([" -42 ", ".5", "texto com espaços"]);

    expect(hospedeiro.leia("int")).toBe(-42);
    expect(hospedeiro.leia("float")).toBe(0.5);
    expect(hospedeiro.leia("string")).toBe("texto com espaços");
  });

  it("número inválido é RuntimeError", () => {
    const { hospedeiro } = hospedeiroCom(["abc"]);

    expect(() => hospedeiro.leia("int")).toThrow(RuntimeError);
    expect(() => hospedeiro.leia("int")).toThrow("entrada esgotada");
  });

  it("float inválido é RuntimeError", () => {
    const { hospedeiro } = hospedeiroCom(["1,5"]);

    expect(() => hospedeiro.leia("float")).toThrow("entrada inválida para float");
  });

  it("pedir além do fim da entrada é RuntimeError", () => {
    const { hospedeiro } = hospedeiroCom([]);

    expect(() => hospedeiro.leia("string")).toThrow(RuntimeError);
    expect(() => hospedeiro.leia("string")).toThrow("entrada esgotada");
  });
});

describe("runtime: divisão e resto", () => {
  it("divisão inteira trunca para zero nos dois sinais", () => {
    const { hospedeiro } = hospedeiroCom([]);

    expect(hospedeiro.__dividirInteira(7, 2)).toBe(3);
    expect(hospedeiro.__dividirInteira(-7, 2)).toBe(-3);
  });

  it("divisão real não trunca", () => {
    const { hospedeiro } = hospedeiroCom([]);

    expect(hospedeiro.__dividirReal(7, 2)).toBe(3.5);
  });

  it("resto segue o sinal do dividendo, como a divisão truncada", () => {
    const { hospedeiro } = hospedeiroCom([]);

    expect(hospedeiro.__resto(7, 3)).toBe(1);
    expect(hospedeiro.__resto(-7, 3)).toBe(-1);
  });

  it("divisor zero é RuntimeError nas três operações", () => {
    const { hospedeiro } = hospedeiroCom([]);

    expect(() => hospedeiro.__dividirInteira(1, 0)).toThrow("divisão por zero");
    expect(() => hospedeiro.__dividirReal(1, 0)).toThrow("divisão por zero");
    expect(() => hospedeiro.__resto(1, 0)).toThrow("resto por zero");
    expect(() => hospedeiro.__resto(1, 0)).toThrow(RuntimeError);
  });
});

describe("runtime: índices de array", () => {
  it("lê e escreve elementos dentro dos limites", () => {
    const { hospedeiro } = hospedeiroCom([]);
    const vetor: unknown[] = [10, 20, 30];

    hospedeiro.__escreverIndice(vetor, 1, 99);

    expect(hospedeiro.__lerIndice(vetor, 1)).toBe(99);
    expect(vetor).toEqual([10, 99, 30]);
  });

  it("índice igual ao tamanho ou negativo é RuntimeError nas três vias", () => {
    const { hospedeiro } = hospedeiroCom(["7"]);
    const vetor: unknown[] = [1, 2, 3];

    expect(() => hospedeiro.__lerIndice(vetor, 3)).toThrow(
      "índice fora dos limites: 3 (array tem 3 elementos)",
    );
    expect(() => hospedeiro.__escreverIndice(vetor, -1, 0)).toThrow(RuntimeError);
    expect(() =>
      hospedeiro.__leiaIndice(vetor, 99, "int", hospedeiro.leia),
    ).toThrow("índice fora dos limites");
  });

  it("leia para elemento confere o índice ANTES de consumir a entrada", () => {
    const { hospedeiro } = hospedeiroCom(["7", "8"]);
    const vetor: unknown[] = [0, 0];

    expect(() =>
      hospedeiro.__leiaIndice(vetor, 5, "int", hospedeiro.leia),
    ).toThrow(RuntimeError);
    // A entrada "7" não foi gasta pelo acesso inválido:
    hospedeiro.__leiaIndice(vetor, 1, "int", hospedeiro.leia);
    expect(vetor).toEqual([0, 7]);
  });
});
