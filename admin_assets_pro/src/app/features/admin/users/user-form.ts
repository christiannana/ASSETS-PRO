import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { email, form, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../core/api/api-client';
import { toApiError } from '../../../core/api/api-error';
import { User } from '../../../core/api/models/admin';
import { DrawerForm } from '../../../core/ui/drawer-form';
import { MultiSelectField, Option, SelectField, TextField } from '../../../core/ui/form-fields';
import { passwordPolicyError } from '../../auth/password-policy';
import { blankToNull, injectDrawer, requiredText } from '../../referentials/shared/form-utils';
import { lookupOptions } from '../../referentials/shared/lookup-options';

/** Mêmes éléments, quel que soit l'ordre : évite un `PUT` inutile. */
export function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && [...left].sort().join() === [...right].sort().join();
}

/**
 * Création et modification d'un utilisateur. À la modification, les rôles et les sites sont
 * des remplacements complets : le formulaire part de l'état courant et n'appelle `PUT`
 * que pour la partie qui a changé.
 */
@Component({
  selector: 'app-user-form',
  imports: [DrawerForm, TextField, SelectField, MultiSelectField],
  template: `
    <app-drawer-form
      [title]="ctx.item ? 'Modifier ' + ctx.item.prenom + ' ' + ctx.item.nom : 'Nouvel utilisateur'"
      [valid]="userForm().valid() && ready()"
      [saving]="ctx.saving()"
      [error]="ctx.error()"
      (save)="save()"
      (cancel)="ctx.cancel()"
    >
      @if (loadError(); as message) {
        <p class="problem" role="alert">{{ message }}</p>
      }
      <div class="pair">
        <app-text-field [field]="userForm.prenom" label="Prénom" />
        <app-text-field [field]="userForm.nom" label="Nom" />
      </div>
      <app-text-field [field]="userForm.email" label="E-mail" type="email" hint="Sert d’identifiant de connexion." />
      <div class="pair">
        <app-text-field [field]="userForm.matricule" label="Matricule" hint="Facultatif." />
        <app-text-field [field]="userForm.telephone" label="Téléphone" inputmode="tel" hint="Facultatif." />
      </div>
      <app-select-field
        [field]="userForm.serviceId"
        label="Service"
        [options]="services()"
        emptyLabel="Aucun service"
        hint="Facultatif."
      />
      @if (creating) {
        <app-text-field
          [field]="userForm.motDePasse"
          label="Mot de passe initial"
          type="password"
          [revealable]="true"
          hint="10 caractères au moins, avec majuscule, minuscule, chiffre et symbole. Un changement sera demandé à la première connexion."
        />
      }
      <app-multi-select-field
        [(value)]="roleIds"
        label="Rôles"
        [options]="roleChoices()"
        hint="Sans rôle, l’utilisateur ne peut rien faire."
      />
      <app-multi-select-field
        [(value)]="siteIds"
        label="Sites"
        [options]="siteChoices()"
        hint="Un utilisateur qui n’est pas administrateur et n’a aucun site ne voit aucun lieu."
      />
    </app-drawer-form>
  `,
  styles: `
    .pair {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .problem {
      margin: 0;
      color: #a52640;
      font-size: 13px;
    }
  `,
})
export class UserForm {
  private readonly api = inject(ApiClient);
  protected readonly ctx = injectDrawer<User>();
  private readonly item = this.ctx.item;
  protected readonly creating = this.item === null;

  /** Le détail porte les sites ; la liste ne les contient pas. */
  private readonly detail = resource({
    params: () => this.item?.id,
    loader: ({ params }) => firstValueFrom(this.api.get<User>(`/users/${params}`)),
  });
  protected readonly ready = computed(() => this.creating || (this.detail.hasValue() && !this.detail.error()));
  protected readonly loadError = computed(() => {
    const error: unknown = this.detail.error();
    return error ? toApiError(error).message : null;
  });

  protected readonly model = signal({
    prenom: this.item?.prenom ?? '',
    nom: this.item?.nom ?? '',
    email: this.item?.email ?? '',
    matricule: this.item?.matricule ?? '',
    telephone: this.item?.telephone ?? '',
    serviceId: this.item?.serviceId ?? '',
    motDePasse: '',
  });

  protected readonly userForm = form(this.model, (path) => {
    requiredText(path.prenom, 'Le prénom est requis.');
    requiredText(path.nom, 'Le nom est requis.');
    required(path.email, { message: 'L’e-mail est requis.' });
    email(path.email, { message: 'Adresse e-mail invalide.' });
    if (this.creating) {
      validate(path.motDePasse, ({ value }) => {
        const problem = passwordPolicyError(value());
        return problem ? { kind: 'password', message: problem } : null;
      });
    }
  });

  protected readonly roleIds = signal<string[]>(this.item?.roles.map((role) => role.id) ?? []);
  protected readonly siteIds = linkedSignal<string[]>(
    () => (this.detail.value()?.sites ?? []).map((site) => site.id),
  );

  protected readonly services = lookupOptions('services', () => this.item?.serviceId);
  private readonly allRoles = lookupOptions('roles', () => undefined);
  private readonly allSites = lookupOptions('sites', () => undefined);

  /** Les rôles et sites déjà attribués restent proposés, même au-delà des 100 premiers. */
  protected readonly roleChoices = computed(() =>
    this.withCurrent(
      this.allRoles(),
      (this.item?.roles ?? []).map((role) => ({ value: role.id, label: `${role.code} — ${role.libelle}` })),
    ),
  );
  protected readonly siteChoices = computed(() =>
    this.withCurrent(
      this.allSites(),
      (this.detail.value()?.sites ?? []).map((site) => ({ value: site.id, label: `${site.code} — ${site.nom}` })),
    ),
  );

  private withCurrent(options: Option[], current: Option[]): Option[] {
    return [...options, ...current.filter((one) => !options.some((option) => option.value === one.value))];
  }

  protected save(): void {
    const value = this.model();
    const identity = {
      prenom: value.prenom.trim(),
      nom: value.nom.trim(),
      email: value.email.trim(),
      matricule: blankToNull(value.matricule),
      telephone: blankToNull(value.telephone),
      serviceId: value.serviceId === '' ? null : value.serviceId,
    };
    const current = this.item;
    if (current === null) {
      this.ctx.submit({
        ...identity,
        motDePasse: value.motDePasse,
        roleIds: this.roleIds(),
        siteIds: this.siteIds(),
      });
      return;
    }
    const identityChanged =
      identity.prenom !== current.prenom ||
      identity.nom !== current.nom ||
      identity.email !== current.email ||
      identity.matricule !== current.matricule ||
      identity.telephone !== current.telephone ||
      identity.serviceId !== current.serviceId;
    const rolesChanged = !sameIds(
      this.roleIds(),
      current.roles.map((role) => role.id),
    );
    const sitesChanged = !sameIds(
      this.siteIds(),
      (this.detail.value()?.sites ?? []).map((site) => site.id),
    );
    const base = `/users/${current.id}`;
    this.ctx.run(async () => {
      if (identityChanged) {
        await firstValueFrom(this.api.patch(base, identity));
      }
      if (rolesChanged) {
        await firstValueFrom(this.api.put(`${base}/roles`, { roleIds: this.roleIds() }));
      }
      if (sitesChanged) {
        await firstValueFrom(this.api.put(`${base}/sites`, { siteIds: this.siteIds() }));
      }
    }, 'Utilisateur enregistré');
  }
}
