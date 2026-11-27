import { ImportJob } from '../../core/api/models/import-job';
import { jobFixture } from './import-fixtures';
import { importFormData, isJobId, jobIdFromError, resultTitle } from './import-view';

describe('import-view', () => {
  it('accepte un UUID de job', () => {
    expect(isJobId('11111111-1111-4111-8111-111111111111')).toBe(true);
    expect(isJobId(' pas-un-uuid ')).toBe(false);
  });

  it('construit le FormData d’import', () => {
    const file = new File(['x'], 'biens.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const body = importFormData(file, 'SIMULATION', true, false);
    expect(body.get('mode')).toBe('SIMULATION');
    expect(body.get('partiel')).toBe('true');
    expect(body.get('genererCodesBarres')).toBe('false');
    expect(body.get('fichier')).toBeTruthy();
  });

  it('titre le bandeau selon le mode et le statut', () => {
    const simulation = jobFixture({ mode: 'SIMULATION', statut: 'PARTIEL' });
    expect(resultTitle(simulation)).toContain('aucun bien n’a été créé');
    const failed = jobFixture({ mode: 'EXECUTION', statut: 'ECHEC' });
    expect(resultTitle(failed)).toContain('Échec');
    const done = jobFixture({ mode: 'EXECUTION', statut: 'TERMINE' } satisfies Partial<ImportJob>);
    expect(resultTitle(done)).toContain('ont été créés');
  });

  it('lit details.jobId sur une erreur HTTP', () => {
    expect(
      jobIdFromError({
        error: {
          details: { code: 'COLONNES_MANQUANTES', jobId: '11111111-1111-4111-8111-111111111111' },
        },
      }),
    ).toBe('11111111-1111-4111-8111-111111111111');
    expect(jobIdFromError({ error: { message: 'x' } })).toBeNull();
  });
});
