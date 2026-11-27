import { TestBed } from '@angular/core/testing';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { FrenchDateAdapter } from './french-date-adapter';

describe('FrenchDateAdapter', () => {
  let adapter: DateAdapter<Date>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: DateAdapter, useClass: FrenchDateAdapter },
        { provide: MAT_DATE_LOCALE, useValue: 'fr-FR' },
      ],
    });
    adapter = TestBed.inject(DateAdapter);
  });

  it('lit jj/mm/aaaa comme jour puis mois', () => {
    const date = adapter.parse('15/03/2026', null);
    expect(date).not.toBeNull();
    expect(adapter.isValid(date as Date)).toBe(true);
    expect([date?.getFullYear(), date?.getMonth(), date?.getDate()]).toEqual([2026, 2, 15]);
  });

  it('accepte les séparateurs - et . ainsi que le format ISO', () => {
    expect((adapter.parse('05-04-2026', null) as Date).getMonth()).toBe(3);
    expect((adapter.parse('05.04.2026', null) as Date).getDate()).toBe(5);
    expect((adapter.parse('2026-04-05', null) as Date).getDate()).toBe(5);
  });

  it('refuse un jour inexistant ou un format américain', () => {
    expect(adapter.isValid(adapter.parse('31/02/2026', null) as Date)).toBe(false);
    expect(adapter.isValid(adapter.parse('03/15/2026', null) as Date)).toBe(false);
    expect(adapter.isValid(adapter.parse('n’importe quoi', null) as Date)).toBe(false);
  });

  it('renvoie null pour une saisie vide', () => {
    expect(adapter.parse('  ', null)).toBeNull();
  });
});
