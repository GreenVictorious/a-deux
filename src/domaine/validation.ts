import { definition, specDe, type Spec } from './schema.ts';

export type Erreur = { champ: string; message: string };

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const estUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
export const estDate = (v: unknown): v is string => {
  if (typeof v !== 'string' || !DATE.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return d.toISOString().slice(0, 10) === v;
};
export const estUrl = (v: unknown): v is string => typeof v === 'string' && /^https?:\/\/[^\s<>"]{3,2000}$/i.test(v);

const LONGUEURS = { texte: 300, long: 8000 } as const;
const TAILLE_JSON = 20000;

/** Renvoie un message en français, ou null si la valeur convient. Même règles que `valider_valeur` en SQL. */
export function verifierValeur(s: Spec, v: unknown): string | null {
  if (v === null || v === undefined) return s.requis ? 'est obligatoire' : null;
  switch (s.t) {
    case 'texte':
    case 'long':
      if (typeof v !== 'string') return 'doit être un texte';
      if (s.requis && !v.trim()) return 'est obligatoire';
      return v.length > (s.max ?? LONGUEURS[s.t]) ? `dépasse ${s.max ?? LONGUEURS[s.t]} caractères` : null;
    case 'url':
      return estUrl(v) ? null : 'doit être un lien commençant par http:// ou https://';
    case 'couleur':
      return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? null : 'doit être une couleur';
    case 'date':
      return estDate(v) ? null : 'doit être une date AAAA-MM-JJ';
    case 'heure':
      return typeof v === 'string' && HEURE.test(v) ? null : 'doit être une heure HH:MM';
    case 'instant':
      return typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? null : 'doit être une date et une heure';
    case 'bool':
      return typeof v === 'boolean' ? null : 'doit valoir vrai ou faux';
    case 'entier':
    case 'centimes': {
      if (typeof v !== 'number' || !Number.isInteger(v)) return s.t === 'centimes' ? 'doit être un montant en centimes' : 'doit être un nombre entier';
      const max = s.max ?? (s.t === 'centimes' ? 1_000_000_000 : 1_000_000);
      if (s.min !== undefined && v < s.min) return `doit être au moins ${s.min}`;
      return Math.abs(v) > max ? `dépasse ${max}` : null;
    }
    case 'choix':
      return typeof v === 'string' && Object.hasOwn(s.valeurs, v) ? null : `doit être l’une de ces valeurs : ${Object.keys(s.valeurs).join(', ')}`;
    case 'ref':
      return estUuid(v) ? null : 'doit être l’identifiant d’une fiche';
    case 'refs':
      return Array.isArray(v) && v.length <= 200 && v.every(estUuid) ? null : 'doit être une liste d’identifiants';
    case 'liste':
      return Array.isArray(v) && v.length <= (s.max ?? 50) && v.every((x) => typeof x === 'string' && x.length <= 300) ? null : 'doit être une liste de textes';
    case 'carte': {
      if (typeof v !== 'object' || Array.isArray(v)) return 'doit être un ensemble de valeurs';
      const entrees = Object.entries(v as object);
      if (entrees.length > 200) return 'contient trop de valeurs';
      for (const [k, x] of entrees) {
        if (!cleSure(k)) return `contient une clé inattendue (${k})`;
        const m = verifierValeur(s.de, x);
        if (m) return `« ${k} » ${m}`;
      }
      return null;
    }
    case 'json':
      return JSON.stringify(v).length > (s.max ?? TAILLE_JSON) ? 'est trop volumineux' : null;
  }
}
const cleSure = (k: string) => /^[A-Za-z0-9_-]{1,80}$/.test(k);

export function validerChamps(type: string, champs: Record<string, unknown>, creation: boolean): Erreur[] {
  const d = definition(type);
  if (!d) return [{ champ: 'type', message: `Type de fiche inconnu : ${type}` }];
  const erreurs: Erreur[] = [];
  for (const [cle, valeur] of Object.entries(champs)) {
    const s = specDe(type, cle);
    if (!s) { erreurs.push({ champ: cle, message: `Champ inconnu : ${cle}` }); continue; }
    const m = verifierValeur(s, valeur);
    if (m) erreurs.push({ champ: cle, message: `« ${s.l} » ${m}` });
  }
  if (creation) {
    for (const [cle, s] of Object.entries(d.champs)) {
      if (s.requis && (champs[cle] === undefined || champs[cle] === null)) erreurs.push({ champ: cle, message: `« ${s.l} » est obligatoire` });
    }
  }
  return erreurs;
}

/** Retire les champs vides pour ne stocker que ce qui est connu. */
export function nettoyer(champs: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(champs).filter(([, v]) => v !== undefined && v !== null && v !== ''));
}
