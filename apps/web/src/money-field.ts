/**
 * Dinheiro num campo de texto, nos dois sentidos.
 *
 * Puro de propósito, e com teste próprio: é o único lugar da tela que
 * transforma o que alguém digitou num número que vai ser pago.
 */

/**
 * O valor no campo de edição, como o resto do sistema o escreve.
 *
 * A API já manda o valor formatado em pt-BR; tirar o "R$ " dele é mais honesto
 * do que dividir centavos por cem aqui — `163.5` num sistema que escreve
 * `R$ 163,50` em todo lugar ensina quem lê a duvidar de qual é o número.
 */
export function toField(amount: { readonly formatted: string }): string {
  return amount.formatted.replace('R$', '').replace(/\s/g, ' ').trim();
}

/**
 * O que foi digitado, em centavos — ou `null` para o campo vazio.
 *
 * Aceita como o sistema escreve: `1.234,56`, `1234,56`, `150`. Vazio é
 * **ausente**, e não zero. Qualquer outra coisa é recusada com a frase que diz
 * o quê, porque um valor que não se entendeu e vira ausente ou zero em silêncio
 * é pago errado sem ninguém ver.
 */
export function toCents(text: string, subject: string): number | null {
  const trimmed = text.trim().replace(/^R\$/, '').trim();
  if (trimmed === '') return null;

  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(trimmed)) {
    throw new Error(
      `${subject}: "${text.trim()}" não é um valor em reais. Escreva como 1.234,56.`,
    );
  }
  const [reais = '0', centavos = ''] = trimmed.replace(/\./g, '').split(',');
  return Number(reais) * 100 + Number(centavos.padEnd(2, '0'));
}
