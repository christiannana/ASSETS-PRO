import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

/** Toasts : 4 secondes, en bas à droite (plan, §0.2). */
@Injectable({ providedIn: 'root' })
export class Notifier {
  private readonly snack = inject(MatSnackBar);

  success(message: string): void {
    this.snack.open(message, undefined, {
      duration: 4000,
      horizontalPosition: 'end',
      verticalPosition: 'bottom',
    });
  }

  error(message: string): void {
    this.snack.open(message, 'Fermer', {
      duration: 8000,
      horizontalPosition: 'end',
      verticalPosition: 'bottom',
    });
  }
}
