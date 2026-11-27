import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  template: `
    <section>
      <h1>Page introuvable</h1>
      <p>L'adresse demandée n'existe pas ou n'est pas encore disponible.</p>
      <a routerLink="/">Retour à l'accueil</a>
    </section>
  `,
  styleUrl: './forbidden-page.css',
})
export class NotFoundPage {}
