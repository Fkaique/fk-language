import type {
  Lexer as NearleyLexer,
  LexerState,
  Token as NearleyToken,
} from "nearley";
import { formatSourceLocation } from "./errors.js";
import { tokenize } from "./lexer.js";
import type { Token } from "./lexer.js";

/**
 * Adaptador entre o nosso lexer (tokenize) e a interface de lexer que o
 * Nearley espera: reset(fonte) prepara a fila de tokens e next() entrega
 * um token por vez. O Parser.feed recebe a fonte inteira e puxa daqui.
 *
 * Por que um adaptador? O `tokenize()` devolve um array pronto, mas o
 * Nearley foi feito para consumir um lexer com cursor — ele chama
 * reset() uma vez e next() até receber `undefined`. Este adaptador é a
 * ponte entre os dois estilos, sem mudar nada no nosso lexer.
 */
class ParserLexer implements NearleyLexer {
  /** Fila de tokens da fonte atual, na ordem. */
  private tokens: Token[] = [];
  /** Índice do próximo token a entregar (o cursor da fila). */
  private proximo = 0;

  /**
   * Chamado uma vez, na carga do código gerado, para cada `%tipo` usado
   * na gramática: decide se o símbolo vira `{ type: "tipo" }`.
   * Respondemos "sim" para todos os tipos pedidos; um nome errado na
   * gramática simplesmente nunca casa com token algum e o parser falha.
   */
  has(_tipo: string): boolean {
    return true;
  }

  /**
   * Prepara a fila para uma fonte nova — ou restaura o cursor a partir
   * de um estado salvo por `save()` (fluxo de save/restore do Nearley,
   * que nós não usamos: fazemos um feed único por parsing).
   * Um `LexError` do nosso `tokenize()` atravessa esta chamada intacto.
   */
  reset(data: string, state?: LexerState): void {
    const indice = state?.index;
    if (typeof indice === "number") {
      this.proximo = indice;
      return;
    }
    this.tokens = tokenize(data);
    this.proximo = 0;
  }

  /** Entrega o próximo token; `undefined` sinaliza o fim da fonte. */
  next(): NearleyToken | undefined {
    const token = this.tokens[this.proximo];
    this.proximo += 1;
    return token;
  }

  /**
   * Fotografa o cursor para um futuro `reset(data, estado)`.
   * O Nearley só carrega esse valor opaco de um lado para o outro;
   * quem o interpreta somos nós: ele é só `{ index }`.
   */
  save(): LexerState {
    return { index: this.proximo };
  }

  /**
   * Monta a primeira linha da mensagem de erro do Nearley. O token que
   * recebemos é um dos nossos, então anexamos "(linha X, coluna Y)"
   * quando ele tem localização.
   */
  formatError(token: NearleyToken, message: string): string {
    const comLocal = token as Partial<Token>;
    if (comLocal.location !== undefined) {
      return `${message} (${formatSourceLocation(comLocal.location)})`;
    }
    return message;
  }
}

/**
 * Instância única referenciada pelo campo `Lexer` da gramática gerada.
 * Como ela guarda fila+cursors, só suporta um parsing por vez — que é
 * exatamente o nosso uso: chamadas sequenciais a `parse()`.
 */
export const fkLexer = new ParserLexer();
