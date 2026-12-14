import { Component, input } from '@angular/core';
import { MatChip } from '@angular/material/chips';
import { Tone } from './labels';

@Component({
  selector: 'app-status-tag',
  imports: [MatChip],
  template: `<mat-chip [class]="'tone-' + tone()" disableRipple><span>{{ label() }}</span></mat-chip>`,
  styles: `
    :host {
      display: block;
      max-width: 100%;
      min-width: 0;
    }
    mat-chip {
      --mat-chip-container-height: auto;
      --mat-chip-label-text-size: 12px;
      --mat-chip-label-text-weight: 600;
      --mat-chip-outline-width: 0;
      --mat-chip-with-avatar-avatar-size: 0;
      max-width: 100%;
      height: auto;
      pointer-events: none;
    }
    span {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-height: 1.3;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    :host ::ng-deep .mat-mdc-chip-action-label {
      white-space: normal;
    }
    .tone-primary {
      --mat-chip-elevated-container-color: #e8f3fc;
      --mat-chip-label-text-color: #0a457a;
    }
    .tone-success {
      --mat-chip-elevated-container-color: #e3f4ec;
      --mat-chip-label-text-color: #0f7b4c;
    }
    .tone-warning {
      --mat-chip-elevated-container-color: #fdf0dc;
      --mat-chip-label-text-color: #8a5200;
    }
    .tone-danger {
      --mat-chip-elevated-container-color: #fbe6ea;
      --mat-chip-label-text-color: #a52640;
    }
    .tone-neutral {
      --mat-chip-elevated-container-color: #eceff3;
      --mat-chip-label-text-color: #46535f;
    }
    .tone-strong {
      --mat-chip-elevated-container-color: #0a457a;
      --mat-chip-label-text-color: #ffffff;
    }
  `,
})
export class StatusTag {
  readonly label = input.required<string>();
  readonly tone = input.required<Tone>();
}
