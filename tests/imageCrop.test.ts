import { describe, expect, it } from "vitest";
import { squareCropRect } from "../src/utils/imageCrop";

describe("recorte quadrado de ícones e avatares", () => {
  it("centraliza paisagem e retrato com origem sempre dentro da imagem", () => {
    const landscape = squareCropRect(1600, 900, { zoom: 1, x: 0.5, y: 0.5 });
    const portrait = squareCropRect(900, 1600, { zoom: 1, x: 0.5, y: 0.5 });
    expect(landscape).toEqual({ sx: 350, sy: 0, size: 900 });
    expect(portrait).toEqual({ sx: 0, sy: 350, size: 900 });
  });

  it("clampa zoom e enquadramento, inclusive imagens menores que 256 px", () => {
    const left = squareCropRect(128, 96, { zoom: 9, x: 0, y: 0 });
    const right = squareCropRect(128, 96, { zoom: 4, x: 1, y: 1 });
    expect(left.size).toBe(24);
    expect(left.sx).toBe(0);
    expect(left.sy).toBe(0);
    expect(right.size).toBe(24);
    expect(right.sx + right.size).toBeLessThanOrEqual(128);
    expect(right.sy + right.size).toBeLessThanOrEqual(96);
  });

  it("não gera NaN com valores inválidos e mantém recorte central em imagem quadrada", () => {
    const square = squareCropRect(512, 512, { zoom: Number.NaN, x: Number.NaN, y: Number.POSITIVE_INFINITY });
    expect(square).toEqual({ sx: 0, sy: 0, size: 512 });
  });
});
