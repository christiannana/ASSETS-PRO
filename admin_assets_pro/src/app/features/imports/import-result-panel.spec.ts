import { ComponentFixture, TestBed } from '@angular/core/testing';
import { jobFixture } from './import-fixtures';
import { ImportResultPanel } from './import-result-panel';

describe('ImportResultPanel', () => {
  let fixture: ComponentFixture<ImportResultPanel>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImportResultPanel],
    }).compileComponents();
    fixture = TestBed.createComponent(ImportResultPanel);
  });

  it('affiche la simulation, les compteurs et le rapport d’erreurs', () => {
    fixture.componentRef.setInput(
      'job',
      jobFixture({
        mode: 'SIMULATION',
        statut: 'ECHEC',
        totalLignes: 2,
        lignesOk: 0,
        lignesErreur: 1,
        rapportTronque: true,
      }),
    );
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Simulation : aucun bien n’a été créé');
    expect(text).toContain('auraient été créées');
    expect(text).toContain('designation');
    expect(text).toContain('rapport est tronqué');
  });

  it('annonce clairement qu’une exécution réussie a créé des biens', () => {
    fixture.componentRef.setInput(
      'job',
      jobFixture({
        mode: 'EXECUTION',
        statut: 'TERMINE',
        totalLignes: 3,
        lignesOk: 3,
        lignesErreur: 0,
        rapportErreurs: [],
      }),
    );
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('les biens ont été créés');
    expect(text).toContain('Aucune erreur signalée');
  });
});
