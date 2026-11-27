import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Notifier } from '../ui/notifier';
import { ScanBox } from './scan-box';

describe('ScanBox', () => {
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.fn>;
  let error: ReturnType<typeof vi.fn>;

  function render() {
    const fixture = TestBed.createComponent(ScanBox);
    fixture.detectChanges();
    return fixture;
  }

  async function scan(value: string): Promise<void> {
    const fixture = render();
    const input = (fixture.nativeElement as HTMLElement).querySelector('input') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
  }

  beforeEach(() => {
    navigate = vi.fn().mockResolvedValue(true);
    error = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigate } },
        { provide: Notifier, useValue: { error, success: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('ouvre la fiche du bien retrouvé, la valeur étant encodée pour passer la route', async () => {
    await scan(' A/B 12 ');
    const request = http.expectOne((req) => req.url.startsWith('/api/v1/biens/scan/'));
    expect(request.request.url).toBe('/api/v1/biens/scan/A%252FB%252012');
    request.flush({ id: 'b1', codeBien: 'A/B 12', designation: 'x', statut: 'EN_STOCK' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(navigate).toHaveBeenCalledWith(['/biens', 'b1']);
    expect(error).not.toHaveBeenCalled();
  });

  it('annonce « Aucun bien pour ce code » sur un 404', async () => {
    await scan('INCONNU');
    http
      .expectOne((req) => req.url.startsWith('/api/v1/biens/scan/'))
      .flush(
        { statusCode: 404, message: 'Code introuvable.', details: { code: 'CODE_BARRE_INCONNU' } },
        { status: 404, statusText: 'Not Found' },
      );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(error).toHaveBeenCalledWith('Aucun bien pour ce code.');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('affiche le message de l’API pour un code-barres désactivé', async () => {
    await scan('OLD');
    http
      .expectOne((req) => req.url.startsWith('/api/v1/biens/scan/'))
      .flush(
        { statusCode: 409, message: 'Ce code-barres est désactivé.', details: { code: 'CODE_BARRE_DESACTIVE' } },
        { status: 409, statusText: 'Conflict' },
      );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(error).toHaveBeenCalledWith('Ce code-barres est désactivé.');
  });

  it('ne fait aucun appel pour une saisie vide', async () => {
    await scan('   ');
    http.expectNone((req) => req.url.startsWith('/api/v1/biens/scan/'));
  });
});
