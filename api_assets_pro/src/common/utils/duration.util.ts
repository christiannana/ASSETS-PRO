/** `15m`, `7d`, `3600s`, `12h`: the duration formats accepted for JWT lifetimes. */
export const DURATION_PATTERN = /^(\d+)([smhd])$/;

const UNIT_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
};

export function parseDurationToSeconds(value: string): number {
  const match = DURATION_PATTERN.exec(value.trim());
  if (!match) {
    throw new Error(
      `Durée invalide « ${value} » : format attendu <nombre><s|m|h|d>.`,
    );
  }
  const seconds = Number(match[1]) * UNIT_SECONDS[match[2]];
  if (seconds <= 0) {
    throw new Error(`Durée invalide « ${value} » : elle doit être positive.`);
  }
  return seconds;
}
