import { BadRequestException, ValidationError } from '@nestjs/common';
import {
  flattenValidationErrors,
  translateConstraint,
  validationExceptionFactory,
} from './validation-exception.factory';

function validationError(
  property: string,
  constraints?: Record<string, string>,
  children: ValidationError[] = [],
): ValidationError {
  return { property, constraints, children };
}

describe('validationExceptionFactory', () => {
  it('traduit les messages par défaut de class-validator', () => {
    expect(
      translateConstraint(
        'isNotEmpty',
        'nom',
        'nom',
        'nom should not be empty',
      ),
    ).toBe('Le champ « nom » est obligatoire.');
    expect(
      translateConstraint(
        'maxLength',
        'code',
        'code',
        'code must be shorter than or equal to 30 characters',
      ),
    ).toBe('Le champ « code » ne doit pas dépasser 30 caractère(s).');
    expect(
      translateConstraint(
        'isEnum',
        'statut',
        'statut',
        'statut must be one of the following values: EN_STOCK, EN_SERVICE',
      ),
    ).toBe(
      "Le champ « statut » doit avoir l'une des valeurs suivantes : EN_STOCK, EN_SERVICE.",
    );
  });

  it('conserve les messages personnalisés', () => {
    expect(
      translateConstraint('matches', 'sort', 'sort', 'Format de tri invalide.'),
    ).toBe('Format de tri invalide.');
  });

  it('utilise un message générique pour une contrainte inconnue', () => {
    expect(
      translateConstraint('isFoo', 'champ', 'champ', 'champ must be foo'),
    ).toBe('Le champ « champ » est invalide.');
  });

  it('aplatit les erreurs imbriquées avec un chemin pointé', () => {
    const errors = [
      validationError('nom', { isNotEmpty: 'nom should not be empty' }),
      validationError('adresse', undefined, [
        validationError('ville', {
          isString: 'ville must be a string',
        }),
      ]),
      validationError('lignes', undefined, [
        validationError('0', undefined, [
          validationError('bienId', { isUuid: 'bienId must be a UUID' }),
        ]),
      ]),
    ];

    expect(flattenValidationErrors(errors)).toEqual([
      { champ: 'nom', messages: ['Le champ « nom » est obligatoire.'] },
      {
        champ: 'adresse.ville',
        messages: [
          'Le champ « adresse.ville » doit être une chaîne de caractères.',
        ],
      },
      {
        champ: 'lignes.0.bienId',
        messages: [
          'Le champ « lignes.0.bienId » doit être un identifiant UUID valide.',
        ],
      },
    ]);
  });

  it('produit une BadRequestException au format attendu', () => {
    const exception = validationExceptionFactory([
      validationError('email', { isEmail: 'email must be an email' }),
    ]);
    expect(exception).toBeInstanceOf(BadRequestException);
    expect(exception.getResponse()).toEqual({
      message: 'Les données envoyées sont invalides.',
      details: [
        {
          champ: 'email',
          messages: ['Le champ « email » doit être une adresse e-mail valide.'],
        },
      ],
    });
  });
});
