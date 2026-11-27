import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  assertNoViolation,
  guardViolationToException,
} from '../../common/errors/guard-violation';
import {
  checkAdminManagement,
  checkLastActiveAdmin,
  checkSelfAction,
  USER_GUARD_CODES,
} from './user-guards';

describe('user guards', () => {
  it("forbids deleting or deactivating one's own account", () => {
    expect(checkSelfAction('u1', 'u1', 'supprimer')).toMatchObject({
      status: 409,
      code: USER_GUARD_CODES.ACTION_SUR_PROPRE_COMPTE,
      message: 'Vous ne pouvez pas supprimer votre propre compte.',
    });
    expect(checkSelfAction('u1', 'u1', 'desactiver')?.message).toBe(
      'Vous ne pouvez pas désactiver votre propre compte.',
    );
    expect(checkSelfAction('u1', 'u2', 'supprimer')).toBeNull();
  });

  it('reserves administrator accounts and the ADMIN role to administrators', () => {
    expect(checkAdminManagement(true, true, true)).toBeNull();
    expect(checkAdminManagement(false, false, false)).toBeNull();
    expect(checkAdminManagement(false, true)).toMatchObject({
      status: 403,
      code: USER_GUARD_CODES.ADMINISTRATEUR_REQUIS,
    });
    expect(checkAdminManagement(false, false, true)?.status).toBe(403);
  });

  it('protects the last active administrator', () => {
    expect(checkLastActiveAdmin(true, true, 0)).toMatchObject({
      status: 409,
      code: USER_GUARD_CODES.DERNIER_ADMINISTRATEUR,
    });
    expect(checkLastActiveAdmin(true, true, 1)).toBeNull();
    expect(checkLastActiveAdmin(false, true, 0)).toBeNull();
    expect(checkLastActiveAdmin(true, false, 0)).toBeNull();
  });

  it('turns violations into 403 / 409 exceptions carrying the code', () => {
    const forbidden = guardViolationToException(
      checkAdminManagement(false, true)!,
    );
    expect(forbidden).toBeInstanceOf(ForbiddenException);
    expect(forbidden.getResponse()).toMatchObject({
      details: { code: USER_GUARD_CODES.ADMINISTRATEUR_REQUIS },
    });
    expect(() =>
      assertNoViolation(checkLastActiveAdmin(true, true, 0)),
    ).toThrow(ConflictException);
    expect(() => assertNoViolation(null)).not.toThrow();
  });
});
