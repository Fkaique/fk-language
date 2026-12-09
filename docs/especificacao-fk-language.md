# FK Language — Especificação v1

> Status: **implementada** (Etapas 0–11). As decisões D1–D7 (§11) foram
> aprovadas durante o desenvolvimento; as complementares C1–C5 (§12)
> foram adotadas na v1. Os exemplos da §8 são executáveis pela CLI.
> Recursos opcionais (§10) ficaram de fora deliberadamente.

## 1. Visão geral

FK Language é uma linguagem imperative, tipada estaticamente, compilada para
JavaScript e executada em Node (D1, revisada: a decisão original pelo
navegador foi tomada a partir da pasta errada `lista4-cp`; o projeto real
é `fk-language`, um pacote Node). O núcleo do compilador recebe o código
fonte como string e devolve JavaScript; quem executa esse JavaScript —
uma CLI, um runner de testes ou outro ambiente — é responsabilidade da
camada de runtime, não do núcleo.

- A extensão oficial dos arquivos-fonte é **`.fkl`** (ex.: `programa.fkl`):
  a linguagem se chama **FK Language**, mas a extensão é a do projeto
  `fk-language` (decisão D7). A CLI da Etapa 10 é quem a reconhece.
- Um programa é uma sequência de comandos, sem função `main` obrigatória.
- Toda variável é declarada com tipo antes do uso: `int`, `float`,
  `string` ou `bool`.
- Arrays são homogêneos, de tamanho fixo literal, declarados junto do tipo.
- A compilação para JavaScript preserva as regras desta especificação,
  inclusive erros em tempo de execução (divisão por zero, índice fora do
  array, leitura inválida).

## 2. Léxico

### 2.1 Palavras reservadas

As palavras abaixo não podem ser usadas como identificadores:

```
int  float  string  bool
se  senao  enquanto  para
leia  escreva
verdadeiro  falso
```

São sensíveis a maiúsculas/minúsculas: `Se` é um identificador, `se` é a palavra-chave.

### 2.2 Identificadores

```
[A-Za-z_][A-Za-z0-9_]*
```

Letras acentuadas não são permitidas na v1 (limitação conhecida).

### 2.3 Literais

| Tipo | Forma | Observação |
|---|---|---|
| `int` | sequência de dígitos, ex.: `42` | Sem sinal; use o operador unário `-` |
| `float` | dígitos `.` dígitos, ex.: `1.75` | Exige dígitos dos dois lados do ponto; sem notação científica na v1 |
| `string` | texto entre aspas duplas, ex.: `"Ana"` | Não pode conter quebra de linha literal |
| `bool` | `verdadeiro` / `falso` | — |

Escapes permitidos dentro de strings: `\n`, `\t`, `\"`, `\\`.
Qualquer outro escape é erro léxico.

### 2.4 Comentários e espaços

- `//` até o fim da linha;
- `/* ... */` de bloco, **sem aninhamento**; bloco não fechado é erro léxico;
- espaços e quebras de linha são ignorados, mas separam tokens.

## 3. Tipos e valores iniciais

| Tipo | Valor de uma variável declarada sem inicialização |
|---|---|
| `int` | `0` |
| `float` | `0` (float) |
| `string` | `""` |
| `bool` | `falso` |
| array | todos os elementos com o valor inicial do tipo do elemento |

Declarar sem inicializar é permitido e determinístico (nunca gera
`undefined` do JavaScript).

Limitação conhecida: `int` e `float` são ambos `number` no JavaScript
gerado. A distinção existe na FK Language (semântica), mas não escapa para a
execução; inteiros enormes perdem precisão como qualquer `number` JS.

## 4. Sintaxe dos comandos

Resumo em EBNF. `comando*` significa zero ou mais comandos.

```ebnf
programa     ::= comando*

comando      ::= declaracao
               | atribuicao
               | leitura
               | escrita
               | se
               | enquanto
               | para
               | bloco

bloco        ::= "{" comando* "}"

declaracao   ::= tipo IDENT ("=" expressao)? ";"
               | tipo IDENT "[" INT_LIT "]" ";"

atribuicao   ::= IDENT "=" expressao ";"
               | IDENT "[" expressao "]" "=" expressao ";"

leitura      ::= "leia" "(" alvo ")" ";"
alvo         ::= IDENT | IDENT "[" expressao "]"

escrita      ::= "escreva" "(" expressao ("," expressao)* ")" ";"

se           ::= "se" "(" expressao ")" bloco ("senao" bloco)?

enquanto     ::= "enquanto" "(" expressao ")" bloco

para         ::= "para" "(" inicializacao ";" expressao ";" passo ")" bloco
inicializacao::= tipo IDENT "=" expressao | IDENT "=" expressao
passo        ::= IDENT ("[" expressao "]")? "=" expressao
```

Regras que este desenho fixa de propósito:

- **Chaves são obrigatórias** em `se`, `senao`, `enquanto` e `para`,
  mesmo para um único comando. Isso elimina a ambiguidade do `senao`
  "pendurado" e simplifica a gramática.
- `senao se` não é açúcar sintático: um `se` dentro do bloco do `senao`
  é o idioma para encadear condições.
- Uma declaração por comando: `int a, b;` não é válido na v1.
- Atribuição é comando, não expressão: `a = b = 3;` não é válido na v1.
- Não há operadores `++`/`--` na v1; o passo do `para` é uma atribuição.
- Não há `pare`/`continue` na v1 (ver seção 10).
- Um array é declarado **sem** inicializador e sem atribuição na declaração:
  `int v[5];` é a única forma de declarar vetor na v1.

## 5. Expressões e precedência

Da menor para a maior precedência (todas associativas à esquerda):

| Nível | Operadores |
|---|---|
| 1 | `\|\|` |
| 2 | `&&` |
| 3 | `== != < <= > >=` |
| 4 | `+ -` |
| 5 | `* / %` |
| 6 | unários `-` e `!` |
| 7 | literais, identificador, `v[i]`, `( expressao )` |

Exemplo: `1 + 2 * 3 == 7 && !falso` avalia como `((1 + (2 * 3)) == 7) && (!falso)`.

Não há chamada de função como expressão na v1: `leia` e `escreva` são comandos.

## 6. Regras semânticas (tipos)

### 6.1 Operadores

| Operação | Operand@s permitidos | Resultado |
|---|---|---|
| `a + b` | `int`/`float` com `int`/`float`; ou `string`+`string` (concatenação) | `float` se algum lado for `float`, senão `int`; `string` no caso de strings |
| `a - b`, `a * b` | números | como acima |
| `a / b` | números | `float` se algum lado for `float`; **int÷int trunca para zero** (`-5 / 2 = -2`) |
| `a % b` | só `int`÷`int` | resto da divisão inteira truncada (sinal do dividendo) |
| `a < b` e pares | números entre si; `string` com `string` (ordem lexicográfica) | `bool` |
| `a == b`, `a != b` | mesmo tipo, ou `int` com `float` | `bool` |
| `a && b`, `a \|\| b` | `bool` com `bool` | `bool`, com curto-circuito |
| `-a` | número | mesmo tipo numérico de `a` |
| `!a` | `bool` | `bool` |

Qualquer outra combinação é erro semântico. Em particular, `string + int`
é erro (ver decisão complementar C1 na seção 12).

### 6.2 Atribuição e inicialização

- Mesmos tipos: OK.
- `int` atribuído a variável `float`: OK (promoção implícita, D6).
- `float` em variável `int`: **erro** (sem truncamento implícito).
- `string`/`bool` só recebem o próprio tipo.
- Atribuir a um array inteiro (`v = ...;`) é erro; só elementos `v[i] = ...`.
- Ler um array como valor (`escreva(v);`) é erro; é preciso indexar: `v[i]`.

### 6.3 Escopo e declaração

- Cada bloco `{ }` abre um escopo. O programa tem um escopo no nível raiz.
- A variável declarada no `para` vale apenas dentro do comando `para`
  (inicialização, condição, passo e corpo); fora dele, não é visível.
- Sombreamento é permitido: um bloco interno pode redeclarar um nome de um
  bloco externo, mas **redeclarar no mesmo escopo é erro**.
- Usar antes de declarar, ou atribuir a nome não declarado, é erro.
- O nome só entra no escopo **depois** da sua inicialização: em
  `int x = x;`, o `x` da direita não é o nome que está sendo declarado
  (pode ser um `x` externo, se houver; senão, é erro de nome não declarado).

### 6.4 Condições e índices

- `se`, `enquanto` e a condição do `para` exigem expressão `bool`.
- Índice de array exige `int` (nem `float` inteiro serve).
- Indexar um escalar, ou usar array sem índice, é erro semântico.
- O tamanho do array deve ser um literal `int` **maior que zero**
  (checagem semântica sobre o literal).

### 6.5 Entrada e saída

- `leia(alvo)`: alvo é identificador ou elemento `v[i]`. A conversão do
  texto digitado é feita conforme o tipo declarado do alvo:
  - `int`: texto numérico inteiro;
  - `float`: texto numérico (inteiro ou com ponto);
  - `string`: o texto como foi digitado;
  - `bool`: **não permitido** na v1 (erro semântico).
- `escreva(...)`: recebe uma ou mais expressões de qualquer tipo
  (exceto array sem índice) e imprime cada valor **sem separador** entre
  eles, seguido de uma quebra de linha (ver C1, seção 12).
- Formatação de saída: `string` como está; números como no JavaScript
  (`2.0` em float imprime `2` — limitação conhecida); `bool` imprime
  `verdadeiro` ou `falso`.

## 7. Erros

| Fase | Exemplos |
|---|---|
| Léxico (compilação) | caractere inválido, string não terminada, escape inválido, comentário de bloco não fechado |
| Sintático (compilação) | token inesperado, fim de arquivo prematuro, falta de `;`/`(`/`{` |
| Semântico (compilação) | nome não declarado, redeclaração no mesmo escopo, tipos incompatíveis, condição não-`bool`, índice não-`int`, uso de array como escalar |
| Execução (runtime) | divisão ou resto por zero, índice fora do array (`i < 0` ou `i >= tamanho`), entrada inválida para `int`/`float`, entrada cancelada |

Erros de compilação param o processo antes da geração de código.
Erros de execução param o programa FK Language no comando em questão.

## 8. Exemplos

### 8.1 Variáveis e escrita

```
string nome = "Ana";
int idade = 20;
escreva("Nome: ", nome);
escreva("Idade: ", idade);
```

### 8.2 Aritmética e precedência

```
int a = 2 + 3 * 4;        // a vale 14
int b = (2 + 3) * 4;      // b vale 20
float c = 7.0 / 2;        // c vale 3.5
int d = 7 / 2;            // d vale 3 (trunca)
escreva(a, " ", b, " ", c, " ", d);
```

### 8.3 Leitura de dados

```
int idade;
leia(idade);
se (idade >= 18) {
    escreva("maior de idade");
} senao {
    escreva("menor de idade");
}
```

### 8.4 Condicional com operadores lógicos

```
int nota = 7;
bool aprovado = nota >= 6 && nota <= 10;
se (aprovado) {
    escreva("aprovado");
} senao {
    escreva("reprovado");
}
```

### 8.5 Repetição com `enquanto`

```
int i = 1;
enquanto (i <= 3) {
    escreva("volta ", i);
    i = i + 1;
}
```

### 8.6 Repetição com `para`

```
int soma = 0;
para (int i = 1; i <= 10; i = i + 1) {
    soma = soma + i;
}
escreva(soma);   // imprime 55; i não existe aqui fora
```

### 8.7 Arrays

```
int v[5];
para (int i = 0; i < 5; i = i + 1) {
    leia(v[i]);
}
int soma = 0;
para (int i = 0; i < 5; i = i + 1) {
    soma = soma + v[i];
}
escreva("soma = ", soma);
```

### 8.8 Programa completo (notas de um aluno)

```
float notas[4];
float soma = 0.0;
para (int i = 0; i < 4; i = i + 1) {
    leia(notas[i]);
    soma = soma + notas[i];
}
float media = soma / 4;
escreva("media = ", media);
se (media >= 6.0) {
    escreva("aprovado");
} senao {
    escreva("reprovado");
}
```

## 9. Limitações conhecidas da v1

- Identificadores apenas ASCII; sem notação científica em `float`.
- `int`/`float` colapsam para `number` no JavaScript gerado
  (`2.0` é impresso como `2`; inteiros grandes perdem precisão).
- Sem `pare`/`continue`, sem `++`/`--`, sem múltiplas declarações num
  comando só, sem inicializador de array, sem funções.
- `leia` não lê `bool`.

## 10. Fora de escopo da v1 (pode virar etapa opcional depois)

Funções/procedimentos, structs/registros, `pare`/`continue`, operador
ternário, `senao se` como açúcar, acesso a caractere de string
(`nome[0]`), função de tamanho de array, entrada em arquivo.

## 11. Decisões já aprovadas (D1–D7)

| # | Decisão |
|---|---|
| D1 (revisada) | Execução-alvo: Node (`fk-language`); núcleo do compilador agnóstico — recebe fonte e devolve JS. A leitura síncrona no Node é problema da camada de runtime (Etapa 10), não do núcleo |
| D2 | Palavras-chave em português, estilo C: `int float string bool`, `se/senao`, `enquanto`, `leia`, `escreva` |
| D3 | `bool` explícito; operadores `&&`, `\|\|`, `!`; relacionais `== != < <= > >=` |
| D4 | `para` entra já na v1, além do `enquanto` |
| D5 | Array `int v[5];`: tamanho literal fixo e positivo, homogêneo, sem inicializador |
| D6 | `int/int` trunca; mistura com `float` vira `float`; promoção implícita só `int → float`; `string + string` concatena e nenhuma outra mistura com string é válida |
| D7 | Extensão dos arquivos-fonte: `.fkl` (a linguagem chama-se FK Language; a extensão é a de `fk-language`) |

## 12. Decisões complementares adotadas na v1

- **C1 — `escreva` com vários argumentos.** Ao escrever o Exemplo 8.1,
  ficou claro que, com a regra "só `string + string` concatena" (D6),
  `escreva("Idade: " + idade)` seria erro semântico — imprimir um rótulo
  junto de um número ficaria impossível. Saída adotada: `escreva` aceita
  uma ou mais expressões, impressas sem separador e com quebra de linha
  no fim. Alternativas: afrouxar o `+` com string, ou um comando por linha.
- **C2 — Sem `pare`/`continue` na v1.** `para` e `enquanto` resolvem as
  repetições previstas; interrupção de loop ficaria para uma etapa opcional.
- **C3 — Variável sem inicialização tem valor padrão** (0, 0.0, `""`,
  `falso`, arrays zerados) em vez de erro de uso antes da atribuição.
- **C4 — `leia` não lê `bool`** (converter "verdadeiro" digitado é
  detalhe de runtime que não vale na v1).
- **C5 — Comentários de bloco não aninham**, e string não atravessa linhas.
