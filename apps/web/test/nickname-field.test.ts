import { describe, expect, it } from 'vitest';
import {
  nicknamesChanged,
  toNicknameField,
  toNicknames,
} from '../src/nickname-field.js';

describe('os apelidos como se digitam', () => {
  it('separa por vírgula, sem pedaço vazio', () => {
    expect(toNicknames(' Tião , , Sebá ')).toEqual(['Tião', 'Sebá']);
    expect(toNicknames('   ')).toEqual([]);
  });

  it('junta de volta para o campo', () => {
    expect(toNicknameField(['Tião', 'Sebá'])).toBe('Tião, Sebá');
  });

  it('espaço e vírgula sobrando não contam como mudança', () => {
    expect(nicknamesChanged('Tião,  Sebá,', ['Tião', 'Sebá'])).toBe(false);
    expect(nicknamesChanged('Tião', ['Tião', 'Sebá'])).toBe(true);
  });
});
