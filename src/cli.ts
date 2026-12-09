#!/usr/bin/env node
import { readFileSync, realpathSync } from "node:fs";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compilar } from "./compiler.js";
import {
  CompilerError,
  RuntimeError,
  formatSourceLocation,
} from "./errors.js";
import { executarCodigoGerado, hospedeiroNode } from "./runtime.js";

/**
 * Linha de comando do compilador FK Language.
 *
 * Uso:
 *   fkc <arquivo.fkl>              compila e executa (lê/escreve no terminal)
 *   fkc <arquivo.fkl> --emitir-js  só compila e imprime o JavaScript gerado
 *
 * Código de saída: 0 = sucesso, 1 = erro (compilação ou execução),
 * 2 = uso incorreto (sem arquivo, opção desconhecida etc.).
 * A extensão `.fkl` é validada aqui (decisão D7 da especificação).
 */
const USO = `Uso: fkc <arquivo.fkl> [--emitir-js]

  <arquivo.fkl>    programa FK Language para compilar (e executar, sem a flag)
  --emitir-js      imprime o JavaScript gerado em vez de executar
  -h, --help       mostra esta ajuda`;

/** Argumentos já interpretados da linha de comando. */
export interface OpcoesCli {
  /** Arquivo `.fkl` recebido, ou `null` quando nenhum foi passado. */
  arquivo: string | null;
  /** Verdadeiro quando `--emitir-js` estava presente. */
  emitirJs: boolean;
  /** Verdadeiro quando `-h`/`--help` estava presente. */
  ajuda: boolean;
}

/**
 * Interpreta `argv` (sem o `node` e sem o caminho do script).
 * Aceita no máximo um arquivo; opção iniciada por `-` que não seja
 * conhecida é erro de uso, para ninguém digitar `--emitir=js` achando
 * que funcionou.
 */
export function analisarArgumentos(argv: readonly string[]): OpcoesCli {
  const opcoes: OpcoesCli = { arquivo: null, emitirJs: false, ajuda: false };
  for (const argumento of argv) {
    if (argumento === "--emitir-js") {
      opcoes.emitirJs = true;
    } else if (argumento === "-h" || argumento === "--help") {
      opcoes.ajuda = true;
    } else if (argumento.startsWith("-")) {
      throw new Error(`opção desconhecida: ${argumento}`);
    } else if (opcoes.arquivo !== null) {
      throw new Error(
        `esperado um único arquivo .fkl, mas recebi também '${argumento}'`,
      );
    } else {
      opcoes.arquivo = argumento;
    }
  }
  return opcoes;
}

/**
 * Garante a extensão oficial `.fkl` (D7). A comparação é exata:
 * `.FKL` maiúsculo conta como outra extensão, para a regra ser simples.
 */
export function validarArquivoFkl(caminho: string): void {
  if (extname(caminho) !== ".fkl") {
    throw new Error(`o arquivo precisa ter extensão .fkl: ${caminho}`);
  }
}

/** Mensagem de uma linha para cada tipo de erro que pode chegar ao usuário. */
export function formatarErro(erro: unknown): string {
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

/**
 * Ponto de entrada da CLI. Devolve o código de saída em vez de chamar
 * `process.exit`, para poder ser testada; o guarda no fim do arquivo
 * é quem atribui o código ao processo.
 */
export function main(argv: readonly string[] = process.argv.slice(2)): number {
  try {
    const opcoes = analisarArgumentos(argv);
    if (opcoes.ajuda) {
      process.stdout.write(`${USO}\n`);
      return 0;
    }
    if (opcoes.arquivo === null) {
      process.stderr.write(`${USO}\n`);
      return 2;
    }

    validarArquivoFkl(opcoes.arquivo);
    const fonte = readFileSync(opcoes.arquivo, "utf8");
    const { codigoJavaScript } = compilar(fonte);

    if (opcoes.emitirJs) {
      if (codigoJavaScript.length > 0) {
        process.stdout.write(`${codigoJavaScript}\n`);
      }
      return 0;
    }

    executarCodigoGerado(codigoJavaScript, hospedeiroNode());
    return 0;
  } catch (erro) {
    process.stderr.write(`${formatarErro(erro)}\n`);
    return 1;
  }
}

// Só roda como programa quando este arquivo é o ponto de entrada
// (`node dist/cli.js ...` ou o bin `fkc` linkado); importar o módulo
// (testes) não executa nada. Os dois lados vão para o caminho REAL:
// via bin, `argv[1]` é o symlink `fkc`, enquanto `import.meta.url`
// já vem resolvido para o `dist/cli.js` de verdade.
const caminhoDesteArquivo = realpathSync(fileURLToPath(import.meta.url));
const caminhoEntrada =
  process.argv[1] !== undefined
    ? realpathSync(resolve(process.argv[1]))
    : undefined;
if (caminhoEntrada === caminhoDesteArquivo) {
  process.exitCode = main();
}
