# Gramática da FK Language — linguagem completa da v1 (Etapa 11).
# Reconhece: declarações escalares e de arrays, atribuições,
# leia, escreva, expressões aritméticas/relacionais/lógicas,
# se/senao, enquanto, para e acessos por índice.
#
# Termos desta notação:
# - "@preprocessor esmodule": o nearleyc gera um módulo ES (export
#   default) em vez do formato antigo em IIFE/CommonJS.
# - "@lexer fkLexer": declara qual variável é o lexer. É isso que faz
#   cada %tipo virar um símbolo { type: "tipo" } no arquivo gerado.
# - "@{% ... %}": bloco de código copiado verbatim para o arquivo
#   gerado, antes das regras — aqui, o import do nosso adaptador e a
#   função auxiliar de localização.
# - "%int": terminal esperado — casa um token cujo type é "int".
# - ":*", ":+": pertencem à notação de repetição (zero-ou-mais /
#   uma-ou-mais); o pós-processador recebe um array de resultados.
# - "{% ... %}": pós-processador da regra; recebe `d`, o array de
#   resultados de cada símbolo da regra, e devolve o valor do nó.
#   ATENÇÃO: este código é JavaScript comum copiado para o arquivo
#   gerado — o TypeScript não confere estes objetos contra
#   src/ast/nodes.ts; quem confere são os testes de parser.

@preprocessor esmodule
@lexer fkLexer
@{%
import { fkLexer } from "./parser-lexer.js";

// Posição-padrão para trechos sem token algum (programa vazio).
const LOC_PADRAO = { line: 1, column: 1, offset: 0 };

// Primeiro SourceLocation dentro de um resultado parcial `d`:
// desce em arrays e procura, em ordem, `location` (token do lexer)
// ou `loc` (nó da AST já montado). É daqui que sai a regra "loc do nó
// = posição do seu primeiro token".
function locPrimeiro(d) {
  for (const item of d) {
    if (Array.isArray(item)) {
      const loc = locPrimeiro(item);
      if (loc) return loc;
    } else if (item !== null && typeof item === "object") {
      if (item.location) return item.location;
      if (item.loc) return item.loc;
    }
  }
  return null;
}
%}

# Um programa é uma sequência de comandos (possivelmente vazia).
programa
    -> comando:* {% (d) => ({
        kind: "Programa",
        corpo: d[0],
        loc: d[0][0] ? d[0][0].loc : LOC_PADRAO
    }) %}

comando
    -> declaracao {% id %}
    | declaracao_array {% id %}
    | atribuicao {% id %}
    | atribuicao_indice {% id %}
    | leitura {% id %}
    | escrita {% id %}
    | se {% id %}
    | enquanto {% id %}
    | para {% id %}
    | bloco {% id %}

# tipo devolve nome E posição da palavra-chave: é dela o `loc` da
# declaração (o pós-processador de `tipo` guarda o token inteiro aqui).
tipo
    -> %int {% (d) => ({ nome: d[0].value, loc: d[0].location }) %}
    | %float {% (d) => ({ nome: d[0].value, loc: d[0].location }) %}
    | %string {% (d) => ({ nome: d[0].value, loc: d[0].location }) %}
    | %bool {% (d) => ({ nome: d[0].value, loc: d[0].location }) %}

declaracao
    -> tipo %identificador %ponto_virgula
       {% (d) => ({ kind: "Declaracao", tipo: d[0].nome, nome: d[1].value, inicializador: null, loc: d[0].loc }) %}
    | tipo %identificador %atribuir expressao %ponto_virgula
       {% (d) => ({ kind: "Declaracao", tipo: d[0].nome, nome: d[1].value, inicializador: d[3], loc: d[0].loc }) %}

# Array: tamanho é só o literal inteiro entre colchetes — expressão
# aqui é erro sintático, não semântico (a gramática não aceita outra
# coisa). Ser positivo é checado depois, na semântica.
declaracao_array
    -> tipo %identificador %abre_colchete %inteiro %fecha_colchete %ponto_virgula
       {% (d) => ({ kind: "DeclaracaoArray", tipo: d[0].nome, nome: d[1].value, tamanho: Number(d[3].value), loc: d[0].loc }) %}

atribuicao
    -> %identificador %atribuir expressao %ponto_virgula
       {% (d) => ({ kind: "Atribuicao", nome: d[0].value, valor: d[2], loc: d[0].location }) %}

# O alvo é um nó Indice completo, o mesmo que a expressão de acesso
# montaria — atribuição e leitura reaproveitam essa forma.
atribuicao_indice
    -> %identificador %abre_colchete expressao %fecha_colchete %atribuir expressao %ponto_virgula
       {% (d) => ({ kind: "AtribuicaoIndice", alvo: { kind: "Indice", nome: d[0].value, indice: d[2], loc: d[0].location }, valor: d[5], loc: d[0].location }) %}

leitura
    -> %leia %abre_parentese %identificador %fecha_parentese %ponto_virgula
       {% (d) => ({ kind: "Leitura", alvo: { kind: "Identificador", nome: d[2].value, loc: d[2].location }, loc: d[0].location }) %}
    | %leia %abre_parentese %identificador %abre_colchete expressao %fecha_colchete %fecha_parentese %ponto_virgula
       {% (d) => ({ kind: "Leitura", alvo: { kind: "Indice", nome: d[2].value, indice: d[4], loc: d[2].location }, loc: d[0].location }) %}

escrita
    -> %escreva %abre_parentese lista_argumentos %fecha_parentese %ponto_virgula
       {% (d) => ({ kind: "Escrita", argumentos: d[2], loc: d[0].location }) %}

# Bloco: chaves são obrigatórias nos corpos de se/laços, então o corpo
# é sempre este nó — nunca um comando solto. É também um comando solto
# válido no programa (abre escopo, mas não faz nada por si só).
bloco
    -> %abre_chave comando:* %fecha_chave
       {% (d) => ({ kind: "Bloco", corpo: d[1], loc: d[0].location }) %}

# Condicional: com e sem senao são duas alternativas da mesma regra.
# "senao se ..." não é açúcar: escreve-se um Se completo dentro do
# bloco do senao, se quiser encadear condições.
se
    -> %se %abre_parentese expressao %fecha_parentese bloco
       {% (d) => ({ kind: "Se", condicao: d[2], entao: d[4], senao: null, loc: d[0].location }) %}
    | %se %abre_parentese expressao %fecha_parentese bloco %senao bloco
       {% (d) => ({ kind: "Se", condicao: d[2], entao: d[4], senao: d[6], loc: d[0].location }) %}

# Laço condicional: a condição é qualquer expressão aqui; exigir
# `bool` é trabalho da semântica, como no `se`.
enquanto
    -> %enquanto %abre_parentese expressao %fecha_parentese bloco
       {% (d) => ({ kind: "Enquanto", condicao: d[2], corpo: d[4], loc: d[0].location }) %}

# Laço contado, em três partes separadas por `;` dentro dos parênteses.
# Sem `;` depois do passo: quem fecha o cabeçalho é o fecha_parentese.
para
    -> %para %abre_parentese para_inicializacao %ponto_virgula expressao %ponto_virgula para_passo %fecha_parentese bloco
       {% (d) => ({ kind: "Para", inicializacao: d[2], condicao: d[4], passo: d[6], corpo: d[8], loc: d[0].location }) %}

# Inicialização do `para`: declaração com valor (tipo nome = expr) ou
# atribuição a variável existente (nome = expr). Os nós montados são
# os mesmos Declaracao/Atribuicao de comando — sem `;` no fim aqui,
# pois o `;` é o separador do cabeçalho, não fim de comando.
para_inicializacao
    -> tipo %identificador %atribuir expressao
       {% (d) => ({ kind: "Declaracao", tipo: d[0].nome, nome: d[1].value, inicializador: d[3], loc: d[0].loc }) %}
    | %identificador %atribuir expressao
       {% (d) => ({ kind: "Atribuicao", nome: d[0].value, valor: d[2], loc: d[0].location }) %}

# Passo do `para`: atribuição escalar ou a elemento de array —
# os mesmos nós dos comandos comuns, só sem o `;` final.
para_passo
    -> %identificador %atribuir expressao
       {% (d) => ({ kind: "Atribuicao", nome: d[0].value, valor: d[2], loc: d[0].location }) %}
    | %identificador %abre_colchete expressao %fecha_colchete %atribuir expressao
       {% (d) => ({ kind: "AtribuicaoIndice", alvo: { kind: "Indice", nome: d[0].value, indice: d[2], loc: d[0].location }, valor: d[5], loc: d[0].location }) %}

# Lista separada por vírgulas, montada recursivamente: a cauda vira
# array novo com o item anexado ao final (sem mutar o array anterior).
lista_argumentos
    -> expressao {% (d) => [d[0]] %}
    | lista_argumentos %virgula expressao {% (d) => [...d[0], d[2]] %}

# Expressões: uma regra por nível de precedência, da mais fraca para a
# mais forte. Cada nível só chama o seguinte; por isso `*` "gruda" antes
# do `+` sem nenhuma tabela de precedência — a forma da gramática é a
# precedência. A recursão à esquerda dá associatividade à esquerda:
# `10 - 3 - 2` agrupa como `(10 - 3) - 2`.
expressao
    -> ou_logico {% id %}

# || é o nível mais fraco: `a || b && c` agrupa como `a || (b && c)`.
ou_logico
    -> ou_logico %ou_logico e_logico
       {% (d) => ({ kind: "Binario", operador: "||", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | e_logico {% id %}

e_logico
    -> e_logico %e_logico relacional
       {% (d) => ({ kind: "Binario", operador: "&&", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | relacional {% id %}

# Um nível só para os seis relacionais, entre o `&&` e a adição:
# `1 + 2 == 3` compara depois de somar. São seis alternativas porque
# cada operador tem um token (e um texto de operador) próprios.
relacional
    -> relacional %igual adicao
       {% (d) => ({ kind: "Binario", operador: "==", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | relacional %diferente adicao
       {% (d) => ({ kind: "Binario", operador: "!=", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | relacional %menor adicao
       {% (d) => ({ kind: "Binario", operador: "<", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | relacional %menor_igual adicao
       {% (d) => ({ kind: "Binario", operador: "<=", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | relacional %maior adicao
       {% (d) => ({ kind: "Binario", operador: ">", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | relacional %maior_igual adicao
       {% (d) => ({ kind: "Binario", operador: ">=", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | adicao {% id %}

adicao
    -> adicao %mais multiplicacao
       {% (d) => ({ kind: "Binario", operador: "+", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | adicao %menos multiplicacao
       {% (d) => ({ kind: "Binario", operador: "-", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | multiplicacao {% id %}

multiplicacao
    -> multiplicacao %vezes unario
       {% (d) => ({ kind: "Binario", operador: "*", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | multiplicacao %dividir unario
       {% (d) => ({ kind: "Binario", operador: "/", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | multiplicacao %resto unario
       {% (d) => ({ kind: "Binario", operador: "%", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) }) %}
    | unario {% id %}

unario
    -> %menos unario
       {% (d) => ({ kind: "Unario", operador: "-", operando: d[1], loc: d[0].location }) %}
    | %nao unario
       {% (d) => ({ kind: "Unario", operador: "!", operando: d[1], loc: d[0].location }) %}
    | primario {% id %}

primario
    -> %inteiro {% (d) => ({ kind: "LiteralInteiro", valor: Number(d[0].value), loc: d[0].location }) %}
    | %flutuante {% (d) => ({ kind: "LiteralFlutuante", valor: Number(d[0].value), loc: d[0].location }) %}
    | %texto {% (d) => ({ kind: "LiteralTexto", valor: d[0].value, loc: d[0].location }) %}
    | %verdadeiro {% (d) => ({ kind: "LiteralBooleano", valor: true, loc: d[0].location }) %}
    | %falso {% (d) => ({ kind: "LiteralBooleano", valor: false, loc: d[0].location }) %}
    | %identificador %abre_colchete expressao %fecha_colchete
       {% (d) => ({ kind: "Indice", nome: d[0].value, indice: d[2], loc: d[0].location }) %}
    | %identificador {% (d) => ({ kind: "Identificador", nome: d[0].value, loc: d[0].location }) %}
    | %abre_parentese expressao %fecha_parentese {% (d) => d[1] %}
