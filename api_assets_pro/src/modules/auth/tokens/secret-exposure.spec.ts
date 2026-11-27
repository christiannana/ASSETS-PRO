import { instanceToPlain } from 'class-transformer';
import { PasswordResetToken } from '../entities/password-reset-token.entity';
import { RefreshToken } from '../entities/refresh-token.entity';
import { User } from '../../users/entities/user.entity';

const HASH = '$argon2id$v=19$m=19456,t=2,p=1$secret';

describe('champs secrets exclus de la sérialisation', () => {
  it('retire le condensat du mot de passe', () => {
    const user = new User();
    user.email = 'a@b.c';
    user.motDePasseHash = HASH;
    const plain = instanceToPlain(user);
    expect(plain).not.toHaveProperty('motDePasseHash');
    expect(JSON.stringify(plain)).not.toContain('argon2');
  });

  it('retire le condensat d’un refresh token et d’un jeton de réinitialisation', () => {
    const refresh = new RefreshToken();
    refresh.tokenHash = HASH;
    const reset = new PasswordResetToken();
    reset.tokenHash = HASH;
    expect(instanceToPlain(refresh)).not.toHaveProperty('tokenHash');
    expect(instanceToPlain(reset)).not.toHaveProperty('tokenHash');
  });
});
