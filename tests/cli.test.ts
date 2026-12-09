import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analisarArgumentos,
  main,
  validarArquivoFkl,
} from "../src/cli.js";

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * Roda `main` capturando stdout/stderr sem tocar o terminal do teste.
 * Não use para executar programa: sem `--emitir-js`, a CLI lê do stdin
 * real — esse caminho é verificado manualmente, não aqui.
 */
function capturarMain(argv: string[]): {
  codigo: number;
  stdout: string;
  stderr: string;
} {
  const stdout = vi
    .spyOn(process.stdout, "write")
    .mockImplementation(() => true);
  const stderr = vi
    .spyOn(process.stderr, "write")
    .mockImplementation(() => true);
  const codigo = main(argv);
  const juntar = (spy: typeof stdout): string =>
    spy.mock.calls.map((call) => String(call[0])).join("");
  return { codigo, stdout: juntar(stdout), stderr: juntar(stderr) };
}

describe("analisarArgumentos", () => {
  it("reconhece um arquivo .fkl e a flag --emitir-js em qualquer posição", () => {
    expect(analisarArgumentos(["programa.fkl"])).toEqual({
      arquivo: "programa.fkl",
      emitirJs: false,
      ajuda: false,
    });
    expect(analisarArgumentos(["--emitir-js", "programa.fkl"])).toEqual({
      arquivo: "programa.fkl",
      emitirJs: true,
      ajuda: false,
    });
  });

  it("reconhece -h/--help", () => {
    expect(analisarArgumentos(["--help"]).ajuda).toBe(true);
  });

  it("opção desconhecida e segundo arquivo são erro de uso", () => {
    expect(() => analisarArgumentos(["--emitir=js"])).toThrow(
      "opção desconhecida",
    );
    expect(() => analisarArgumentos(["a.fkl", "b.fkl"])).toThrow(
      "único arquivo",
    );
  });
});

describe("validarArquivoFkl", () => {
  it("aceita somente a extensão .fkl (decisão D7)", () => {
    expect(() => validarArquivoFkl("ok/programa.fkl")).not.toThrow();
    expect(() => validarArquivoFkl("programa.fk")).toThrow(".fkl");
    expect(() => validarArquivoFkl("programa.txt")).toThrow(".fkl");
    expect(() => validarArquivoFkl("programa")).toThrow(".fkl");
    expect(() => validarArquivoFkl("programa.FKL")).toThrow(".fkl");
  });
});

describe("main", () => {
  it("--help sai 0 mostrando o uso", () => {
    const resultado = capturarMain(["--help"]);

    expect(resultado.codigo).toBe(0);
    expect(resultado.stdout).toContain("Uso:");
    expect(resultado.stdout).toContain(".fkl");
  });

  it("sem arquivo sai 2 mostrando o uso no stderr", () => {
    const resultado = capturarMain([]);

    expect(resultado.codigo).toBe(2);
    expect(resultado.stderr).toContain("Uso:");
  });

  it("extensão errada sai 1 explicando a .fkl", () => {
    const resultado = capturarMain(["programa.txt"]);

    expect(resultado.codigo).toBe(1);
    expect(resultado.stderr).toContain(".fkl");
  });

  it("--emitir-js imprime o JS gerado de um arquivo .fkl temporário", () => {
    const pasta = mkdtempSync(join(tmpdir(), "fk-language-"));
    try {
      const caminho = join(pasta, "programa.fkl");
      writeFileSync(caminho, "int x = 7 / 2;\n", "utf8");

      const resultado = capturarMain([caminho, "--emitir-js"]);

      expect(resultado.codigo).toBe(0);
      expect(resultado.stdout).toContain("__dividirInteira(7, 2)");
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });

  it("erro de compilação sai 1 com linha e coluna", () => {
    const pasta = mkdtempSync(join(tmpdir(), "fk-language-"));
    try {
      const caminho = join(pasta, "ruim.fkl");
      writeFileSync(caminho, "int x = @;\n", "utf8");

      const resultado = capturarMain([caminho, "--emitir-js"]);

      expect(resultado.codigo).toBe(1);
      expect(resultado.stderr).toContain("linha 1, coluna 9");
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});
