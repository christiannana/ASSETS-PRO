import {
  isLocked,
  LoginAttemptState,
  registerFailedAttempt,
  resetAttempts,
} from './lockout.policy';

const options = { maxAttempts: 5, lockDurationMinutes: 15 };
const now = new Date('2026-11-25T10:00:00.000Z');
const minutes = (count: number): number => count * 60_000;

describe('lockout policy', () => {
  it('counts consecutive failures without locking below the threshold', () => {
    let state: LoginAttemptState = resetAttempts();
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      state = registerFailedAttempt(state, now, options);
      expect(state).toEqual({
        tentativesEchec: attempt,
        verrouilleJusquA: null,
      });
      expect(isLocked(state, now)).toBe(false);
    }
  });

  it('locks the account for the configured duration at the 5th failure', () => {
    const state = registerFailedAttempt(
      { tentativesEchec: 4, verrouilleJusquA: null },
      now,
      options,
    );
    expect(state.tentativesEchec).toBe(5);
    expect(state.verrouilleJusquA).toEqual(
      new Date(now.getTime() + minutes(15)),
    );
    expect(isLocked(state, now)).toBe(true);
    expect(isLocked(state, new Date(now.getTime() + minutes(14)))).toBe(true);
    expect(isLocked(state, new Date(now.getTime() + minutes(15)))).toBe(false);
  });

  it('uses the configured lock duration', () => {
    const state = registerFailedAttempt(
      { tentativesEchec: 4, verrouilleJusquA: null },
      now,
      { maxAttempts: 5, lockDurationMinutes: 30 },
    );
    expect(state.verrouilleJusquA).toEqual(
      new Date(now.getTime() + minutes(30)),
    );
  });

  it('starts counting again from zero once the lock has expired', () => {
    const expired: LoginAttemptState = {
      tentativesEchec: 5,
      verrouilleJusquA: new Date(now.getTime() - 1),
    };
    expect(isLocked(expired, now)).toBe(false);
    expect(registerFailedAttempt(expired, now, options)).toEqual({
      tentativesEchec: 1,
      verrouilleJusquA: null,
    });
  });

  it('resets the counter and the lock after a success or an unlock', () => {
    expect(resetAttempts()).toEqual({
      tentativesEchec: 0,
      verrouilleJusquA: null,
    });
  });
});
