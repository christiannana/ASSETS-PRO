import {
  Campaign,
  CampaignAgentInput,
  CampaignRole,
  CampaignScopeInput,
} from '../../core/api/models/inventories';
import { fromIsoDate, toIsoDate } from '../../core/ui/date-format';

export const MAX_LIBELLE = 200;
export const MAX_DESCRIPTION = 5000;
export const MAX_SCOPES = 200;
export const MAX_AGENTS = 500;

/** En-tête de la campagne tel que le formulaire le saisit. Les dates sont des dates locales. */
export interface CampaignFormModel {
  libelle: string;
  description: string;
  dateDebut: Date | null;
  dateFin: Date | null;
  responsableId: string;
}

/** Une ligne du périmètre : un site, et au choix une localisation et une zone. `label` sert à l'affichage. */
export interface ScopeLine {
  siteId: string;
  localisationId: string;
  zoneId: string;
  label: string;
}

/** Une affectation : un utilisateur, un rôle de campagne et, au choix, une zone. */
export interface AgentLine {
  userId: string;
  roleCampagne: CampaignRole;
  zoneId: string;
  userLabel: string;
  zoneLabel: string;
}

export function emptyCampaignModel(responsableId = ''): CampaignFormModel {
  return { libelle: '', description: '', dateDebut: null, dateFin: null, responsableId };
}

export function modelFromCampaign(campaign: Campaign): CampaignFormModel {
  return {
    libelle: campaign.libelle,
    description: campaign.description ?? '',
    dateDebut: fromIsoDate(campaign.dateDebut),
    dateFin: fromIsoDate(campaign.dateFin),
    responsableId: campaign.responsable?.id ?? '',
  };
}

export function scopesFromCampaign(campaign: Campaign): ScopeLine[] {
  return campaign.perimetres.map((entry) => ({
    siteId: entry.site.id,
    localisationId: entry.localisation?.id ?? '',
    zoneId: entry.zone?.id ?? '',
    label: [entry.site, entry.localisation, entry.zone]
      .filter((level) => level !== null)
      .map((level) => level.nom)
      .join(' › '),
  }));
}

export function agentsFromCampaign(campaign: Campaign): AgentLine[] {
  return campaign.agents.flatMap((entry) =>
    entry.user
      ? [
          {
            userId: entry.user.id,
            roleCampagne: entry.roleCampagne,
            zoneId: entry.zone?.id ?? '',
            userLabel: `${entry.user.prenom} ${entry.user.nom}`.trim(),
            zoneLabel: entry.zone ? `${entry.zone.code} — ${entry.zone.nom}` : '',
          },
        ]
      : [],
  );
}

export function scopeKey(line: Pick<ScopeLine, 'siteId' | 'localisationId' | 'zoneId'>): string {
  return `${line.siteId}|${line.localisationId}|${line.zoneId}`;
}

/** L'API refuse deux fois la même affectation (même utilisateur, même zone). */
export function agentKey(line: Pick<AgentLine, 'userId' | 'zoneId'>): string {
  return `${line.userId}|${line.zoneId}`;
}

function sameKeys(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  const rightSet = new Set(right);
  return left.every((key) => rightSet.has(key));
}

/** Vrai si l'ensemble des périmètres diffère (l'ordre ne compte pas). */
export function scopesChanged(
  original: readonly ScopeLine[],
  current: readonly ScopeLine[],
): boolean {
  return !sameKeys(original.map(scopeKey), current.map(scopeKey));
}

export function agentsChanged(
  original: readonly AgentLine[],
  current: readonly AgentLine[],
): boolean {
  const key = (line: AgentLine) => `${agentKey(line)}|${line.roleCampagne}`;
  return !sameKeys(original.map(key), current.map(key));
}

export function scopePayload(lines: readonly ScopeLine[]): CampaignScopeInput[] {
  return lines.map((line) => ({
    siteId: line.siteId,
    ...(line.localisationId !== '' ? { localisationId: line.localisationId } : {}),
    ...(line.zoneId !== '' ? { zoneId: line.zoneId } : {}),
  }));
}

export function agentPayload(lines: readonly AgentLine[]): CampaignAgentInput[] {
  return lines.map((line) => ({
    userId: line.userId,
    roleCampagne: line.roleCampagne,
    ...(line.zoneId !== '' ? { zoneId: line.zoneId } : {}),
  }));
}

/** Corps de `POST /campagnes-inventaire` : périmètres et agents partent avec la campagne, en une seule transaction. */
export function createPayload(
  model: CampaignFormModel,
  scopes: readonly ScopeLine[],
  agents: readonly AgentLine[],
): Record<string, unknown> {
  const description = model.description.trim();
  return {
    libelle: model.libelle.trim(),
    ...(description !== '' ? { description } : {}),
    dateDebut: toIsoDate(model.dateDebut),
    dateFin: toIsoDate(model.dateFin),
    responsableId: model.responsableId,
    ...(scopes.length > 0 ? { perimetres: scopePayload(scopes) } : {}),
    ...(agents.length > 0 ? { agents: agentPayload(agents) } : {}),
  };
}

/**
 * Corps de `PATCH /campagnes-inventaire/:id` : la version et les seuls champs modifiés.
 * Retourne null quand rien n'a changé dans l'en-tête (on n'appelle alors pas l'API).
 * Une campagne en cours n'accepte que description, date de fin et responsable : les autres
 * champs sont verrouillés dans le formulaire et ne partent donc jamais.
 */
export function headerPatch(
  original: Campaign,
  model: CampaignFormModel,
): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};
  const libelle = model.libelle.trim();
  if (libelle !== original.libelle) {
    patch['libelle'] = libelle;
  }
  const description = model.description.trim();
  if (description !== (original.description ?? '')) {
    patch['description'] = description === '' ? null : description;
  }
  const dateDebut = toIsoDate(model.dateDebut);
  if (dateDebut !== original.dateDebut) {
    patch['dateDebut'] = dateDebut;
  }
  const dateFin = toIsoDate(model.dateFin);
  if (dateFin !== original.dateFin) {
    patch['dateFin'] = dateFin;
  }
  if (model.responsableId !== (original.responsable?.id ?? '')) {
    patch['responsableId'] = model.responsableId;
  }
  return Object.keys(patch).length === 0 ? null : { version: original.version, ...patch };
}
