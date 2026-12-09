// Generated automatically by nearley, version 2.20.1
// http://github.com/Hardmath123/nearley
function id(x) { return x[0]; }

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
let Lexer = fkLexer;
let ParserRules = [
    {"name": "programa$ebnf$1", "symbols": []},
    {"name": "programa$ebnf$1", "symbols": ["programa$ebnf$1", "comando"], "postprocess": function arrpush(d) {return d[0].concat([d[1]]);}},
    {"name": "programa", "symbols": ["programa$ebnf$1"], "postprocess":  (d) => ({
            kind: "Programa",
            corpo: d[0],
            loc: d[0][0] ? d[0][0].loc : LOC_PADRAO
        }) },
    {"name": "comando", "symbols": ["declaracao"], "postprocess": id},
    {"name": "comando", "symbols": ["declaracao_array"], "postprocess": id},
    {"name": "comando", "symbols": ["atribuicao"], "postprocess": id},
    {"name": "comando", "symbols": ["atribuicao_indice"], "postprocess": id},
    {"name": "comando", "symbols": ["leitura"], "postprocess": id},
    {"name": "comando", "symbols": ["escrita"], "postprocess": id},
    {"name": "comando", "symbols": ["se"], "postprocess": id},
    {"name": "comando", "symbols": ["enquanto"], "postprocess": id},
    {"name": "comando", "symbols": ["para"], "postprocess": id},
    {"name": "comando", "symbols": ["bloco"], "postprocess": id},
    {"name": "tipo", "symbols": [(fkLexer.has("int") ? {type: "int"} : int)], "postprocess": (d) => ({ nome: d[0].value, loc: d[0].location })},
    {"name": "tipo", "symbols": [(fkLexer.has("float") ? {type: "float"} : float)], "postprocess": (d) => ({ nome: d[0].value, loc: d[0].location })},
    {"name": "tipo", "symbols": [(fkLexer.has("string") ? {type: "string"} : string)], "postprocess": (d) => ({ nome: d[0].value, loc: d[0].location })},
    {"name": "tipo", "symbols": [(fkLexer.has("bool") ? {type: "bool"} : bool)], "postprocess": (d) => ({ nome: d[0].value, loc: d[0].location })},
    {"name": "declaracao", "symbols": ["tipo", (fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("ponto_virgula") ? {type: "ponto_virgula"} : ponto_virgula)], "postprocess": (d) => ({ kind: "Declaracao", tipo: d[0].nome, nome: d[1].value, inicializador: null, loc: d[0].loc })},
    {"name": "declaracao", "symbols": ["tipo", (fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("atribuir") ? {type: "atribuir"} : atribuir), "expressao", (fkLexer.has("ponto_virgula") ? {type: "ponto_virgula"} : ponto_virgula)], "postprocess": (d) => ({ kind: "Declaracao", tipo: d[0].nome, nome: d[1].value, inicializador: d[3], loc: d[0].loc })},
    {"name": "declaracao_array", "symbols": ["tipo", (fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("abre_colchete") ? {type: "abre_colchete"} : abre_colchete), (fkLexer.has("inteiro") ? {type: "inteiro"} : inteiro), (fkLexer.has("fecha_colchete") ? {type: "fecha_colchete"} : fecha_colchete), (fkLexer.has("ponto_virgula") ? {type: "ponto_virgula"} : ponto_virgula)], "postprocess": (d) => ({ kind: "DeclaracaoArray", tipo: d[0].nome, nome: d[1].value, tamanho: Number(d[3].value), loc: d[0].loc })},
    {"name": "atribuicao", "symbols": [(fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("atribuir") ? {type: "atribuir"} : atribuir), "expressao", (fkLexer.has("ponto_virgula") ? {type: "ponto_virgula"} : ponto_virgula)], "postprocess": (d) => ({ kind: "Atribuicao", nome: d[0].value, valor: d[2], loc: d[0].location })},
    {"name": "atribuicao_indice", "symbols": [(fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("abre_colchete") ? {type: "abre_colchete"} : abre_colchete), "expressao", (fkLexer.has("fecha_colchete") ? {type: "fecha_colchete"} : fecha_colchete), (fkLexer.has("atribuir") ? {type: "atribuir"} : atribuir), "expressao", (fkLexer.has("ponto_virgula") ? {type: "ponto_virgula"} : ponto_virgula)], "postprocess": (d) => ({ kind: "AtribuicaoIndice", alvo: { kind: "Indice", nome: d[0].value, indice: d[2], loc: d[0].location }, valor: d[5], loc: d[0].location })},
    {"name": "leitura", "symbols": [(fkLexer.has("leia") ? {type: "leia"} : leia), (fkLexer.has("abre_parentese") ? {type: "abre_parentese"} : abre_parentese), (fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("fecha_parentese") ? {type: "fecha_parentese"} : fecha_parentese), (fkLexer.has("ponto_virgula") ? {type: "ponto_virgula"} : ponto_virgula)], "postprocess": (d) => ({ kind: "Leitura", alvo: { kind: "Identificador", nome: d[2].value, loc: d[2].location }, loc: d[0].location })},
    {"name": "leitura", "symbols": [(fkLexer.has("leia") ? {type: "leia"} : leia), (fkLexer.has("abre_parentese") ? {type: "abre_parentese"} : abre_parentese), (fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("abre_colchete") ? {type: "abre_colchete"} : abre_colchete), "expressao", (fkLexer.has("fecha_colchete") ? {type: "fecha_colchete"} : fecha_colchete), (fkLexer.has("fecha_parentese") ? {type: "fecha_parentese"} : fecha_parentese), (fkLexer.has("ponto_virgula") ? {type: "ponto_virgula"} : ponto_virgula)], "postprocess": (d) => ({ kind: "Leitura", alvo: { kind: "Indice", nome: d[2].value, indice: d[4], loc: d[2].location }, loc: d[0].location })},
    {"name": "escrita", "symbols": [(fkLexer.has("escreva") ? {type: "escreva"} : escreva), (fkLexer.has("abre_parentese") ? {type: "abre_parentese"} : abre_parentese), "lista_argumentos", (fkLexer.has("fecha_parentese") ? {type: "fecha_parentese"} : fecha_parentese), (fkLexer.has("ponto_virgula") ? {type: "ponto_virgula"} : ponto_virgula)], "postprocess": (d) => ({ kind: "Escrita", argumentos: d[2], loc: d[0].location })},
    {"name": "bloco$ebnf$1", "symbols": []},
    {"name": "bloco$ebnf$1", "symbols": ["bloco$ebnf$1", "comando"], "postprocess": function arrpush(d) {return d[0].concat([d[1]]);}},
    {"name": "bloco", "symbols": [(fkLexer.has("abre_chave") ? {type: "abre_chave"} : abre_chave), "bloco$ebnf$1", (fkLexer.has("fecha_chave") ? {type: "fecha_chave"} : fecha_chave)], "postprocess": (d) => ({ kind: "Bloco", corpo: d[1], loc: d[0].location })},
    {"name": "se", "symbols": [(fkLexer.has("se") ? {type: "se"} : se), (fkLexer.has("abre_parentese") ? {type: "abre_parentese"} : abre_parentese), "expressao", (fkLexer.has("fecha_parentese") ? {type: "fecha_parentese"} : fecha_parentese), "bloco"], "postprocess": (d) => ({ kind: "Se", condicao: d[2], entao: d[4], senao: null, loc: d[0].location })},
    {"name": "se", "symbols": [(fkLexer.has("se") ? {type: "se"} : se), (fkLexer.has("abre_parentese") ? {type: "abre_parentese"} : abre_parentese), "expressao", (fkLexer.has("fecha_parentese") ? {type: "fecha_parentese"} : fecha_parentese), "bloco", (fkLexer.has("senao") ? {type: "senao"} : senao), "bloco"], "postprocess": (d) => ({ kind: "Se", condicao: d[2], entao: d[4], senao: d[6], loc: d[0].location })},
    {"name": "enquanto", "symbols": [(fkLexer.has("enquanto") ? {type: "enquanto"} : enquanto), (fkLexer.has("abre_parentese") ? {type: "abre_parentese"} : abre_parentese), "expressao", (fkLexer.has("fecha_parentese") ? {type: "fecha_parentese"} : fecha_parentese), "bloco"], "postprocess": (d) => ({ kind: "Enquanto", condicao: d[2], corpo: d[4], loc: d[0].location })},
    {"name": "para", "symbols": [(fkLexer.has("para") ? {type: "para"} : para), (fkLexer.has("abre_parentese") ? {type: "abre_parentese"} : abre_parentese), "para_inicializacao", (fkLexer.has("ponto_virgula") ? {type: "ponto_virgula"} : ponto_virgula), "expressao", (fkLexer.has("ponto_virgula") ? {type: "ponto_virgula"} : ponto_virgula), "para_passo", (fkLexer.has("fecha_parentese") ? {type: "fecha_parentese"} : fecha_parentese), "bloco"], "postprocess": (d) => ({ kind: "Para", inicializacao: d[2], condicao: d[4], passo: d[6], corpo: d[8], loc: d[0].location })},
    {"name": "para_inicializacao", "symbols": ["tipo", (fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("atribuir") ? {type: "atribuir"} : atribuir), "expressao"], "postprocess": (d) => ({ kind: "Declaracao", tipo: d[0].nome, nome: d[1].value, inicializador: d[3], loc: d[0].loc })},
    {"name": "para_inicializacao", "symbols": [(fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("atribuir") ? {type: "atribuir"} : atribuir), "expressao"], "postprocess": (d) => ({ kind: "Atribuicao", nome: d[0].value, valor: d[2], loc: d[0].location })},
    {"name": "para_passo", "symbols": [(fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("atribuir") ? {type: "atribuir"} : atribuir), "expressao"], "postprocess": (d) => ({ kind: "Atribuicao", nome: d[0].value, valor: d[2], loc: d[0].location })},
    {"name": "para_passo", "symbols": [(fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("abre_colchete") ? {type: "abre_colchete"} : abre_colchete), "expressao", (fkLexer.has("fecha_colchete") ? {type: "fecha_colchete"} : fecha_colchete), (fkLexer.has("atribuir") ? {type: "atribuir"} : atribuir), "expressao"], "postprocess": (d) => ({ kind: "AtribuicaoIndice", alvo: { kind: "Indice", nome: d[0].value, indice: d[2], loc: d[0].location }, valor: d[5], loc: d[0].location })},
    {"name": "lista_argumentos", "symbols": ["expressao"], "postprocess": (d) => [d[0]]},
    {"name": "lista_argumentos", "symbols": ["lista_argumentos", (fkLexer.has("virgula") ? {type: "virgula"} : virgula), "expressao"], "postprocess": (d) => [...d[0], d[2]]},
    {"name": "expressao", "symbols": ["ou_logico"], "postprocess": id},
    {"name": "ou_logico", "symbols": ["ou_logico", (fkLexer.has("ou_logico") ? {type: "ou_logico"} : ou_logico), "e_logico"], "postprocess": (d) => ({ kind: "Binario", operador: "||", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "ou_logico", "symbols": ["e_logico"], "postprocess": id},
    {"name": "e_logico", "symbols": ["e_logico", (fkLexer.has("e_logico") ? {type: "e_logico"} : e_logico), "relacional"], "postprocess": (d) => ({ kind: "Binario", operador: "&&", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "e_logico", "symbols": ["relacional"], "postprocess": id},
    {"name": "relacional", "symbols": ["relacional", (fkLexer.has("igual") ? {type: "igual"} : igual), "adicao"], "postprocess": (d) => ({ kind: "Binario", operador: "==", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "relacional", "symbols": ["relacional", (fkLexer.has("diferente") ? {type: "diferente"} : diferente), "adicao"], "postprocess": (d) => ({ kind: "Binario", operador: "!=", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "relacional", "symbols": ["relacional", (fkLexer.has("menor") ? {type: "menor"} : menor), "adicao"], "postprocess": (d) => ({ kind: "Binario", operador: "<", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "relacional", "symbols": ["relacional", (fkLexer.has("menor_igual") ? {type: "menor_igual"} : menor_igual), "adicao"], "postprocess": (d) => ({ kind: "Binario", operador: "<=", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "relacional", "symbols": ["relacional", (fkLexer.has("maior") ? {type: "maior"} : maior), "adicao"], "postprocess": (d) => ({ kind: "Binario", operador: ">", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "relacional", "symbols": ["relacional", (fkLexer.has("maior_igual") ? {type: "maior_igual"} : maior_igual), "adicao"], "postprocess": (d) => ({ kind: "Binario", operador: ">=", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "relacional", "symbols": ["adicao"], "postprocess": id},
    {"name": "adicao", "symbols": ["adicao", (fkLexer.has("mais") ? {type: "mais"} : mais), "multiplicacao"], "postprocess": (d) => ({ kind: "Binario", operador: "+", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "adicao", "symbols": ["adicao", (fkLexer.has("menos") ? {type: "menos"} : menos), "multiplicacao"], "postprocess": (d) => ({ kind: "Binario", operador: "-", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "adicao", "symbols": ["multiplicacao"], "postprocess": id},
    {"name": "multiplicacao", "symbols": ["multiplicacao", (fkLexer.has("vezes") ? {type: "vezes"} : vezes), "unario"], "postprocess": (d) => ({ kind: "Binario", operador: "*", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "multiplicacao", "symbols": ["multiplicacao", (fkLexer.has("dividir") ? {type: "dividir"} : dividir), "unario"], "postprocess": (d) => ({ kind: "Binario", operador: "/", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "multiplicacao", "symbols": ["multiplicacao", (fkLexer.has("resto") ? {type: "resto"} : resto), "unario"], "postprocess": (d) => ({ kind: "Binario", operador: "%", esquerda: d[0], direita: d[2], loc: locPrimeiro(d) })},
    {"name": "multiplicacao", "symbols": ["unario"], "postprocess": id},
    {"name": "unario", "symbols": [(fkLexer.has("menos") ? {type: "menos"} : menos), "unario"], "postprocess": (d) => ({ kind: "Unario", operador: "-", operando: d[1], loc: d[0].location })},
    {"name": "unario", "symbols": [(fkLexer.has("nao") ? {type: "nao"} : nao), "unario"], "postprocess": (d) => ({ kind: "Unario", operador: "!", operando: d[1], loc: d[0].location })},
    {"name": "unario", "symbols": ["primario"], "postprocess": id},
    {"name": "primario", "symbols": [(fkLexer.has("inteiro") ? {type: "inteiro"} : inteiro)], "postprocess": (d) => ({ kind: "LiteralInteiro", valor: Number(d[0].value), loc: d[0].location })},
    {"name": "primario", "symbols": [(fkLexer.has("flutuante") ? {type: "flutuante"} : flutuante)], "postprocess": (d) => ({ kind: "LiteralFlutuante", valor: Number(d[0].value), loc: d[0].location })},
    {"name": "primario", "symbols": [(fkLexer.has("texto") ? {type: "texto"} : texto)], "postprocess": (d) => ({ kind: "LiteralTexto", valor: d[0].value, loc: d[0].location })},
    {"name": "primario", "symbols": [(fkLexer.has("verdadeiro") ? {type: "verdadeiro"} : verdadeiro)], "postprocess": (d) => ({ kind: "LiteralBooleano", valor: true, loc: d[0].location })},
    {"name": "primario", "symbols": [(fkLexer.has("falso") ? {type: "falso"} : falso)], "postprocess": (d) => ({ kind: "LiteralBooleano", valor: false, loc: d[0].location })},
    {"name": "primario", "symbols": [(fkLexer.has("identificador") ? {type: "identificador"} : identificador), (fkLexer.has("abre_colchete") ? {type: "abre_colchete"} : abre_colchete), "expressao", (fkLexer.has("fecha_colchete") ? {type: "fecha_colchete"} : fecha_colchete)], "postprocess": (d) => ({ kind: "Indice", nome: d[0].value, indice: d[2], loc: d[0].location })},
    {"name": "primario", "symbols": [(fkLexer.has("identificador") ? {type: "identificador"} : identificador)], "postprocess": (d) => ({ kind: "Identificador", nome: d[0].value, loc: d[0].location })},
    {"name": "primario", "symbols": [(fkLexer.has("abre_parentese") ? {type: "abre_parentese"} : abre_parentese), "expressao", (fkLexer.has("fecha_parentese") ? {type: "fecha_parentese"} : fecha_parentese)], "postprocess": (d) => d[1]}
];
let ParserStart = "programa";
export default { Lexer, ParserRules, ParserStart };
