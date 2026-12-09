import type { SourceLocation } from "../errors.js";

/**
 * Tipos da AST (árvore sintática abstrata) — subconjunto até a Etapa 11.
 *
 * A AST é a ponte entre o parser e as etapas seguintes (semântica e
 * geração de código): o parser a produz, os outros módulos apenas a
 * leem. Por isso estes nós são objetos puros, sem métodos nem lógica.
 *
 * Cada nó tem um campo `kind` com um literal diferente — isso se chama
 * *discriminated union* (união discriminada): dado um `Comando`, o
 * TypeScript estreita o tipo pelo `kind` ao usar `switch`, sem casts.
 *
 * Regra do campo `loc` em todos os nós: a posição do PRIMEIRO token do
 * trecho (a palavra-chave numa declaração, o nome numa atribuição, o
 * operando esquerdo num binário). É daqui que os erros semânticos
 * futuros tiram linha/coluna.
 *
 * Etapas futuras acrescentam nós aqui (índice de array etc.) sem
 * mudar os que já existem.
 */

/** Os quatro tipos primitivos da linguagem (Etapa 4: ainda sem arrays). */
export type TipoPrimitivo = "int" | "float" | "string" | "bool";

/** Raiz da árvore: tudo que foi escrito no programa. */
export interface Programa {
  kind: "Programa";
  /** Comandos na ordem em que aparecem no fonte. */
  corpo: Comando[];
  /** Posição do primeiro comando; de um programa vazio, linha 1, coluna 1. */
  loc: SourceLocation;
}

/** Qualquer comando executável da linguagem (nesta etapa, dez formas). */
export type Comando =
  | Declaracao
  | DeclaracaoArray
  | Atribuicao
  | AtribuicaoIndice
  | Leitura
  | Escrita
  | Bloco
  | Se
  | Enquanto
  | Para;

/** Declaração de variável escalar: `tipo nome (= expressao)? ;` */
export interface Declaracao {
  kind: "Declaracao";
  /** Tipo declarado, exatamente como escrito (`"int"`, `"float"`...). */
  tipo: TipoPrimitivo;
  /** Nome da variável sendo criada. */
  nome: string;
  /** Expressão inicial, ou `null` quando a declaração não tem `= ...`. */
  inicializador: Expressao | null;
  loc: SourceLocation;
}

/**
 * Declaração de array homogêneo: `tipo nome[tamanho] ;`
 *
 * O tamanho é um literal inteiro já lido do fonte (a gramática só
 * aceita `INTEIRO` aqui, nunca uma expressão). Se é positivo é regra
 * da semântica; não existe inicializador de array na v1.
 */
export interface DeclaracaoArray {
  kind: "DeclaracaoArray";
  /** Tipo de cada elemento do array. */
  tipo: TipoPrimitivo;
  /** Nome do array. */
  nome: string;
  /** Quantidade de elementos, como escrita no fonte. */
  tamanho: number;
  loc: SourceLocation;
}

/** Atribuição a variável escalar já declarada: `nome = expressao ;` */
export interface Atribuicao {
  kind: "Atribuicao";
  /** Nome da variável que recebe o valor. */
  nome: string;
  /** Expressão cujo valor será atribuído. */
  valor: Expressao;
  loc: SourceLocation;
}

/**
 * Atribuição a um elemento de array: `nome[indice] = expressao ;`
 * O `alvo` é um nó `Indice` completo (nome + expressão de índice).
 */
export interface AtribuicaoIndice {
  kind: "AtribuicaoIndice";
  /** Elemento que recebe o valor. */
  alvo: Indice;
  /** Expressão cujo valor será atribuído ao elemento. */
  valor: Expressao;
  /** Posição do nome do array (primeiro token do comando). */
  loc: SourceLocation;
}

/**
 * Leitura de entrada: `leia(alvo);`
 * O alvo é um `Identificador` (variável escalar) ou um `Indice`
 * (elemento de array) — é a mesma distinção que a semântica confere.
 */
export interface Leitura {
  kind: "Leitura";
  /** Variável ou elemento que receberá o valor digitado. */
  alvo: Identificador | Indice;
  loc: SourceLocation;
}

/** Escrita de um ou mais valores: `escreva(expressao, ...);` */
export interface Escrita {
  kind: "Escrita";
  /** Valores a imprimir, na ordem (regra C1 da especificação). */
  argumentos: Expressao[];
  loc: SourceLocation;
}

/**
 * Agrupamento de comandos entre chaves: `{ comando* }`.
 *
 * Um bloco é um comando por si só (pode aparecer solto no programa) e,
 * principalmente, é o corpo de `se`/`senao` e dos laços. Semanticamente,
 * cada bloco abre um escopo novo na tabela de símbolos.
 */
export interface Bloco {
  kind: "Bloco";
  /** Comandos dentro das chaves, na ordem em que aparecem. */
  corpo: Comando[];
  /** Posição da chave de abertura `{`. */
  loc: SourceLocation;
}

/**
 * Estrutura condicional: `se (condicao) entao (senao senao)?`
 *
 * As chaves são obrigatórias nas duas ramificações (decisão da spec),
 * portanto `entao`/`senao` são sempre `Bloco`, nunca um comando solto.
 */
export interface Se {
  kind: "Se";
  /** Expressão que precisa ser `bool` para o ramo `entao` executar. */
  condicao: Expressao;
  /** Bloco executado quando a condição é verdadeira. */
  entao: Bloco;
  /** Bloco do `senao`, ou `null` quando não há `senao`. */
  senao: Bloco | null;
  /** Posição da palavra-chave `se`. */
  loc: SourceLocation;
}

/**
 * Laço condicional: `enquanto (condicao) corpo`
 *
 * A condição é reavaliada a cada volta; enquanto for verdadeira, o
 * corpo (sempre um `Bloco`) executa de novo.
 */
export interface Enquanto {
  kind: "Enquanto";
  /** Expressão que precisa ser `bool` para o corpo executar. */
  condicao: Expressao;
  /** Bloco repetido a cada volta. */
  corpo: Bloco;
  /** Posição da palavra-chave `enquanto`. */
  loc: SourceLocation;
}

/**
 * Laço contado: `para (inicializacao; condicao; passo) corpo`
 *
 * Reutiliza nós existentes em vez de inventar sintaxe nova:
 * `inicializacao` é uma `Declaracao` (que declara a variável do laço)
 * ou uma `Atribuicao` (que usa uma variável já declarada fora), e o
 * `passo` é uma `Atribuicao`. Declarada no cabeçalho, a variável vale
 * no laço inteiro e em nenhum lugar fora dele (regra da spec §6.3).
 */
export interface Para {
  kind: "Para";
  /** Primeiro comando do cabeçalho: declara ou atribui a variável de controle. */
  inicializacao: Declaracao | Atribuicao;
  /** Expressão que precisa ser `bool` para outra volta acontecer. */
  condicao: Expressao;
  /** Atribuição executada ao fim de cada volta (ex.: `i = i + 1`). */
  passo: Atribuicao | AtribuicaoIndice;
  /** Bloco repetido a cada volta. */
  corpo: Bloco;
  /** Posição da palavra-chave `para`. */
  loc: SourceLocation;
}

/** Qualquer expressão que produz um valor (nesta etapa, sem índice de array). */
export type Expressao =
  | LiteralInteiro
  | LiteralFlutuante
  | LiteralTexto
  | LiteralBooleano
  | Identificador
  | Indice
  | Binario
  | Unario;

/** Literal inteiro (`42`); o sinal de menos é um nó Unario separado. */
export interface LiteralInteiro {
  kind: "LiteralInteiro";
  valor: number;
  loc: SourceLocation;
}

/** Literal de ponto flutuante (`1.75`). */
export interface LiteralFlutuante {
  kind: "LiteralFlutuante";
  valor: number;
  loc: SourceLocation;
}

/** Literal de texto (`"Ana"`); `valor` já vem com os escapes decodificados. */
export interface LiteralTexto {
  kind: "LiteralTexto";
  valor: string;
  loc: SourceLocation;
}

/** Literal booleano (`verdadeiro` → true, `falso` → false). */
export interface LiteralBooleano {
  kind: "LiteralBooleano";
  valor: boolean;
  loc: SourceLocation;
}

/** Uso de uma variável pelo nome — ainda não diz se ela foi declarada. */
export interface Identificador {
  kind: "Identificador";
  nome: string;
  loc: SourceLocation;
}

/**
 * Acesso a um elemento de array: `nome[indice]`.
 *
 * É uma expressão (produz o valor do elemento) e também o alvo de
 * atribuição/leitura. Se `nome` é mesmo um array e se o índice é
 * `int` são regras da semântica; se o índice cabe no tamanho é
 * checado em execução pelo runtime.
 */
export interface Indice {
  kind: "Indice";
  /** Nome do array. */
  nome: string;
  /** Expressão que calcula a posição (precisa ser `int`). */
  indice: Expressao;
  /** Posição do nome do array. */
  loc: SourceLocation;
}

/**
 * Todos os operadores binários da linguagem, por grupo:
 * - aritméticos: `+ - * / %`
 * - relacionais: `== != < <= > >=`
 * - lógicos: `&& ||`
 * Quais combinações de tipos cada um aceita é regra da semântica.
 */
export type OperadorBinario =
  | "+"
  | "-"
  | "*"
  | "/"
  | "%"
  | "=="
  | "!="
  | "<"
  | "<="
  | ">"
  | ">="
  | "&&"
  | "||";

/** Expressão com operador entre dois operandos: `esquerda operador direita`. */
export interface Binario {
  kind: "Binario";
  operador: OperadorBinario;
  esquerda: Expressao;
  direita: Expressao;
  loc: SourceLocation;
}

/** Operadores unários: `-` (negação numérica) e `!` (negação lógica). */
export type OperadorUnario = "-" | "!";

/** Expressão com operador unário à esquerda do operando. */
export interface Unario {
  kind: "Unario";
  operador: OperadorUnario;
  operando: Expressao;
  loc: SourceLocation;
}
