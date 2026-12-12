import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiBase } from './api-base';
import { QueryValue, toHttpParams } from './http-params';

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly prefix = apiBase;

  get<T>(path: string, query?: Record<string, QueryValue>): Observable<T> {
    return this.http.get<T>(this.url(path), { params: toHttpParams(query) });
  }

  post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>(this.url(path), body);
  }

  patch<T>(path: string, body: unknown): Observable<T> {
    return this.http.patch<T>(this.url(path), body);
  }

  put<T>(path: string, body: unknown): Observable<T> {
    return this.http.put<T>(this.url(path), body);
  }

  delete<T>(path: string, query?: Record<string, QueryValue>): Observable<T> {
    return this.http.delete<T>(this.url(path), { params: toHttpParams(query) });
  }

  /** Fichier binaire (image du code-barres, document, export Excel). */
  getBlob(path: string, query?: Record<string, QueryValue>): Observable<Blob> {
    return this.http.get(this.url(path), { params: toHttpParams(query), responseType: 'blob' });
  }

  /** Fichier binaire produit à partir d'un corps JSON (planche d'étiquettes). */
  postBlob(path: string, body: unknown): Observable<Blob> {
    return this.http.post(this.url(path), body, { responseType: 'blob' });
  }

  /** Envoi `multipart/form-data` : le navigateur fixe lui-même l'en-tête et sa frontière. */
  postForm<T>(path: string, body: FormData): Observable<T> {
    return this.http.post<T>(this.url(path), body);
  }

  private url(path: string): string {
    return `${this.prefix}${path.startsWith('/') ? path : `/${path}`}`;
  }
}
