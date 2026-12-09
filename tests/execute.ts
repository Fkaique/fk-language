import {
  criarHospedeiro,
  executarCodigoGerado,
} from "../src/runtime.js";
import type { FonteEntrada } from "../src/runtime.js";

/**
 * Arnês de execução para testes: roda o JavaScript gerado sobre o
 * runtime REAL (`src/runtime.ts`), mas com a entrada vinda de uma fila
 * de strings do teste e a saída coletada em memória.
 *
 * Ou seja: conversão de `leia`, formatação do `escreva` e os erros de
 * divisão são os do produto; só o terminal é fingido.
 */
export function executarJavaScript(
  codigoJavaScript: string,
  entradas: readonly string[] = [],
): string[] {
  const saidas: string[] = [];
  let proxima = 0;

  const fonte: FonteEntrada = {
    /** Entrega a próxima linha da fila; `undefined` quando ela acaba. */
    lerLinha(): string | undefined {
      const linha = entradas[proxima];
      proxima += 1;
      return linha;
    },
  };

  const hospedeiro = criarHospedeiro(fonte, {
    /** Coleta cada linha impressa pelo programa, na ordem. */
    escreverLinha(linha: string): void {
      saidas.push(linha);
    },
  });

  executarCodigoGerado(codigoJavaScript, hospedeiro);
  return saidas;
}
