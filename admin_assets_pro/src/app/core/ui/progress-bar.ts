import { Component, computed, input } from '@angular/core';

/** Barre de progression accessible : une valeur de 0 à 100 et un texte pour les lecteurs d'écran. */
@Component({
  selector: 'app-progress-bar',
  template: `
    <span
      class="track"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      [attr.aria-valuenow]="clamped()"
      [attr.aria-label]="label()"
    >
      <span class="fill" [class.complete]="clamped() >= 100" [style.width.%]="clamped()"></span>
    </span>
  `,
  styles: `
    :host {
      display: block;
      min-width: 80px;
    }
    .track {
      display: block;
      height: 8px;
      overflow: hidden;
      border-radius: 4px;
      background: #e4eaf1;
    }
    .fill {
      display: block;
      height: 100%;
      border-radius: 4px;
      background: #0f6cbd;
      transition: width 200ms;
    }
    .fill.complete {
      background: #107c41;
    }
  `,
})
export class ProgressBar {
  /** Pourcentage, de 0 à 100 (borné). */
  readonly value = input.required<number>();
  readonly label = input('Avancement');
  protected readonly clamped = computed(() => {
    const raw = this.value();
    return Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw * 10) / 10)) : 0;
  });
}
