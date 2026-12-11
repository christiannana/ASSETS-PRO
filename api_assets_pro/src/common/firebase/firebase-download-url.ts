/** Long-lived Firebase download URL. The token is the secret; the bucket stays closed. */
export function firebaseDownloadUrl(
  bucket: string,
  objectPath: string,
  token: string,
): string {
  return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(objectPath)}?alt=media&token=${token}`;
}
