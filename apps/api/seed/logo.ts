import { deflateSync } from 'node:zlib';

/**
 * Uma marca inventada, desenhada por código.
 *
 * A demonstração precisa mostrar o logo no recibo, e logo é imagem — mas
 * arquivo de imagem versionado seria arquivo de dados no repositório, e o logo
 * de uma empresa de verdade é dado real (`docs/dados-ficticios.md`). Então o
 * seed **desenha** um: um telhado sobre uma parede, em dois tons, que não é o
 * símbolo de ninguém.
 *
 * PNG cru, sem dependência: cabeçalho, uma faixa de pixels por linha e os três
 * pedaços que o formato exige.
 */
const WIDTH = 120;
const HEIGHT = 60;
const INK: Pixel = [31, 28, 25];
const CLAY: Pixel = [154, 74, 46];
const PAPER: Pixel = [250, 249, 245];

type Pixel = readonly [number, number, number];

export function inventedLogo(): Uint8Array {
  const rows: number[] = [];

  for (let y = 0; y < HEIGHT; y += 1) {
    rows.push(0); // filtro "nenhum", uma vez por linha
    for (let x = 0; x < WIDTH; x += 1) {
      rows.push(...colorOf(x, y));
    }
  }

  return png(Uint8Array.from(rows));
}

/** O telhado é um triângulo; a parede, um retângulo debaixo dele. */
function colorOf(x: number, y: number): Pixel {
  const roof = y < 26 && Math.abs(x - WIDTH / 2) <= (y + 2) * 1.6;
  if (roof) return CLAY;
  const wall = y >= 26 && y < 54 && x > 26 && x < WIDTH - 26;
  if (wall) return INK;
  return PAPER;
}

function png(raw: Uint8Array): Uint8Array {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, WIDTH);
  view.setUint32(4, HEIGHT);
  header[8] = 8; // bits por canal
  header[9] = 2; // cor verdadeira, sem transparência

  return concat([
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', new Uint8Array(deflateSync(Buffer.from(raw)))),
    chunk('IEND', new Uint8Array()),
  ]);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const name = Uint8Array.from([...type].map((letter) => letter.charCodeAt(0)));
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, data.byteLength);

  const body = concat([name, data]);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32(body));

  return concat([length, body, crc]);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const all = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.byteLength;
  }
  return all;
}
