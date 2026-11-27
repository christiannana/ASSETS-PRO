import { HttpErrorResponse } from '@angular/common/http';
import { errorLines } from '../ui/api-messages';
import { toApiError } from './api-error';

function failure(status: number, body: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body });
}

describe('toApiError', () => {
  it('lit le message, le code et le numéro de requête', () => {
    const error = toApiError(
      failure(409, {
        statusCode: 409,
        message: 'Ce code est déjà utilisé.',
        details: { code: 'CODE_DEJA_UTILISE' },
        requestId: 'req-1',
      }),
    );
    expect(error.status).toBe(409);
    expect(error.message).toBe('Ce code est déjà utilisé.');
    expect(error.code).toBe('CODE_DEJA_UTILISE');
    expect(error.requestId).toBe('req-1');
    expect(error.fields).toEqual([]);
    expect(error.dependances).toEqual([]);
  });

  it('range les erreurs de validation par champ', () => {
    const error = toApiError(
      failure(400, {
        message: 'Données invalides.',
        details: [
          { champ: 'code', messages: ['Format invalide.', 'Trop long.'] },
          { champ: 'nom', messages: ['Obligatoire.'] },
          { champ: 'ignoré' },
        ],
      }),
    );
    expect(error.fields).toEqual([
      { champ: 'code', messages: ['Format invalide.', 'Trop long.'] },
      { champ: 'nom', messages: ['Obligatoire.'] },
    ]);
  });

  it('retrouve les éléments encore liés lors d’une suppression refusée', () => {
    const error = toApiError(
      failure(409, {
        message: 'Ce site est encore utilisé.',
        details: {
          code: 'RESSOURCE_UTILISEE',
          dependances: [
            { table: 'localisations', nombre: 2 },
            { table: 'users', nombre: 1 },
            { table: 'zones' },
          ],
        },
      }),
    );
    expect(error.dependances).toEqual([
      { table: 'localisations', nombre: 2 },
      { table: 'users', nombre: 1 },
    ]);
    expect(errorLines(error)).toEqual([
      'Ce site est encore utilisé.',
      'Éléments liés : 2 localisations, 1 utilisateur.',
    ]);
  });

  it('donne un message par défaut quand le serveur ne répond pas', () => {
    const error = toApiError(failure(0, null));
    expect(error.message).toBe('Une erreur est survenue.');
    expect(error.status).toBe(0);
  });
});
