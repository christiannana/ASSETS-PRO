import { registerDecorator, ValidationOptions } from 'class-validator';

export const PASSWORD_MIN_LENGTH = 10;
/** Upper bound protecting the hashing function against oversized inputs. */
export const PASSWORD_MAX_LENGTH = 128;

export const PASSWORD_POLICY_MESSAGE = `Le mot de passe doit contenir entre ${PASSWORD_MIN_LENGTH} et ${PASSWORD_MAX_LENGTH} caractères, dont au moins une majuscule, une minuscule, un chiffre et un symbole.`;

const RULES: ReadonlyArray<{
  test: (value: string) => boolean;
  message: string;
}> = [
  {
    test: (value) => [...value].length >= PASSWORD_MIN_LENGTH,
    message: `au moins ${PASSWORD_MIN_LENGTH} caractères`,
  },
  {
    test: (value) => [...value].length <= PASSWORD_MAX_LENGTH,
    message: `au plus ${PASSWORD_MAX_LENGTH} caractères`,
  },
  { test: (value) => /\p{Lu}/u.test(value), message: 'une majuscule' },
  { test: (value) => /\p{Ll}/u.test(value), message: 'une minuscule' },
  { test: (value) => /\p{Nd}/u.test(value), message: 'un chiffre' },
  {
    test: (value) => /[^\p{L}\p{N}\s]/u.test(value),
    message: 'un symbole',
  },
];

/** Returns the unmet requirements (empty when the password complies with the policy). */
export function checkPasswordPolicy(password: string): string[] {
  return RULES.filter((rule) => !rule.test(password)).map(
    (rule) => rule.message,
  );
}

export function isPasswordPolicyCompliant(password: unknown): boolean {
  return (
    typeof password === 'string' && checkPasswordPolicy(password).length === 0
  );
}

/** class-validator decorator enforcing the password policy (section 5). */
export function MatchesPasswordPolicy(
  options?: ValidationOptions,
): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'matchesPasswordPolicy',
      target: target.constructor,
      propertyName: propertyName as string,
      options: { message: PASSWORD_POLICY_MESSAGE, ...options },
      validator: {
        validate: (value: unknown) => isPasswordPolicyCompliant(value),
      },
    });
  };
}
