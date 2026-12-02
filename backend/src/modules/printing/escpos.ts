/**
 * Construtor mínimo de comandos ESC/POS para impressoras térmicas Epson
 * (TM-T20 e compatíveis). Porte em TypeScript dos comandos usados por
 * PonteImpressora.java e ESP32_EPSON_REDE.ino.
 */

const ESC = 0x1b;
const GS = 0x1d;

/**
 * Remove caracteres de controle e o que não existe em Latin-1. Não mexe nos
 * espaços: serve também para linhas já diagramadas (preenchimento/recuo).
 *
 * Sem isso, um cliente poderia embutir bytes ESC/POS (corte de papel,
 * abertura de gaveta) em uma observação do pedido.
 */
function stripUnprintable(text: string): string {
  return (
    text
      .normalize("NFC")
      // Controles C0 (inclui ESC e quebras de linha), DEL e controles C1.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
      // Fora do Latin-1 a impressora mostraria lixo: troca por "?".
      .replace(/[^\u0020-\u007e\u00a0-\u00ff]/gu, "?")
  );
}

/** Texto vindo de usuários: sem controles, espaços normalizados e aparado. */
export function sanitizeText(text: string): string {
  return stripUnprintable(text).replace(/ {2,}/g, " ").trim();
}

/** Quebra o texto em linhas de no máximo `width` caracteres (por palavra). */
export function wrapText(text: string, width: number): string[] {
  const clean = sanitizeText(text);
  if (!clean) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of clean.split(" ")) {
    let remaining = word;
    // Palavra maior que a linha: corta no limite.
    while (remaining.length > width) {
      if (current) {
        lines.push(current);
        current = "";
      }
      lines.push(remaining.slice(0, width));
      remaining = remaining.slice(width);
    }
    if (!remaining) continue;
    if (!current) current = remaining;
    else if (current.length + 1 + remaining.length <= width)
      current += ` ${remaining}`;
    else {
      lines.push(current);
      current = remaining;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export class EscPosBuilder {
  private readonly chunks: Buffer[] = [];

  constructor(readonly columns: number) {}

  private raw(...bytes: number[]): this {
    this.chunks.push(Buffer.from(bytes));
    return this;
  }

  /** ESC @ (reset) + ESC t 16 (página de código WPC1252, acentos do português). */
  init(): this {
    return this.raw(ESC, 0x40).raw(ESC, 0x74, 0x10);
  }

  align(mode: "left" | "center" | "right"): this {
    const value = mode === "left" ? 0 : mode === "center" ? 1 : 2;
    return this.raw(ESC, 0x61, value);
  }

  bold(on: boolean): this {
    return this.raw(ESC, 0x45, on ? 1 : 0);
  }

  /** GS ! n — 0x11 = dobro de largura e altura; 0x01 = dobro de altura. */
  size(mode: "normal" | "double" | "tall"): this {
    const value = mode === "double" ? 0x11 : mode === "tall" ? 0x01 : 0x00;
    return this.raw(GS, 0x21, value);
  }

  /**
   * Escreve uma linha em Latin-1 e quebra. Preserva espaços (a linha já pode
   * vir diagramada), mas nunca deixa passar bytes de controle.
   */
  line(text = ""): this {
    this.chunks.push(Buffer.from(stripUnprintable(text), "latin1"));
    return this.raw(0x0a);
  }

  /**
   * Linha(s) com quebra automática por palavra. `columns` reduz a largura
   * útil (fonte dupla comporta metade dos caracteres por linha).
   */
  wrapped(text: string, indent = 0, columns = this.columns): this {
    const prefix = " ".repeat(indent);
    for (const part of wrapText(text, columns - indent)) {
      this.line(prefix + part);
    }
    return this;
  }

  separator(char = "-"): this {
    return this.line(char.repeat(this.columns));
  }

  /** Texto à esquerda (com recuo opcional) e valor à direita na mesma linha. */
  columnsLine(left: string, right: string, indent = 0): this {
    const prefix = " ".repeat(indent);
    const l = sanitizeText(left);
    const r = sanitizeText(right);
    const gap = this.columns - r.length;
    if (gap <= indent) {
      return this.line(prefix + l).line(r.padStart(this.columns));
    }
    const leftLines = wrapText(l, Math.max(1, gap - 1 - indent));
    const last = leftLines.pop() ?? "";
    for (const part of leftLines) this.line(prefix + part);
    return this.line((prefix + last).padEnd(gap) + r);
  }

  feed(lines: number): this {
    return this.raw(...Array<number>(lines).fill(0x0a));
  }

  /** GS V 66 0 — avança o papel e faz corte parcial. */
  cut(): this {
    return this.raw(GS, 0x56, 0x42, 0x00);
  }

  build(): Buffer {
    return Buffer.concat(this.chunks);
  }
}
