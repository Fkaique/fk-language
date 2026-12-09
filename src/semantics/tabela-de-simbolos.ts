import type { SourceLocation } from "../errors.js";
import { SemanticError } from "../errors.js";
import type { TipoPrimitivo } from "../ast/nodes.js";

/**
 * Um nome declarado no programa, com o que sabemos sobre ele.
 *
 * É uma união discriminada por `categoria`: uma variável escalar não
 * tem tamanho; um array tem. Quem consome (`resolver`/`consultar`)
 * estreita pelo campo, sem casts — usar array como escalar (ou o
 * contrário) vira erro tratado no verificador, não surpresa depois.
 */
export type Simbolo = SimboloVariavel | SimboloArray;

/** Base comum dos símbolos: todo nome tem nome, tipo e posição. */
interface SimboloBase {
  /** Nome exatamente como escrito no fonte. */
  nome: string;
  /**
   * Tipo declarado (`int`, `float`, `string` ou `bool`) — no caso de
   * array, o tipo de CADA elemento.
   */
  tipo: TipoPrimitivo;
  /** Posição da declaração, para mensagens de erro de redeclaração. */
  loc: SourceLocation;
}

/** Uma variável escalar comum: `int x;` */
export interface SimboloVariavel extends SimboloBase {
  categoria: "variavel";
}

/** Um array homogêneo de tamanho fixo: `int v[5];` */
export interface SimboloArray extends SimboloBase {
  categoria: "array";
  /** Quantidade de elementos declarada (positiva; o verificador garante). */
  tamanho: number;
}

/**
 * Tabela de símbolos: a pilha de escopos com os nomes declarados.
 *
 * Um *escopo* é a região do programa onde um nome vale. Internamente
 * há uma pilha de mapas: o índice 0 é o escopo global (nível raiz) e
 * cada bloco `{ }` futuro empilha um mapa novo ao entrar e desempilha
 * ao sair. A busca (`resolver`) anda da pilha do topo para a base,
 * isto é, do escopo mais interno para o mais externo — é isso que
 * implementa o sombreamento: o nome interno é achado antes.
 *
 * A tabela NÃO verifica tipos de expressões: ela só guarda e acha
 * nomes. Quem pergunta "este uso está certo?" é o verificador
 * (Etapa 6), que usa estas consultas.
 */
export class TabelaDeSimbolos {
  /** Pilha de escopos; o último é o escopo atual (o mais interno). */
  private escopos: Map<string, Simbolo>[] = [new Map()];

  /** Quantidade de escopos abertos agora (1 = só o global). */
  get profundidade(): number {
    return this.escopos.length;
  }

  /** O mapa do escopo mais interno, onde declarações novas acontecem. */
  private get escopoAtual(): Map<string, Simbolo> {
    // A pilha nunca fica vazia: sairEscopo se recusa a fechar o global.
    return this.escopos[this.escopos.length - 1]!;
  }

  /**
   * Registra um símbolo NO ESCOPO ATUAL.
   *
   * Só olha o escopo mais interno: declarar de novo um nome que existe
   * no mesmo escopo é erro (regra da especificação); declarar um nome
   * que só existe num escopo externo é o sombreamento permitido.
   * O erro aponta para a posição da nova declaração (`simbolo.loc`).
   */
  declarar(simbolo: Simbolo): void {
    if (this.escopoAtual.has(simbolo.nome)) {
      throw new SemanticError(
        `'${simbolo.nome}' já foi declarado neste escopo`,
        simbolo.loc,
      );
    }
    this.escopoAtual.set(simbolo.nome, simbolo);
  }

  /**
   * Procura um nome do escopo mais interno para o mais externo.
   *
   * @param nome nome a resolver
   * @param loc posição do USO (ex.: do nó Identificador), para o erro
   *            apontar onde o nome foi usado, não onde era esperado
   * @throws SemanticError se o nome não existe em escopo algum
   */
  resolver(nome: string, loc?: SourceLocation): Simbolo {
    const encontrado = this.consultar(nome);
    if (encontrado === undefined) {
      throw new SemanticError(`'${nome}' não foi declarado`, loc);
    }
    return encontrado;
  }

  /** Como `resolver`, mas devolve `undefined` em vez de lançar erro. */
  consultar(nome: string): Simbolo | undefined {
    for (let i = this.escopos.length - 1; i >= 0; i--) {
      const simbolo = this.escopos[i]!.get(nome);
      if (simbolo !== undefined) {
        return simbolo;
      }
    }
    return undefined;
  }

  /** Verdadeiro somente se o nome está declarado no escopo atual. */
  estaNoEscopoAtual(nome: string): boolean {
    return this.escopoAtual.has(nome);
  }

  /** Abre um escopo novo (entrada de um bloco `{ }`) e passa a valer ele. */
  entrarEscopo(): void {
    this.escopos.push(new Map());
  }

  /**
   * Fecha o escopo atual, descartando seus nomes. Um nome sombreado
   * volta a ser o externo a partir daqui.
   *
   * Fechar o escopo global é erro de uso interno do compilador (todo
   * bloco aberto pelo verificador é fechado por ele), então lançamos
   * em vez de fingir que nada aconteceu.
   */
  sairEscopo(): void {
    if (this.escopos.length === 1) {
      throw new SemanticError("não há escopo aberto para fechar");
    }
    this.escopos.pop();
  }
}
