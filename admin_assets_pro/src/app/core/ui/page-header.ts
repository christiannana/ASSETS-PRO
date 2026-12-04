import { Component, input } from '@angular/core';

/** Titre de page (20 px), sous-titre optionnel et zone d'actions à droite. */
@Component({
  selector: 'app-page-header',
  template: `
    <div class="text">
      <h1>{{ title() }}</h1>
      @if (subtitle()) {
        <p>{{ subtitle() }}</p>
      }
    </div>
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      min-height: 32px;
      margin-bottom: 8px;
    }
    .text {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 8px;
      min-width: 0;
    }
    h1 {
      margin: 0;
      font-size: 16px;
      font-weight: 650;
      letter-spacing: -0.02em;
      line-height: 1.1;
    }
    p {
      margin: 0;
      color: #5c6b7a;
      font-size: 12px;
      line-height: 1.1;
    }
    .actions {
      display: flex;
      flex: none;
      align-items: center;
      gap: 8px;
    }
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input('');
}
