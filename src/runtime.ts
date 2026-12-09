import { readSync } from "node:fs";
import { RuntimeError } from "./errors.js";

/**
 * Runtime: as funções hospedeiras que o JavaScript gerado chama.
 *
 * O codegen emite um fragmento que referencia `escreva`, `leia`, os
 * auxiliares de divisão/resto e os de índice de array (`__lerIndice`,
 * `__escreverIndice`, `__leiaIndice`). Quem as
 * fornece é este módulo — a CLI com o terminal real (`hospedeiroNode`),
 * os testes com entrada/saída falsas (`criarHospedeiro`). O compilador
 * em si não faz nenhuma E/S.
 *
 * Por que leitura síncrona “na mão”? Um programa FK Language lê com
 * `leia(x);` no meio dos comandos; para o JS gerado continuar sendo
 * uma sequência direta de comandos, `leia` precisa BLOQUEAR até a
 * pessoa digitar a linha. A stdlib do Node não tem leitura de linha
 * síncrona pronta, então lemos o descritor 0 com `fs.readSync`
 * (ver `LeitorLinhaSincronoStdin` abaixo).
 */

/** Tipos que `leia` sabe converter (`bool` é proibido pela semântica). */
export type TipoLeitura = "int" | "float" | "string";

/** Fonte de linhas para o `leia`: devolve `undefined` no fim da entrada. */
export interface FonteEntrada {
  lerLinha(): string | undefined;
}

/** Destino das linhas do `escreva` (sem a quebra de linha; esta é nossa). */
export interface DestinoSaida {
  escreverLinha(linha: string): void;
}

/** O contrato completo que o código gerado espera encontrar no escopo. */
export interface HospedeiroExecucao {
  escreva(...valores: unknown[]): void;
  leia(tipo: TipoLeitura): number | string;
  __dividirInteira(dividendo: number, divisor: number): number;
  __dividirReal(dividendo: number, divisor: number): number;
  __resto(dividendo: number, divisor: number): number;
  __lerIndice(vetor: unknown[], indice: number): unknown;
  __escreverIndice(vetor: unknown[], indice: number, valor: unknown): void;
  __leiaIndice(
    vetor: unknown[],
    indice: number,
    tipo: TipoLeitura,
    leia: (tipo: TipoLeitura) => number | string,
  ): void;
}

/** Formata um valor como a linguagem manda ver (`bool` em português). */
function formatarValor(valor: unknown): string {
  if (typeof valor === "boolean") {
    return valor ? "verdadeiro" : "falso";
  }
  if (typeof valor === "string") {
    return valor;
  }
  if (typeof valor === "number") {
    return String(valor);
  }
  throw new RuntimeError(`valor não imprimível: ${String(valor)}`);
}

/** Divisão inteira da regra D6: trunca para zero, e zero é erro. */
function dividirInteira(dividendo: number, divisor: number): number {
  if (divisor === 0) {
    throw new RuntimeError("divisão por zero");
  }
  return Math.trunc(dividendo / divisor);
}

/** Divisão real: como a do JS, exceto pelo zero, que aqui é erro. */
function dividirReal(dividendo: number, divisor: number): number {
  if (divisor === 0) {
    throw new RuntimeError("divisão por zero");
  }
  return dividendo / divisor;
}

/**
 * Resto da divisão inteira truncada. O `%` do JavaScript já é esse
 * resto (sinal do dividendo), então só falta barrar o divisor zero —
 * no JS, ele viraria `NaN` silencioso.
 */
function resto(dividendo: number, divisor: number): number {
  if (divisor === 0) {
    throw new RuntimeError("resto por zero");
  }
  return dividendo % divisor;
}

/**
 * A única checagem de limites do runtime, compartilhada pelos três
 * acessos: índice fora de `[0, tamanho)` é `RuntimeError` — sem ela,
 * o JS devolveria `undefined` (leitura) ou estenderia o array
 * (escrita), os dois silenciosamente errados para a FK Language.
 */
function verificarLimite(vetor: unknown[], indice: number): void {
  if (indice < 0 || indice >= vetor.length) {
    throw new RuntimeError(
      `índice fora dos limites: ${indice} (array tem ${vetor.length} elementos)`,
    );
  }
}

/** Leitura de elemento com limites conferidos. */
function lerIndice(vetor: unknown[], indice: number): unknown {
  verificarLimite(vetor, indice);
  return vetor[indice];
}

/** Escrita de elemento com limites conferidos (nunca estende o array). */
function escreverIndice(
  vetor: unknown[],
  indice: number,
  valor: unknown,
): void {
  verificarLimite(vetor, indice);
  vetor[indice] = valor;
}

/**
 * Leitura de entrada direto para um elemento. A ordem importa: os
 * limites são conferidos ANTES de consumir qualquer entrada — um
 * índice inválido não pode gastar o dado que a pessoa digitou.
 * Recebe a função `leia` do hospedeiro para converter/valida o tipo.
 */
function leiaIndice(
  vetor: unknown[],
  indice: number,
  tipo: TipoLeitura,
  leia: (tipo: TipoLeitura) => number | string,
): void {
  verificarLimite(vetor, indice);
  vetor[indice] = leia(tipo);
}

/**
 * Monta o hospedeiro sobre uma fonte e um destino quaisquer.
 * É esta função que os testes usam com filas em memória, e a que a
 * CLI usa (via `hospedeiroNode`) com o stdin/stdout reais.
 */
export function criarHospedeiro(
  entrada: FonteEntrada,
  saida: DestinoSaida,
): HospedeiroExecucao {
  return {
    /** Junta os valores SEM separador e fecha a linha (regra C1). */
    escreva(...valores: unknown[]): void {
      saida.escreverLinha(valores.map(formatarValor).join(""));
    },

    /**
     * Consome UMA linha da fonte e converte pelo tipo pedido:
     * - `int`/`float`: texto numérico (espaços nas bordas são ignorados);
     * - `string`: a linha como veio.
     * Fim da fonte ou número inválido viram `RuntimeError`.
     */
    leia(tipo: TipoLeitura): number | string {
      const texto = entrada.lerLinha();
      if (texto === undefined) {
        throw new RuntimeError(
          "entrada esgotada: o programa pediu um dado, mas não há mais entrada",
        );
      }
      switch (tipo) {
        case "int": {
          const aparado = texto.trim();
          if (!/^[+-]?\d+$/.test(aparado)) {
            throw new RuntimeError(
              `entrada inválida para int: ${JSON.stringify(texto)}`,
            );
          }
          return Number.parseInt(aparado, 10);
        }
        case "float": {
          const aparado = texto.trim();
          if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(aparado)) {
            throw new RuntimeError(
              `entrada inválida para float: ${JSON.stringify(texto)}`,
            );
          }
          return Number(aparado);
        }
        case "string":
          return texto;
      }
    },

    __dividirInteira: dividirInteira,
    __dividirReal: dividirReal,
    __resto: resto,
    __lerIndice: lerIndice,
    __escreverIndice: escreverIndice,
    __leiaIndice: leiaIndice,
  };
}

/**
 * Leitor de linhas do stdin, síncrono, um pedaço de cada vez.
 *
 * Mantém um buffer com o que já foi lido mas ainda não foi entregue:
 * um `readSync` pode trazer várias linhas de uma vez (entrada por
 * arquivo/pipe) — elas ficam na fila para os próximos `leia`, e a
 * última linha sem `\n` no EOF ainda é entregue uma vez antes do fim.
 *
 * Limitações assumidas: é POSIX; no terminal interativo depende do
 * modo canônico do TTY (a linha só chega ao processo no Enter, que é
 * o comportamento esperado de um `leia`); lê byte a byte em blocos,
 * o que basta para entradas de programa de ensino.
 */
export class LeitorLinhaSincronoStdin implements FonteEntrada {
  /** Bytes lidos e ainda não entregues a nenhum `lerLinha`. */
  private buffer: Buffer = Buffer.alloc(0);

  lerLinha(): string | undefined {
    let quebra = this.buffer.indexOf(0x0a); // "\n"
    while (quebra === -1) {
      const chunk = Buffer.alloc(1024);
      const lidos = readSync(0, chunk, 0, chunk.length, null);
      if (lidos === 0) {
        break; // EOF: sai com o que houver no buffer (talvez nada)
      }
      this.buffer = Buffer.concat([this.buffer, chunk.subarray(0, lidos)]);
      quebra = this.buffer.indexOf(0x0a);
    }

    if (this.buffer.length === 0) {
      return undefined;
    }
    const fim = quebra === -1 ? this.buffer.length : quebra;
    const bytes = this.buffer.subarray(0, fim);
    this.buffer = this.buffer.subarray(quebra === -1 ? fim : fim + 1);
    const linha = bytes.toString("utf8");
    return linha.endsWith("\r") ? linha.slice(0, -1) : linha;
  }
}

/** Hospedeiro pronto para rodar num terminal Node (stdin/stdout). */
export function hospedeiroNode(): HospedeiroExecucao {
  return criarHospedeiro(new LeitorLinhaSincronoStdin(), {
    escreverLinha(linha: string): void {
      process.stdout.write(`${linha}\n`);
    },
  });
}

/**
 * Executa um fragmento gerado ligando as funções do hospedeiro como
 * parâmetros da função JS criada — é assim que `escreva`/`leia`/etc.
 * viram variáveis no escopo do código gerado.
 *
 * Segurança: `new Function` é um `eval` disfarçado. Só execute código
 * gerado por ESTE compilador a partir de fontes confiáveis (a CLI é
 * para os programas do próprio usuário, localmente; nada de servidor).
 */
export function executarCodigoGerado(
  codigoJavaScript: string,
  hospedeiro: HospedeiroExecucao,
): void {
  const executar = new Function(
    "escreva",
    "leia",
    "__dividirInteira",
    "__dividirReal",
    "__resto",
    "__lerIndice",
    "__escreverIndice",
    "__leiaIndice",
    codigoJavaScript,
  ) as (...args: unknown[]) => void;
  executar(
    hospedeiro.escreva,
    hospedeiro.leia,
    hospedeiro.__dividirInteira,
    hospedeiro.__dividirReal,
    hospedeiro.__resto,
    hospedeiro.__lerIndice,
    hospedeiro.__escreverIndice,
    hospedeiro.__leiaIndice,
  );
}
