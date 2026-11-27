export function passwordPolicyError(value: string): string | null {
  const length = [...value].length;
  if (length < 10) {
    return 'Au moins 10 caractères.';
  }
  if (length > 128) {
    return '128 caractères au maximum.';
  }
  if (!/\p{Lu}/u.test(value)) {
    return 'Une majuscule est requise.';
  }
  if (!/\p{Ll}/u.test(value)) {
    return 'Une minuscule est requise.';
  }
  if (!/\p{Nd}/u.test(value)) {
    return 'Un chiffre est requis.';
  }
  if (!/[^\p{L}\p{N}\s]/u.test(value)) {
    return 'Un symbole est requis.';
  }
  return null;
}
