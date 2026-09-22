/**
 * O logo da empresa, reduzido na tela antes de subir.
 *
 * O recibo desenha o logo com 34 pontos de altura (`apps/api/src/pdf/
 * receipt-pdf.ts`) — uns 12 mm, ou uns 142 pixels impressos a 300 dpi. Uma
 * foto de 2400 × 800 carrega dezesseis vezes o que o papel usa, e estourava o
 * limite da API sem a pessoa entender por quê: a revisão externa apontou que
 * a causa estava aqui, e não no servidor.
 *
 * Por isso a tela reduz para até 300 pixels de altura — o dobro do que a
 * impressão pede, folga para o recibo sair nítido — e até 1200 de largura,
 * para o logo muito largo. O limite em bytes continua sendo da API, que recusa
 * com a frase dela: a tela não tem uma segunda cópia da regra, só tira do
 * caminho o caso comum. Se a altura do logo no recibo mudar, rever aqui.
 */
const MAX_HEIGHT = 300;
const MAX_WIDTH = 1200;

export interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * O tamanho para o qual reduzir, ou `undefined` quando o logo já cabe — e aí
 * ele sobe intacto, sem ser recodificado: reabrir um JPEG é perder qualidade à
 * toa. Nunca aumenta, e mantém a proporção: logo esticado é logo estragado.
 */
export function targetSize(original: Size): Size | undefined {
  const scale = Math.min(
    MAX_HEIGHT / original.height,
    MAX_WIDTH / original.width,
  );
  if (scale >= 1) return undefined;
  return {
    width: Math.max(1, Math.round(original.width * scale)),
    height: Math.max(1, Math.round(original.height * scale)),
  };
}

export interface ShrunkLogo {
  /** O que sobe para a API, como data URL. */
  readonly dataUrl: string;
  readonly original: Size;
  /** `undefined` quando subiu intacto. */
  readonly reducedTo: Size | undefined;
}

/**
 * Lê o arquivo escolhido e, se ele for maior do que o recibo usa, redesenha-o
 * menor num `canvas`. PNG continua PNG — é o que guarda a transparência — e
 * JPEG continua JPEG.
 */
export async function shrinkLogo(file: File): Promise<ShrunkLogo> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(
      'Não foi possível ler esta imagem. Escolha um arquivo PNG ou JPEG.',
    );
  }
  const original = { width: bitmap.width, height: bitmap.height };
  const reducedTo = targetSize(original);

  if (reducedTo === undefined) {
    bitmap.close();
    return { dataUrl: await asDataUrl(file), original, reducedTo };
  }

  const canvas = document.createElement('canvas');
  canvas.width = reducedTo.width;
  canvas.height = reducedTo.height;
  const context = canvas.getContext('2d');
  if (context === null) {
    bitmap.close();
    throw new Error('Este navegador não consegue reduzir a imagem.');
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, reducedTo.width, reducedTo.height);
  bitmap.close();

  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  return { dataUrl: canvas.toDataURL(type, 0.9), original, reducedTo };
}

function asDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // `readAsDataURL` devolve texto; o tipo admite `ArrayBuffer`, e um
    // `String()` nele viraria "[object ArrayBuffer]" dentro do data URL.
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Não foi possível ler esta imagem.'));
    };
    reader.onerror = () =>
      reject(new Error('Não foi possível ler esta imagem.'));
    reader.readAsDataURL(file);
  });
}
