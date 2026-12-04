import { ActivatedRouteSnapshot } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { buildCrumbs } from './breadcrumb';

interface FakeNode {
  path: string;
  data: Record<string, unknown>;
  child?: FakeNode;
}

function snapshot(node: FakeNode): ActivatedRouteSnapshot {
  return {
    url: node.path ? [{ path: node.path }] : [],
    data: node.data,
    firstChild: node.child ? snapshot(node.child) : null,
  } as unknown as ActivatedRouteSnapshot;
}

describe('buildCrumbs', () => {
  it("ne répète pas la page quand l'enfant sans chemin hérite du fil d'Ariane de son parent", () => {
    const root = snapshot({
      path: '',
      data: {},
      child: {
        path: 'biens',
        data: { breadcrumb: 'Gestion des Biens' },
        child: { path: '', data: { breadcrumb: 'Biens' } },
      },
    });

    expect(buildCrumbs(root).map((crumb) => crumb.label)).toEqual(['Accueil', 'Biens']);
  });

  it('masque le fil d’Ariane de la liste des biens', () => {
    const root = snapshot({
      path: '',
      data: {},
      child: {
        path: 'biens',
        data: { breadcrumb: 'Gestion des Biens' },
        child: { path: '', data: { breadcrumbHidden: true } },
      },
    });

    expect(buildCrumbs(root)).toEqual([]);
  });

  it("construit le chemin d'une page profonde", () => {
    const root = snapshot({
      path: '',
      data: {},
      child: {
        path: 'biens',
        data: { breadcrumb: 'Gestion des Biens' },
        child: {
          path: 'b1',
          data: { breadcrumb: 'Fiche du bien' },
          child: { path: 'modifier', data: { breadcrumb: 'Modifier' } },
        },
      },
    });

    expect(buildCrumbs(root).map((crumb) => crumb.url)).toEqual([
      '/',
      '/biens',
      '/biens/b1',
      '/biens/b1/modifier',
    ]);
  });
});
