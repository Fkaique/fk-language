import type {
  Atribuicao,
  AtribuicaoIndice,
  Binario,
  Bloco,
  Comando,
  Declaracao,
  DeclaracaoArray,
  Enquanto,
  Expressao,
  Indice,
  Leitura,
  Para,
  Programa,
  Se,
  TipoPrimitivo,
  Unario,
} from "../ast/nodes.js";
import type { SourceLocation } from "../errors.js";
import { SemanticError } from "../errors.js";
import { TabelaDeSimbolos } from "./tabela-de-simbolos.js";
import type {
  SimboloArray,
  SimboloVariavel,
} from "./tabela-de-simbolos.js";

/**
 * Análise semântica: confere SIGNIFICADO, não a forma.
 *
 * O parser já garantiu que o programa é gramaticalmente válido; aqui
 * verificamos o que a gramática não consegue expressar:
 * - todo nome usado foi declarado antes (e uma vez por escopo);
 * - os tipos combinam nas atribuições e nos operadores;
 * - `leia` não tem alvo `bool`.
 *
 * O ponto de entrada é `analisarSemantica`. Cada erro é um
 * `SemanticError` com a posição do nó culpado. A tabela começa só com
 * o escopo global: blocos e laços futuros entrarão/sairão de escopo aqui.
 *
 * Linguagem completa da v1 (Etapa 11): escalares, arrays,
 * aritmética/relacionais/lógicos, `se`, laços e escopos de bloco.
 */

/**
 * O que a análise semântica deixa registrado para a próxima fase.
 *
 * O codegen precisa de tipos em dois momentos em que reler a sintaxe
 * não basta: saber se uma divisão é `int/int` (trunca) ou `float`
 * (não trunca), e saber o tipo do alvo de cada `leia` para converter
 * a entrada. Em vez de o codegen recalcular — e arriscar divergir daqui —
 * guardamos os tipos já calculados, indexados pelo próprio nó (objeto)
 * da AST: `tiposExpressao` para cada expressão, `tiposLeitura` para
 * cada comando de leitura.
 */
export interface ResultadoSemantico {
  tiposExpressao: Map<Expressao, TipoPrimitivo>;
  tiposLeitura: Map<Leitura, TipoPrimitivo>;
}

/**
 * Ponto de entrada: verifica um programa inteiro, comando a comando,
 * em ordem. Ou o programa está semanticamente válido e você recebe o
 * `ResultadoSemantico`, ou a função lança `SemanticError` e nada deve
 * ser gerado a partir dele.
 */
export function analisarSemantica(programa: Programa): ResultadoSemantico {
  const tabela = new TabelaDeSimbolos();
  const resultado: ResultadoSemantico = {
    tiposExpressao: new Map(),
    tiposLeitura: new Map(),
  };
  for (const comando of programa.corpo) {
    verificarComando(tabela, comando, resultado);
  }
  return resultado;
}

/**
 * Garante que um valor pode ir para um destino declarado.
 *
 * Regra única de promoção implícita da FK Language: `int` cabe em `float`.
 * O inverso (truncar) e qualquer troca envolvendo `string`/`bool`
 * são proibidos — sem conversões surpresa.
 */
function verificarCompativel(
  destino: TipoPrimitivo,
  origem: TipoPrimitivo,
  loc: SourceLocation,
): void {
  const compativel =
    destino === origem || (destino === "float" && origem === "int");
  if (!compativel) {
    throw new SemanticError(
      `não é possível atribuir ${origem} a um destino ${destino}`,
      loc,
    );
  }
}

/** Verdadeiro para os dois tipos numéricos entre os quais `int` promove. */
function ehNumerico(tipo: TipoPrimitivo): tipo is "int" | "float" {
  return tipo === "int" || tipo === "float";
}

/**
 * Verificação de um comando. O `default` com `assertNever` é a rede de
 * segurança: quando um nó de comando novo entrar na AST, o TypeScript
 * passa a exigir um ramo aqui — impossível esquecer de verificar.
 */
function verificarComando(
  tabela: TabelaDeSimbolos,
  comando: Comando,
  resultado: ResultadoSemantico,
): void {
  switch (comando.kind) {
    case "Declaracao":
      verificarDeclaracao(tabela, comando, resultado);
      return;
    case "DeclaracaoArray":
      verificarDeclaracaoArray(tabela, comando);
      return;
    case "Atribuicao":
      verificarAtribuicao(tabela, comando, resultado);
      return;
    case "AtribuicaoIndice":
      verificarAtribuicaoIndice(tabela, comando, resultado);
      return;
    case "Leitura":
      verificarLeitura(tabela, comando, resultado);
      return;
    case "Escrita":
      // Escrever aceita qualquer tipo primitivo; o que importa é cada
      // argumento estar bem formado por dentro (nomes declarados etc.).
      for (const argumento of comando.argumentos) {
        tipoDeExpressao(tabela, argumento, resultado);
      }
      return;
    case "Bloco":
      verificarBloco(tabela, comando, resultado);
      return;
    case "Se":
      verificarSe(tabela, comando, resultado);
      return;
    case "Enquanto":
      verificarEnquanto(tabela, comando, resultado);
      return;
    case "Para":
      verificarPara(tabela, comando, resultado);
      return;
    default:
      return assertNever(comando);
  }
}

/**
 * Resolve um nome EXIGINDO variável escalar (usos de valor, alvo de
 * atribuição/leitura escalar). Usar um array aí é o erro clássico
 * `escreva(v)` em vez de `escreva(v[0])` — barra aqui, com a posição
 * do uso.
 */
function resolverVariavel(
  tabela: TabelaDeSimbolos,
  nome: string,
  loc: SourceLocation,
): SimboloVariavel {
  const simbolo = tabela.resolver(nome, loc);
  if (simbolo.categoria === "array") {
    throw new SemanticError(
      `'${nome}' é um array; use '${nome}[indice]' para acessar um elemento`,
      loc,
    );
  }
  return simbolo;
}

/** Resolve um nome EXIGINDO array (todo acesso com índice passa por aqui). */
function resolverArray(
  tabela: TabelaDeSimbolos,
  nome: string,
  loc: SourceLocation,
): SimboloArray {
  const simbolo = tabela.resolver(nome, loc);
  if (simbolo.categoria !== "array") {
    throw new SemanticError(`'${nome}' não é um array`, loc);
  }
  return simbolo;
}

/**
 * Confere um acesso `nome[indice]` e devolve o tipo do elemento:
 * o nome precisa ser array e o índice precisa ser `int` (nem um
 * `float` de valor inteiro passa — a regra é de tipo, não de valor).
 * O erro de tipo do índice aponta a própria expressão do índice.
 */
function verificarTipoDoIndice(
  tabela: TabelaDeSimbolos,
  alvo: Indice,
  resultado: ResultadoSemantico,
): TipoPrimitivo {
  const vetor = resolverArray(tabela, alvo.nome, alvo.loc);
  const tipoIndice = tipoDeExpressao(tabela, alvo.indice, resultado);
  if (tipoIndice !== "int") {
    throw new SemanticError(
      `índice de '${alvo.nome}' precisa ser int, mas é ${tipoIndice}`,
      alvo.indice.loc,
    );
  }
  return vetor.tipo;
}

/**
 * Declaração: confere o inicializador ANTES de declarar o nome —
 * por isso `int x = x;` é "não declarado" (salvo um `x` externo, que
 * nasceria sombreado). Depois, registra o nome na tabela, que é quem
 * lança o erro de redeclaração no mesmo escopo.
 */
function verificarDeclaracao(
  tabela: TabelaDeSimbolos,
  declaracao: Declaracao,
  resultado: ResultadoSemantico,
): void {
  if (declaracao.inicializador !== null) {
    const tipoInicializador = tipoDeExpressao(
      tabela,
      declaracao.inicializador,
      resultado,
    );
    verificarCompativel(declaracao.tipo, tipoInicializador, declaracao.loc);
  }
  tabela.declarar({
    categoria: "variavel",
    nome: declaracao.nome,
    tipo: declaracao.tipo,
    loc: declaracao.loc,
  });
}

/**
 * Declaração de array: o tamanho já veio como literal da gramática;
 * aqui cobramos só ele ser positivo (zero é o único inválido possível
 * sem sinal, mas a regra é escrita como a especificação manda).
 */
function verificarDeclaracaoArray(
  tabela: TabelaDeSimbolos,
  declaracao: DeclaracaoArray,
): void {
  if (declaracao.tamanho <= 0) {
    throw new SemanticError(
      `tamanho do array '${declaracao.nome}' precisa ser positivo, mas é ${declaracao.tamanho}`,
      declaracao.loc,
    );
  }
  tabela.declarar({
    categoria: "array",
    nome: declaracao.nome,
    tipo: declaracao.tipo,
    tamanho: declaracao.tamanho,
    loc: declaracao.loc,
  });
}

/**
 * Atribuição: o alvo precisa existir como variável escalar; o valor
 * precisa caber nele. (Atribuir a um array inteiro cai no erro de
 * "é um array" do `resolverVariavel`.)
 */
function verificarAtribuicao(
  tabela: TabelaDeSimbolos,
  atribuicao: Atribuicao,
  resultado: ResultadoSemantico,
): void {
  const destino = resolverVariavel(tabela, atribuicao.nome, atribuicao.loc);
  const tipoValor = tipoDeExpressao(tabela, atribuicao.valor, resultado);
  verificarCompativel(destino.tipo, tipoValor, atribuicao.loc);
}

/**
 * Atribuição a elemento: o alvo precisa ser array com índice `int`,
 * e o valor precisa caber no tipo do elemento (a mesma promoção
 * `int → float` dos escalares vale aqui).
 */
function verificarAtribuicaoIndice(
  tabela: TabelaDeSimbolos,
  atribuicao: AtribuicaoIndice,
  resultado: ResultadoSemantico,
): void {
  const tipoElemento = verificarTipoDoIndice(
    tabela,
    atribuicao.alvo,
    resultado,
  );
  const tipoValor = tipoDeExpressao(tabela, atribuicao.valor, resultado);
  verificarCompativel(tipoElemento, tipoValor, atribuicao.loc);
}

/**
 * Leitura: o alvo (variável ou elemento) precisa existir, ter o
 * formato certo para o acesso, e não pode ser `bool` (regra C4 vale
 * para elemento também). O tipo final é registrado para o codegen
 * emitir a conversão certa.
 */
function verificarLeitura(
  tabela: TabelaDeSimbolos,
  leitura: Leitura,
  resultado: ResultadoSemantico,
): void {
  const tipoAlvo =
    leitura.alvo.kind === "Identificador"
      ? resolverVariavel(tabela, leitura.alvo.nome, leitura.alvo.loc).tipo
      : verificarTipoDoIndice(tabela, leitura.alvo, resultado);
  if (tipoAlvo === "bool") {
    throw new SemanticError("`leia` não lê valores do tipo bool", leitura.loc);
  }
  resultado.tiposLeitura.set(leitura, tipoAlvo);
}

/**
 * Bloco: abre um escopo novo, verifica os comandos dentro dele e o
 * fecha ao sair — nomes declarados lá dentro não vazam para fora, e um
 * nome externo pode ser sombreado aqui. O `finally` fecha o escopo
 * mesmo quando um comando interno lança erro, mantendo a pilha sã.
 */
function verificarBloco(
  tabela: TabelaDeSimbolos,
  bloco: Bloco,
  resultado: ResultadoSemantico,
): void {
  tabela.entrarEscopo();
  try {
    for (const comando of bloco.corpo) {
      verificarComando(tabela, comando, resultado);
    }
  } finally {
    tabela.sairEscopo();
  }
}

/**
 * A condição de `se`, `enquanto` e `para` precisa ser `bool`.
 * A gramática aceita qualquer expressão, então a checagem mora aqui;
 * `contexto` é só para a mensagem dizer de qual construção se trata.
 */
function verificarCondicaoBooleana(
  tabela: TabelaDeSimbolos,
  condicao: Expressao,
  loc: SourceLocation,
  contexto: "se" | "enquanto" | "para",
  resultado: ResultadoSemantico,
): void {
  const tipo = tipoDeExpressao(tabela, condicao, resultado);
  if (tipo !== "bool") {
    throw new SemanticError(
      `condição do \`${contexto}\` precisa ser bool, mas é ${tipo}`,
      loc,
    );
  }
}

/**
 * Condicional: os dois ramos são verificados como blocos — cada um
 * com seu próprio escopo.
 */
function verificarSe(
  tabela: TabelaDeSimbolos,
  se: Se,
  resultado: ResultadoSemantico,
): void {
  verificarCondicaoBooleana(tabela, se.condicao, se.loc, "se", resultado);
  verificarComando(tabela, se.entao, resultado);
  if (se.senao !== null) {
    verificarComando(tabela, se.senao, resultado);
  }
}

/**
 * Laço condicional: condição `bool` reavaliada a cada volta, corpo
 * verificado como bloco (escopo próprio). Nada é declarado pelo
 * próprio `enquanto` — variáveis do corpo não vazam para fora dele.
 */
function verificarEnquanto(
  tabela: TabelaDeSimbolos,
  enquanto: Enquanto,
  resultado: ResultadoSemantico,
): void {
  verificarCondicaoBooleana(
    tabela,
    enquanto.condicao,
    enquanto.loc,
    "enquanto",
    resultado,
  );
  verificarComando(tabela, enquanto.corpo, resultado);
}

/**
 * Laço contado: o comando inteiro abre UM escopo. Dentro dele, a
 * inicialização acontece primeiro (declarando a variável de controle
 * se for uma `Declaracao`, ou usando a de fora se for `Atribuicao`),
 * depois condição, passo e corpo são verificados — todos enxergam a
 * variável do laço. Ao sair, o escopo fecha: variável declarada no
 * cabeçalho morre aqui; a externa sombreada por ela volta a valer.
 * O corpo é um `Bloco` e abre ainda outro escopo interno ao verificar.
 */
function verificarPara(
  tabela: TabelaDeSimbolos,
  para: Para,
  resultado: ResultadoSemantico,
): void {
  tabela.entrarEscopo();
  try {
    verificarComando(tabela, para.inicializacao, resultado);
    verificarCondicaoBooleana(
      tabela,
      para.condicao,
      para.loc,
      "para",
      resultado,
    );
    verificarComando(tabela, para.passo, resultado);
    verificarComando(tabela, para.corpo, resultado);
  } finally {
    tabela.sairEscopo();
  }
}

/**
 * Calcula o tipo de uma expressão, verificando-a no caminho, e REGISTRA
 * o resultado em `resultado.tiposExpressao` (é esse mapa que o codegen
 * consome depois). É recursiva: o tipo de um nó depende dos filhos.
 */
function tipoDeExpressao(
  tabela: TabelaDeSimbolos,
  expressao: Expressao,
  resultado: ResultadoSemantico,
): TipoPrimitivo {
  const tipo = calcularTipoDeExpressao(tabela, expressao, resultado);
  resultado.tiposExpressao.set(expressao, tipo);
  return tipo;
}

/** O cálculo em si, separado do registro acima para não registrar duas vezes. */
function calcularTipoDeExpressao(
  tabela: TabelaDeSimbolos,
  expressao: Expressao,
  resultado: ResultadoSemantico,
): TipoPrimitivo {
  switch (expressao.kind) {
    case "LiteralInteiro":
      return "int";
    case "LiteralFlutuante":
      return "float";
    case "LiteralTexto":
      return "string";
    case "LiteralBooleano":
      return "bool";
    case "Identificador":
      return resolverVariavel(tabela, expressao.nome, expressao.loc).tipo;
    case "Indice":
      return verificarTipoDoIndice(tabela, expressao, resultado);
    case "Binario":
      return tipoDeBinario(tabela, expressao, resultado);
    case "Unario":
      return tipoDeUnario(tabela, expressao, resultado);
    default:
      return assertNever(expressao);
  }
}

/**
 * Regras dos operadores binários, por grupo — todas devolvem `bool`
 * exceto a aritmética:
 * - lógicos `&&`/`||`: só `bool` com `bool`;
 * - igualdade `==`/`!=`: dois números (int/float misturados valem),
 *   ou dois valores do mesmo tipo (`string`/`string`, `bool`/`bool`);
 * - relacionais `<`/`<=`/`>`/`>=`: dois números, ou duas strings
 *   (ordem lexicográfica);
 * - `+` com duas strings concatena (resultado `string`);
 * - aritmética numérica: `float` se algum lado for `float`, senão
 *   `int` (a divisão inteira trunca — quem executa isso é o codegen);
 * - `%` só aceita `int` com `int`;
 * - todo o resto é erro, apontando o operador inteiro (`expressao.loc`).
 */
function tipoDeBinario(
  tabela: TabelaDeSimbolos,
  expressao: Binario,
  resultado: ResultadoSemantico,
): TipoPrimitivo {
  const esquerda = tipoDeExpressao(tabela, expressao.esquerda, resultado);
  const direita = tipoDeExpressao(tabela, expressao.direita, resultado);
  const operador = expressao.operador;
  const ambasNumericas = ehNumerico(esquerda) && ehNumerico(direita);

  if (operador === "&&" || operador === "||") {
    if (esquerda === "bool" && direita === "bool") {
      return "bool";
    }
  } else if (operador === "==" || operador === "!=") {
    if (ambasNumericas || esquerda === direita) {
      return "bool";
    }
  } else if (
    operador === "<" ||
    operador === "<=" ||
    operador === ">" ||
    operador === ">="
  ) {
    if (ambasNumericas || (esquerda === "string" && direita === "string")) {
      return "bool";
    }
  } else if (operador === "+" && esquerda === "string" && direita === "string") {
    return "string";
  } else if (operador === "%") {
    if (esquerda === "int" && direita === "int") {
      return "int";
    }
  } else if (ambasNumericas) {
    return esquerda === "float" || direita === "float" ? "float" : "int";
  }

  throw new SemanticError(
    `operador '${operador}' não aceita ${esquerda} e ${direita}`,
    expressao.loc,
  );
}

/**
 * Unários: `-` só nega números (preserva o tipo) e `!` só nega
 * `bool` (devolve `bool`). Os dois operadores têm domínios disjuntos,
 * então trocar um pelo outro é sempre erro de tipo.
 */
function tipoDeUnario(
  tabela: TabelaDeSimbolos,
  expressao: Unario,
  resultado: ResultadoSemantico,
): TipoPrimitivo {
  const operando = tipoDeExpressao(tabela, expressao.operando, resultado);
  if (expressao.operador === "!") {
    if (operando !== "bool") {
      throw new SemanticError(
        `operador '!' não aceita ${operando}`,
        expressao.loc,
      );
    }
    return "bool";
  }
  if (!ehNumerico(operando)) {
    throw new SemanticError(
      `operador '-' não aceita ${operando}`,
      expressao.loc,
    );
  }
  return operando;
}

/**
 * Rede de exaustividade: só é chamada com `never` (o tipo de "impossível")
 * quando todos os ramos do `switch` estão cobertos. Se um nó novo entrar
 * na união e ninguém tratá-lo, isto deixa de compilar.
 */
function assertNever(valor: never): never {
  throw new SemanticError(
    `nó não suportado pelo verificador: ${JSON.stringify(valor)}`,
  );
}
