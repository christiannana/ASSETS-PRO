import { firebaseDownloadUrl } from './firebase-download-url';

describe('firebaseDownloadUrl', () => {
  it('encode le chemin et place le jeton dans l’URL', () => {
    const url = firebaseDownloadUrl(
      'asset-pro.appspot.com',
      'biens/bien-1/photo.jpg',
      'token-1',
    );

    expect(url).toBe(
      'https://firebasestorage.googleapis.com/v0/b/asset-pro.appspot.com/o/biens%2Fbien-1%2Fphoto.jpg?alt=media&token=token-1',
    );
  });
});
