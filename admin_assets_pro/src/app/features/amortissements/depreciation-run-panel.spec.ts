import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DepreciationRunPanel } from './depreciation-run-panel';
import { resultFixture } from './depreciation-fixtures';

describe('DepreciationRunPanel', () => {
  let fixture: ComponentFixture<DepreciationRunPanel>;

  function render(result = resultFixture()): HTMLElement {
    fixture = TestBed.createComponent(DepreciationRunPanel);
    fixture.componentRef.setInput('result', result);
    fixture.componentRef.setInput(
      'scope',
      'l’exercice 2026, tous les sites, toutes les catégories',
    );
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const click = (root: HTMLElement, label: string) => {
    const button = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes(label),
    );
    button?.click();
    fixture.detectChanges();
  };

  it('annonce clairement une simulation et reprend les chiffres de l’API', () => {
    const root = render();
    const text = (root.textContent ?? '').replace(/\s+/g, '');
    expect(root.textContent).toContain('Simulation : rien n’a été enregistré');
    expect(root.textContent).toContain('tous les sites');
    expect(text).toContain('11900000,00');
    expect(text).toContain('Calculées40');
    expect(text).toContain('Ignorées2');
  });

  it('annonce un calcul enregistré', () => {
    const root = render(resultFixture({ simulation: false }));
    expect(root.textContent).toContain('Calcul enregistré');
    expect(root.textContent).not.toContain('rien n’a été enregistré');
  });

  it('liste les biens ignorés avec leur raison en français et le code', () => {
    const root = render();
    expect(root.querySelector('table')).toBeNull();
    click(root, 'Voir les biens ignorés (2)');
    const text = root.textContent ?? '';
    expect(text).toContain('MOB-0009');
    expect(text).toContain('Bien non amortissable.');
    expect(text).toContain('Données d’amortissement incomplètes');
    expect(text).toContain('DONNEES_INCOMPLETES');
  });

  it('signale une liste tronquée', () => {
    const root = render(
      resultFixture({ ignoresTronque: true, nombreIgnores: 5000, tronque: true }),
    );
    click(root, 'Voir les biens ignorés');
    click(root, 'Voir le détail des lignes');
    const text = (root.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('Seuls les 2 premiers biens ignorés sont listés');
    expect(text).toContain('Seules les 1 première');
  });

  it('prévient quand le résultat est fermé', () => {
    const root = render();
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => (closed += 1));
    (root.querySelector('button[aria-label="Fermer le résultat"]') as HTMLButtonElement).click();
    expect(closed).toBe(1);
  });
});
