/** True when the asset already appears in the ancestor chain of the chosen parent. */
export function parentChainContains(
  ancestorIds: readonly string[],
  assetId: string,
): boolean {
  return ancestorIds.includes(assetId);
}
