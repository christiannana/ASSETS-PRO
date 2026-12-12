import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { LoginPage } from './login-page';

describe('LoginPage', () => {
  async function render() {
    const login = vi.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideRouter([]), { provide: AuthService, useValue: { login } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('signale le verrouillage majuscule sur le champ mot de passe', async () => {
    const { fixture, root } = await render();
    const input = root.querySelector<HTMLInputElement>('#password')!;
    const event = new KeyboardEvent('keydown', { key: 'A' });
    vi.spyOn(event, 'getModifierState').mockReturnValue(true);
    input.dispatchEvent(event);
    fixture.detectChanges();
    expect(root.querySelector('#caps-hint')).not.toBeNull();

    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(root.querySelector('#caps-hint')).toBeNull();
  });

  it('bascule la visibilité du mot de passe', async () => {
    const { fixture, root } = await render();
    const input = root.querySelector<HTMLInputElement>('#password')!;
    expect(input.type).toBe('password');
    root.querySelector<HTMLButtonElement>('.reveal')!.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
  });

  it('garde le bouton désactivé tant que le formulaire est invalide', async () => {
    const { root } = await render();
    expect(root.querySelector<HTMLButtonElement>('.submit')!.disabled).toBe(true);
  });
});
