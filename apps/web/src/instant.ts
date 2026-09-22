/**
 * Um instante gravado pela API, no relógio de quem olha: é o escritório, no
 * fuso dele. O dia e a hora em separado, porque nem toda tela quer o ano.
 */
export function instant(at: string): {
  readonly day: string;
  readonly time: string;
} {
  const moment = new Date(at);
  const two = (value: number): string => String(value).padStart(2, '0');
  return {
    day: `${two(moment.getDate())}/${two(moment.getMonth() + 1)}/${moment.getFullYear()}`,
    time: `${two(moment.getHours())}:${two(moment.getMinutes())}`,
  };
}
