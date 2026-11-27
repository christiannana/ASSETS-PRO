export interface LoginAttemptState {
  tentativesEchec: number;
  verrouilleJusquA: Date | null;
}

export interface LockoutOptions {
  maxAttempts: number;
  lockDurationMinutes: number;
}

export function isLocked(state: LoginAttemptState, now: Date): boolean {
  return (
    state.verrouilleJusquA !== null &&
    state.verrouilleJusquA.getTime() > now.getTime()
  );
}

/**
 * New state after a failed password check on an unlocked account. Reaching the maximum
 * locks the account for the configured duration; once a lock has expired, counting
 * starts again from zero.
 */
export function registerFailedAttempt(
  state: LoginAttemptState,
  now: Date,
  options: LockoutOptions,
): LoginAttemptState {
  const lockExpired = state.verrouilleJusquA !== null && !isLocked(state, now);
  const attempts = (lockExpired ? 0 : state.tentativesEchec) + 1;
  if (attempts >= options.maxAttempts) {
    return {
      tentativesEchec: attempts,
      verrouilleJusquA: new Date(
        now.getTime() + options.lockDurationMinutes * 60_000,
      ),
    };
  }
  return { tentativesEchec: attempts, verrouilleJusquA: null };
}

export function resetAttempts(): LoginAttemptState {
  return { tentativesEchec: 0, verrouilleJusquA: null };
}
