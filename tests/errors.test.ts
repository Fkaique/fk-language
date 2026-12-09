import { describe, expect, it } from "vitest";
import {
  CompilerError,
  LexError,
  ParseError,
  SemanticError,
  formatSourceLocation,
} from "../src/errors.js";
import type { SourceLocation } from "../src/errors.js";

const loc: SourceLocation = { line: 3, column: 7, offset: 20 };

describe("CompilerError", () => {
  it("preserva mensagem, nome da subclasse e localização", () => {
    const erro = new LexError("caractere inválido", loc);

    expect(erro).toBeInstanceOf(Error);
    expect(erro).toBeInstanceOf(CompilerError);
    expect(erro.name).toBe("LexError");
    expect(erro.message).toBe("caractere inválido");
    expect(erro.location).toEqual(loc);
  });

  it("permite erro sem localização", () => {
    const erro = new ParseError("fim de arquivo inesperado");

    expect(erro.location).toBeUndefined();
  });

  it("distingue as subclasses por etapa", () => {
    expect(new SemanticError("tipo incompatível")).toBeInstanceOf(
      CompilerError,
    );
    expect(new SemanticError("tipo incompatível")).not.toBeInstanceOf(
      ParseError,
    );
  });
});

describe("formatSourceLocation", () => {
  it("formata linha e coluna para mensagens ao usuário", () => {
    expect(formatSourceLocation(loc)).toBe("linha 3, coluna 7");
  });
});
