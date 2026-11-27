import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiError, toApiError } from './api-error';
import { blobErrorInterceptor } from './blob-error.interceptor';

describe('blobErrorInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([blobErrorInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('relit le corps JSON d’une erreur reçue en Blob pour retrouver le message et le code', async () => {
    const result = new Promise<ApiError>((resolve) => {
      http.get('/file', { responseType: 'blob' }).subscribe({ error: (error: unknown) => resolve(toApiError(error)) });
    });
    const body = { statusCode: 404, message: 'Document introuvable.', details: { code: 'DOCUMENT_INTROUVABLE' } };
    controller
      .expectOne('/file')
      .flush(new Blob([JSON.stringify(body)], { type: 'application/json' }), { status: 404, statusText: 'Not Found' });

    const error = await result;
    expect(error.status).toBe(404);
    expect(error.message).toBe('Document introuvable.');
    expect(error.code).toBe('DOCUMENT_INTROUVABLE');
  });

  it('garde une erreur illisible telle quelle, avec un message par défaut', async () => {
    const result = new Promise<ApiError>((resolve) => {
      http.get('/file', { responseType: 'blob' }).subscribe({ error: (error: unknown) => resolve(toApiError(error)) });
    });
    controller.expectOne('/file').flush(new Blob(['<html>'], { type: 'text/html' }), { status: 502, statusText: 'Bad Gateway' });

    const error = await result;
    expect(error.status).toBe(502);
    expect(error.message).toBe('Une erreur est survenue.');
  });
});
