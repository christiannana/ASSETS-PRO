import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, from, switchMap, throwError } from 'rxjs';

/**
 * Une requête `responseType: 'blob'` reçoit aussi ses erreurs sous forme de Blob. On relit ce
 * Blob comme JSON pour que le reste de l'application voie le même corps d'erreur que partout
 * ailleurs (message, `details.code`). À placer après l'intercepteur d'authentification.
 */
export const blobErrorInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || !(error.error instanceof Blob)) {
        return throwError(() => error);
      }
      return from(readJson(error.error)).pipe(
        switchMap((body) =>
          throwError(
            () =>
              new HttpErrorResponse({
                error: body,
                headers: error.headers,
                status: error.status,
                statusText: error.statusText,
                url: error.url ?? undefined,
              }),
          ),
        ),
      );
    }),
  );

async function readJson(blob: Blob): Promise<unknown> {
  try {
    return JSON.parse(await blob.text()) as unknown;
  } catch {
    return null;
  }
}
