/**
 * Os apelidos como se digitam: separados por vírgula, num campo só.
 *
 * Aqui só se separa e se junta. Arrumar, tirar repetido e recusar o que já é
 * de outro cadastro é do domínio, na API — a tela não decide regra.
 */
export function toNicknames(text: string): readonly string[] {
  return text
    .split(',')
    .map((each) => each.trim())
    .filter((each) => each !== '');
}

export function toNicknameField(nicknames: readonly string[]): string {
  return nicknames.join(', ');
}

/** Se o que está digitado muda a lista — espaço e vírgula sobrando, não. */
export function nicknamesChanged(
  text: string,
  current: readonly string[],
): boolean {
  return JSON.stringify(toNicknames(text)) !== JSON.stringify([...current]);
}
