import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compilar } from "../src/compiler.js";
import {
  CompilerError,
  RuntimeError,
  formatSourceLocation,
} from "../src/errors.js";
import { executarJavaScript } from "./execute.js";

/**
 * Casos de arquivo: programas `.fkl` no disco viram testes.
 *
 * Convenção dos diretórios `tests/validos` e `tests/invalidos`:
 * - `<nome>.fkl`     o programa;
 * - `<nome>.entrada` (opcional) linhas entregues ao `leia`, uma por linha;
 * - `<nome>.saida`   saída esperada (só nos válidos), uma linha por
 *                    chamada de `escreva`;
 * - `<nome>.erro`    trecho esperado na mensagem formatada do erro
 *                    (só nos inválidos; cobre erro de compilação e de
 *                    execução, que o mesmo `.fkl` pode disparar).
 */

const DIR_VALIDOS = fileURLToPath(new URL("./validos/", import.meta.url));
const DIR_INVALIDOS = fileURLToPath(
  new URL("./invalidos/", import.meta.url),
);
const DIR_EXEMPLOS = fileURLToPath(new URL("../exemplos/", import.meta.url));

/** Nomes-base (sem extensão) dos programas `.fkl` de um diretório, ordenados. */
function listarProgramas(diretorio: string): string[] {
  return readdirSync(diretorio)
    .filter((arquivo) => arquivo.endsWith(".fkl"))
    .map((arquivo) => arquivo.slice(0, -".fkl".length))
    .sort();
}

/** Texto de um arquivo companheiro, ou `undefined` quando ele não existe. */
function lerCompanheiro(base: string, extensao: string): string | undefined {
  const caminho = `${base}.${extensao}`;
  return existsSync(caminho) ? readFileSync(caminho, "utf8") : undefined;
}

/**
 * Quebra um texto de entrada/saída em linhas, ignorando só o `\n` final
 * do arquivo. (Uma linha vazia de verdade no meio é preservada.)
 */
function linhasDoTexto(texto: string): string[] {
  const normalizado = texto.replace(/\r\n/g, "\n");
  if (normalizado === "") {
    return [];
  }
  return normalizado.replace(/\n$/, "").split("\n");
}

/** Entradas de um caso: o `.entrada` se houver, senão nenhuma. */
function lerEntradas(base: string): string[] {
  const texto = lerCompanheiro(base, "entrada");
  return texto === undefined ? [] : linhasDoTexto(texto);
}

/** Saída esperada de um caso válido (o `.saida` é obrigatório). */
function lerSaidaEsperada(base: string): string[] {
  const texto = lerCompanheiro(base, "saida");
  if (texto === undefined) {
    throw new Error(`caso válido sem arquivo .saida: ${base}`);
  }
  return linhasDoTexto(texto);
}

/**
 * Formata um erro capturado do mesmo jeito que a CLI mostra ao usuário,
 * para o `.erro` poder procurar por "linha X, coluna Y: ..." ou por
 * "erro de execução: ...".
 */
function formatarErro(erro: unknown): string {
  if (erro instanceof RuntimeError) {
    return `erro de execução: ${erro.message}`;
  }
  if (erro instanceof CompilerError) {
    return erro.location !== undefined
      ? `${formatSourceLocation(erro.location)}: ${erro.message}`
      : erro.message;
  }
  return erro instanceof Error ? erro.message : String(erro);
}

/** Compila e executa um `.fkl` do disco com suas entradas companheiras. */
function executarArquivo(base: string): string[] {
  const fonte = readFileSync(`${base}.fkl`, "utf8");
  return executarJavaScript(compilar(fonte).codigoJavaScript, lerEntradas(base));
}

const validos = listarProgramas(DIR_VALIDOS);
const invalidos = listarProgramas(DIR_INVALIDOS);

describe("exemplos válidos (tests/validos)", () => {
  it("há casos registrados para executar", () => {
    expect(validos.length).toBeGreaterThan(0);
  });

  for (const nome of validos) {
    it(`executa ${nome}.fkl produzindo ${nome}.saida`, () => {
      const base = join(DIR_VALIDOS, nome);
      expect(executarArquivo(base)).toEqual(lerSaidaEsperada(base));
    });
  }
});

describe("exemplos inválidos (tests/invalidos)", () => {
  it("há casos registrados para executar", () => {
    expect(invalidos.length).toBeGreaterThan(0);
  });

  for (const nome of invalidos) {
    it(`${nome}.fkl falha com o erro esperado em ${nome}.erro`, () => {
      const base = join(DIR_INVALIDOS, nome);
      const esperado = lerCompanheiro(base, "erro")?.trim();
      expect(esperado, `caso inválido sem .erro: ${base}`).toBeTruthy();

      let erro: unknown;
      try {
        executarArquivo(base);
      } catch (e) {
        erro = e;
      }

      expect(erro, `${nome}.fkl deveria falhar`).toBeDefined();
      expect(formatarErro(erro)).toContain(esperado);
    });
  }
});

describe("programa-problema (exemplos/)", () => {
  it("média ponderada roda pela compilação completa com a saída esperada", () => {
    const base = join(DIR_EXEMPLOS, "media-ponderada");

    expect(executarArquivo(base)).toEqual(lerSaidaEsperada(base));
  });
});
