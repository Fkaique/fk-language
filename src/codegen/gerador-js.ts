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
import { CodegenError } from "../errors.js";
import type { ResultadoSemantico } from "../semantics/verificador.js";

/**
 * Geração de código: AST validada → texto JavaScript.
 *
 * Contrato do JavaScript gerado (fragmento de comandos, sem módulo nem
 * preâmbulo): ele chama funções do ambiente hospedeiro (`src/runtime.ts`) —
 * - `escreva(...valores)`: imprime os valores, com `bool` formatado em
 *   português (`verdadeiro`/`falso`), sem separador, e quebra de linha;
 * - `leia(tipo)`: lê uma entrada, converte e valida conforme o tipo
 *   (`"int"`, `"float"` ou `"string"`) e devolve o valor já convertido;
 * - `__dividirInteira(a, b)` / `__dividirReal(a, b)` / `__resto(a, b)`:
 *   divisão e resto COM checagem de zero (o `/` e o `%` crus do JS
 *   devolveriam `Infinity`/`NaN` em vez do erro de runtime da spec);
 * - `__lerIndice(v, i)` / `__escreverIndice(v, i, valor)` /
 *   `__leiaIndice(v, i, tipo, leia)`: acesso a elementos COM checagem
 *   de limites (o acesso cru do JS devolveria `undefined`).
 * Quem fornece essas funções é o executor (testes, runner em Node);
 * o núcleo do compilador não mistura ambiente com geração.
 *
 * Pré-condição: o programa passou por `analisarSemantica` e o
 * `ResultadoSemantico` recebido é o da MESMA árvore (os mapas são
 * indexados pelos objetos dos nós). Sem isso, faltam tipos e lançamos
 * `CodegenError` em vez de gerar código com significado errado.
 */

/**
 * Ponto de entrada: gera a sequência de comandos JS, um por linha.
 * Programa vazio gera texto vazio.
 */
export function gerarJavaScript(
  programa: Programa,
  semantica: ResultadoSemantico,
): string {
  return programa.corpo
    .map((comando) => gerarComando(comando, semantica))
    .join("\n");
}

/** Valor inicial em JS para uma declaração sem inicializador (regra C3). */
function valorPadrao(tipo: TipoPrimitivo): string {
  switch (tipo) {
    case "string":
      return JSON.stringify("");
    case "bool":
      return "false";
    case "int":
    case "float":
      return "0";
  }
}

/**
 * Um comando da AST vira uma linha de JavaScript.
 * O `default` com `assertNever` força ramo novo para cada comando que
 * entrar na AST — igual ao verificador, impossível gerar pela metade.
 */
function gerarComando(
  comando: Comando,
  semantica: ResultadoSemantico,
): string {
  switch (comando.kind) {
    case "Declaracao":
      return `${gerarDeclaracao(comando, semantica)};`;
    case "DeclaracaoArray":
      return `${gerarDeclaracaoArray(comando)};`;
    case "Atribuicao":
      return `${gerarAtribuicao(comando, semantica)};`;
    case "AtribuicaoIndice":
      return `${gerarAtribuicaoIndice(comando, semantica)};`;
    case "Leitura":
      return gerarLeitura(comando, semantica);
    case "Escrita": {
      const argumentos = comando.argumentos
        .map((argumento) => gerarExpressao(argumento, semantica))
        .join(", ");
      return `escreva(${argumentos});`;
    }
    case "Bloco":
      return gerarBloco(comando, semantica);
    case "Se":
      return gerarSe(comando, semantica);
    case "Enquanto":
      return gerarEnquanto(comando, semantica);
    case "Para":
      return gerarPara(comando, semantica);
    default:
      return assertNever(comando);
  }
}

/**
 * Declaração vira `let` em JS: o `let` restringe a variável ao bloco,
 * como os escopos da FK Language. Sem inicializador, entra o valor-padrão
 * do tipo (nunca `undefined` vazando para o programa).
 * NÃO emite o `;` final: quem chama decide pelo separador — é o que
 * permite reaproveitar esta função no cabeçalho do `for`.
 */
function gerarDeclaracao(
  declaracao: Declaracao,
  semantica: ResultadoSemantico,
): string {
  const inicial =
    declaracao.inicializador !== null
      ? gerarExpressao(declaracao.inicializador, semantica)
      : valorPadrao(declaracao.tipo);
  return `let ${declaracao.nome} = ${inicial}`;
}

/**
 * Declaração de array vira um `let` com array do tamanho certo já
 * preenchido com o valor-padrão do tipo de elemento:
 * `int v[3];` → `let v = new Array(3).fill(0);`
 * (também sem `;`, pelo mesmo motivo da declaração escalar).
 */
function gerarDeclaracaoArray(declaracao: DeclaracaoArray): string {
  return (
    `let ${declaracao.nome} = ` +
    `new Array(${declaracao.tamanho}).fill(${valorPadrao(declaracao.tipo)})`
  );
}

/**
 * Atribuição vira a atribuição comum do JavaScript, também sem o `;`
 * final, pelo mesmo motivo da declaração (cabeçalho do `for`).
 */
function gerarAtribuicao(
  atribuicao: Atribuicao,
  semantica: ResultadoSemantico,
): string {
  return `${atribuicao.nome} = ${gerarExpressao(atribuicao.valor, semantica)}`;
}

/**
 * Atribuição a elemento vira chamada ao hospedeiro, que confere os
 * limites antes de escrever (sem `;`, como as demais pro cabeçalho).
 */
function gerarAtribuicaoIndice(
  atribuicao: AtribuicaoIndice,
  semantica: ResultadoSemantico,
): string {
  return (
    `__escreverIndice(${atribuicao.alvo.nome}, ` +
    `${gerarExpressao(atribuicao.alvo.indice, semantica)}, ` +
    `${gerarExpressao(atribuicao.valor, semantica)})`
  );
}

/**
 * Leitura vira `alvo = leia("tipo")` (escalar) ou
 * `__leiaIndice(v, i, "tipo", leia)` (elemento): quem converte e
 * valida a entrada é a função hospedeira, que recebe o tipo
 * registrado pela semântica — e, no elemento, confere os limites
 * ANTES de consumir a entrada.
 */
function gerarLeitura(leitura: Leitura, semantica: ResultadoSemantico): string {
  const tipo = semantica.tiposLeitura.get(leitura);
  if (tipo === undefined) {
    throw new CodegenError(
      "leitura sem tipo registrado; execute a análise semântica antes",
      leitura.loc,
    );
  }
  if (tipo === "bool") {
    // A semântica já proíbe isto; se chegar aqui, a pré-condição falhou.
    throw new CodegenError("leitura de bool não é suportada", leitura.loc);
  }
  if (leitura.alvo.kind === "Identificador") {
    return `${leitura.alvo.nome} = leia(${JSON.stringify(tipo)});`;
  }
  return (
    `__leiaIndice(${leitura.alvo.nome}, ` +
    `${gerarExpressao(leitura.alvo.indice, semantica)}, ` +
    `${JSON.stringify(tipo)}, leia);`
  );
}

/**
 * Bloco: chaves em JS, com cada comando indentado. O `let` das
 * declarações internas já nasce confinado às chaves no JS, casando
 * com o escopo da FK Language sem trabalho extra.
 */
function gerarBloco(bloco: Bloco, semantica: ResultadoSemantico): string {
  if (bloco.corpo.length === 0) {
    return "{}";
  }
  const linhas = bloco.corpo
    .map((comando) => indentar(gerarComando(comando, semantica)))
    .join("\n");
  return `{\n${linhas}\n}`;
}

/** Prefixa cada linha de um trecho com dois espaços (aninhamento visual). */
function indentar(texto: string): string {
  return texto
    .split("\n")
    .map((linha) => `  ${linha}`)
    .join("\n");
}

/**
 * Condicional: `if (condicao) blocoEntão` e, havendo `senao`,
 * `else blocoSenão` — sempre com chaves, como na linguagem-fonte.
 */
function gerarSe(se: Se, semantica: ResultadoSemantico): string {
  let codigo =
    `if (${gerarExpressao(se.condicao, semantica)}) ` +
    gerarBloco(se.entao, semantica);
  if (se.senao !== null) {
    codigo += ` else ${gerarBloco(se.senao, semantica)}`;
  }
  return codigo;
}

/**
 * Laço condicional: `while (condicao) bloco`. A condição é reavaliada
 * pelo JavaScript a cada volta, exatamente como na spec.
 */
function gerarEnquanto(
  enquanto: Enquanto,
  semantica: ResultadoSemantico,
): string {
  return (
    `while (${gerarExpressao(enquanto.condicao, semantica)}) ` +
    gerarBloco(enquanto.corpo, semantica)
  );
}

/**
 * Laço contado: `for (inicializacao; condicao; passo) bloco`.
 * Inicialização e passo saem SEM `;` (é esta função quem põe os
 * separadores do cabeçalho). Se a inicialização declara a variável,
 * o `let` do JS a confina ao `for` — o mesmo escopo da FK Language.
 */
function gerarPara(para: Para, semantica: ResultadoSemantico): string {
  const inicializacao =
    para.inicializacao.kind === "Declaracao"
      ? gerarDeclaracao(para.inicializacao, semantica)
      : gerarAtribuicao(para.inicializacao, semantica);
  const condicao = gerarExpressao(para.condicao, semantica);
  const passo =
    para.passo.kind === "Atribuicao"
      ? gerarAtribuicao(para.passo, semantica)
      : gerarAtribuicaoIndice(para.passo, semantica);
  return `for (${inicializacao}; ${condicao}; ${passo}) ${gerarBloco(para.corpo, semantica)}`;
}

/**
 * Expressão vira texto JS. Toda expressão composta sai parenthesizada:
 * a precedência já está resolvida na forma da AST, e os parênteses
 * tornam a saída independente da precedência do JavaScript.
 */
function gerarExpressao(
  expressao: Expressao,
  semantica: ResultadoSemantico,
): string {
  switch (expressao.kind) {
    case "LiteralInteiro":
      return String(expressao.valor);
    case "LiteralFlutuante":
      return literalFlutuante(expressao.valor);
    case "LiteralTexto":
      // JSON.stringify produz um literal JS válido para qualquer texto,
      // escapando aspas, barras e caracteres de controle.
      return JSON.stringify(expressao.valor);
    case "LiteralBooleano":
      return expressao.valor ? "true" : "false";
    case "Identificador":
      return expressao.nome;
    case "Indice":
      return gerarIndice(expressao, semantica);
    case "Binario":
      return gerarBinario(expressao, semantica);
    case "Unario":
      return gerarUnario(expressao, semantica);
    default:
      return assertNever(expressao);
  }
}

/**
 * Formata um float como literal JS. O tipo `float` da FK Language já foi
 * resolvido pela semântica; manter o `.0` é só legibilidade do gerado
 * (em JS, `2` e `2.0` são o mesmo `number`).
 */
function literalFlutuante(valor: number): string {
  const texto = String(valor);
  return /^-?\d+$/.test(texto) ? `${texto}.0` : texto;
}

/**
 * Acesso a elemento vira chamada ao hospedeiro, que confere os
 * limites: `v[i]` → `__lerIndice(v, i)`.
 */
function gerarIndice(indice: Indice, semantica: ResultadoSemantico): string {
  return `__lerIndice(${indice.nome}, ${gerarExpressao(indice.indice, semantica)})`;
}

/**
 * Binário. Casos especiais sobre o operador JS de mesmo símbolo:
 * - divisão vai para helpers do hospedeiro, escolhidos pelo tipo que
 *   a semântica registrou: `__dividirInteira` (trunca, regra D6) ou
 *   `__dividirReal`; os dois checam divisão por zero;
 * - `%` vai para `__resto`, que também checa o divisor;
 * - igualdade vira estrita (`===`/`!==`): a semântica já garantiu que
 *   os operandos são comparáveis, então não precisamos da coerção do
 *   `==` do JavaScript — e ela só atrapalharia.
 * O resto é direto: o `+` de strings já concatena em JS, e `&&`/`||`
 * já têm curto-circuito nas duas linguagens.
 */
function gerarBinario(expressao: Binario, semantica: ResultadoSemantico): string {
  const esquerda = gerarExpressao(expressao.esquerda, semantica);
  const direita = gerarExpressao(expressao.direita, semantica);

  if (expressao.operador === "/") {
    const tipo = semantica.tiposExpressao.get(expressao);
    if (tipo === undefined) {
      throw new CodegenError(
        "divisão sem tipo registrado; execute a análise semântica antes",
        expressao.loc,
      );
    }
    const helper = tipo === "int" ? "__dividirInteira" : "__dividirReal";
    return `${helper}(${esquerda}, ${direita})`;
  }

  if (expressao.operador === "%") {
    return `__resto(${esquerda}, ${direita})`;
  }

  const operadorJs =
    expressao.operador === "=="
      ? "==="
      : expressao.operador === "!="
        ? "!=="
        : expressao.operador;
  return `(${esquerda} ${operadorJs} ${direita})`;
}

/** Unário vira o mesmo símbolo parenthesizado: `(-x)` ou `(!x)`. */
function gerarUnario(expressao: Unario, semantica: ResultadoSemantico): string {
  return `(${expressao.operador}${gerarExpressao(expressao.operando, semantica)})`;
}

/**
 * Rede de exaustividade do codegen: só recebe `never` quando o switch
 * está completo. Nó novo sem ramo aqui deixa de compilar.
 */
function assertNever(valor: never): never {
  throw new CodegenError(
    `nó não suportado pelo gerador de código: ${JSON.stringify(valor)}`,
  );
}
