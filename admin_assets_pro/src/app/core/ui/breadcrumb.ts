import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';

export interface Crumb {
  label: string;
  url: string;
  /** Faux pour un regroupement sans page propre (« Référentiels »). */
  link: boolean;
}

/** Construit le fil d'Ariane depuis `data.breadcrumb` des routes actives. */
export function buildCrumbs(root: ActivatedRouteSnapshot): Crumb[] {
  const crumbs: Crumb[] = [];
  let url = '';
  let node: ActivatedRouteSnapshot | null = root;
  let hidden = false;
  while (node) {
    if (node.data['breadcrumbHidden'] === true) {
      hidden = true;
    }
    const segment = node.url.map((part) => part.path).join('/');
    if (segment) {
      url += `/${segment}`;
    }
    const label: unknown = node.data['breadcrumb'];
    // Une route enfant sans chemin hérite des données de son parent : on ne répète pas la même page.
    const sameAsPrevious = crumbs.length > 0 && crumbs[crumbs.length - 1].url === (url || '/');
    if (typeof label === 'string' && label.length > 0 && !sameAsPrevious) {
      crumbs.push({ label, url: url || '/', link: node.data['breadcrumbLink'] !== false });
    }
    node = node.firstChild;
  }
  if (hidden) {
    return [];
  }
  // L'accueil seul n'a pas besoin de fil d'Ariane.
  if (crumbs.length === 1 && crumbs[0].url === '/') {
    return [];
  }
  const withoutHome = crumbs.filter((crumb) => crumb.url !== '/');
  return withoutHome.length > 0 ? [{ label: 'Accueil', url: '/', link: true }, ...withoutHome] : [];
}

@Component({
  selector: 'app-breadcrumb',
  imports: [RouterLink],
  template: `
    @if (crumbs().length > 0) {
      <nav aria-label="Fil d'Ariane">
        <ol>
          @for (crumb of crumbs(); track crumb.url; let last = $last) {
            <li>
              @if (last) {
                <span aria-current="page">{{ crumb.label }}</span>
              } @else if (!crumb.link) {
                <span>{{ crumb.label }}</span>
              } @else {
                <a [routerLink]="crumb.url">{{ crumb.label }}</a>
              }
            </li>
          }
        </ol>
      </nav>
    }
  `,
  styles: `
    nav {
      margin-bottom: 4px;
      font-size: 12px;
    }
    ol {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
      color: #5c6b7a;
    }
    li + li::before {
      content: '›';
      margin-right: 4px;
    }
    a {
      color: #0f6cbd;
      text-decoration: none;
    }
    a:hover {
      text-decoration: underline;
    }
  `,
})
export class Breadcrumb {
  private readonly router = inject(Router);

  protected readonly crumbs = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => buildCrumbs(this.router.routerState.snapshot.root)),
    ),
    { initialValue: buildCrumbs(this.router.routerState.snapshot.root) },
  );
}
