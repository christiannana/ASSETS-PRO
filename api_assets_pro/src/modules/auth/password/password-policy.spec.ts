import { validate } from 'class-validator';
import {
  checkPasswordPolicy,
  isPasswordPolicyCompliant,
  MatchesPasswordPolicy,
  PASSWORD_POLICY_MESSAGE,
} from './password-policy';

class Sample {
  @MatchesPasswordPolicy()
  motDePasse!: unknown;
}

describe('password policy', () => {
  it('accepts a password meeting every rule', () => {
    expect(checkPasswordPolicy('Abcdefgh1!')).toEqual([]);
    expect(isPasswordPolicyCompliant('Ünïcødé-Pass9')).toBe(true);
  });

  it.each([
    ['Abcdef1!', 'au moins 10 caractères'],
    ['abcdefghi1!', 'une majuscule'],
    ['ABCDEFGHI1!', 'une minuscule'],
    ['Abcdefghij!', 'un chiffre'],
    ['Abcdefghij1', 'un symbole'],
  ])('rejects %s (missing %s)', (password, missing) => {
    expect(checkPasswordPolicy(password)).toEqual([missing]);
  });

  it('does not count whitespace as a symbol', () => {
    expect(checkPasswordPolicy('Abcdefghi 1')).toEqual(['un symbole']);
  });

  it('rejects passwords longer than 128 characters', () => {
    expect(checkPasswordPolicy(`Aa1!${'x'.repeat(125)}`)).toEqual([
      'au plus 128 caractères',
    ]);
  });

  it('lists every unmet rule', () => {
    expect(checkPasswordPolicy('abc')).toEqual([
      'au moins 10 caractères',
      'une majuscule',
      'un chiffre',
      'un symbole',
    ]);
  });

  it('rejects non-string values', () => {
    expect(isPasswordPolicyCompliant(undefined)).toBe(false);
    expect(isPasswordPolicyCompliant(1234567890)).toBe(false);
  });

  it('exposes a class-validator decorator with a French message', async () => {
    const sample = Object.assign(new Sample(), { motDePasse: 'faible' });
    const errors = await validate(sample);
    expect(errors[0].constraints).toEqual({
      matchesPasswordPolicy: PASSWORD_POLICY_MESSAGE,
    });

    sample.motDePasse = 'Robuste#2026';
    expect(await validate(sample)).toEqual([]);
  });
});
