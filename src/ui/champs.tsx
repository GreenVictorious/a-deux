/** Les champs du carnet, fabriqués à partir du schéma. Sur une fiche, chacun s'enregistre tout seul. */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { agir, useEtat } from '../donnees/carnet.ts';
import { definition, TYPES, type Spec, type TypeFiche } from '../domaine/schema.ts';
import { lire } from '../domaine/fusion.ts';
import { lireEuros, saisieEuros } from '../domaine/format.ts';
import { nomFiche } from '../domaine/decisions.ts';
import { verifierValeur } from '../domaine/validation.ts';
import { toutes, type FicheBrute } from '../domaine/types.ts';
import { Choisir, cx } from './base.tsx';

type F = { id: string; type: string; data: object };
const enTexte = (s: Spec, v: unknown): string => (v === null || v === undefined ? '' : s.t === 'centimes' ? saisieEuros(v as number) : s.t === 'liste' ? (v as string[]).join(', ') : String(v));
/** Texte saisi → valeur du carnet, ou un message. Vide = inconnu. */
export function lireSaisie(s: Spec, t: string): { v: unknown } | { m: string } {
  const x = t.trim(); if (!x) return s.requis ? { m: 'À compléter' } : { v: null };
  let v: unknown = s.t === 'long' ? t.replace(/\s+$/, '') : x;
  if (s.t === 'centimes') { v = lireEuros(x); if (v === null) return { m: 'Un montant, par exemple 1 250,50' }; }
  if (s.t === 'entier') { const n = Number(x.replace(/[\s\u202f]/g, '')); if (!Number.isInteger(n)) return { m: 'Un nombre entier' }; v = n; }
  if (s.t === 'url' && !/^https?:\/\//i.test(x)) v = `https://${x}`;
  if (s.t === 'liste') v = x.split(',').map((y) => y.trim()).filter(Boolean);
  if (s.t === 'date' && x < '1900') return { m: 'Date incomplète' };
  const m = verifierValeur(s, v); return m ? { m } : { v };
}
export const Etiquette = ({ id, libelle, children, erreur, aide, className }: { id?: string; libelle?: ReactNode; children: ReactNode; erreur?: string | null; aide?: ReactNode; className?: string }) => (
  <div className={cx('champ', erreur && 'en-erreur', className)}>{libelle && <label htmlFor={id}>{libelle}</label>}{children}{erreur ? <p className="erreur" role="alert">{erreur}</p> : aide ? <p className="aide">{aide}</p> : null}</div>
);

/** Champ de texte qui garde ce qu'on tape, et remonte une valeur propre en sortant ou après une pause. */
function Texte({ s, id, valeur, onValeur, onErreur, placeholder, lignes }: { s: Spec; id: string; valeur: unknown; onValeur: (v: unknown, depart: unknown) => void; onErreur: (m: string | null) => void; placeholder?: string; lignes?: number }) {
  const [t, poser] = useState(enTexte(s, valeur)); const actif = useRef(false); const depart = useRef(valeur); const attente = useRef<ReturnType<typeof setTimeout>>(undefined); const dernier = useRef(t); const zone = useRef<HTMLTextAreaElement>(null);
  const envoi = useRef(onValeur); envoi.current = onValeur;
  useEffect(() => { if (!actif.current) { const x = enTexte(s, valeur); poser(x); dernier.current = x; } }, [valeur]); // eslint-disable-line
  useEffect(() => { const z = zone.current; if (z) { z.style.height = 'auto'; z.style.height = `${z.scrollHeight + 2}px`; } }, [t]);
  const valider = (final: boolean) => {
    clearTimeout(attente.current); if (dernier.current === enTexte(s, depart.current)) { onErreur(null); return; }
    const r = lireSaisie(s, dernier.current); if ('m' in r) { if (final) onErreur(r.m); return; }
    onErreur(null); envoi.current(r.v, depart.current ?? null); depart.current = r.v; if (final) { const x = enTexte(s, r.v); poser(x); dernier.current = x; }
  };
  const fin = useRef(valider); fin.current = valider;
  useEffect(() => { const f = () => { if (actif.current) fin.current(false); }; document.addEventListener('visibilitychange', f); addEventListener('pagehide', f); return () => { document.removeEventListener('visibilitychange', f); removeEventListener('pagehide', f); f(); }; }, []);
  const p = {
    id, value: t, placeholder, onFocus: () => { actif.current = true; depart.current = valeur; }, onBlur: () => { valider(true); actif.current = false; },
    onChange: (e: { target: { value: string } }) => { poser(e.target.value); dernier.current = e.target.value; clearTimeout(attente.current); attente.current = setTimeout(() => valider(false), 1500); },
  };
  if (s.t === 'long') return <textarea ref={zone} rows={lignes ?? 2} {...p} />;
  const genre = s.t === 'url' ? { type: 'url', inputMode: 'url' as const } : s.t === 'entier' ? { type: 'text', inputMode: 'numeric' as const } : s.t === 'centimes' ? { type: 'text', inputMode: 'decimal' as const } : /courriel/i.test(s.l) ? { type: 'email' } : /téléphone/i.test(s.l) ? { type: 'tel' } : { type: 'text' };
  const i = <input autoComplete="off" {...genre} {...p} onKeyDown={(e) => { if (e.key === 'Enter' && !(e.currentTarget.form)) e.currentTarget.blur(); }} />;
  return s.t === 'centimes' ? <span className="avec-unite">{i}<span aria-hidden>€</span></span> : i;
}
export function Saisie({ s, id, valeur, onValeur, onErreur = () => undefined, placeholder, filtre, lignes }: { s: Spec; id: string; valeur: unknown; onValeur: (v: unknown, depart?: unknown) => void; onErreur?: (m: string | null) => void; placeholder?: string; filtre?: (f: FicheBrute) => boolean; lignes?: number }) {
  const e = useEtat();
  if (s.t === 'choix') {
    const o = Object.entries(s.valeurs); const court = o.length <= 5 && o.every(([, l]) => l.length < 22) && o.reduce((n, [, l]) => n + l.length, 0) < 64;
    if (court) return <Choisir libelle={s.l} options={o} valeur={valeur as string} onChange={(k) => onValeur(k === valeur && !s.requis ? null : k, valeur)} />;
    return <select id={id} value={(valeur as string) ?? ''} onChange={(x) => onValeur(x.target.value || null, valeur)}>{(!s.requis || !valeur) && <option value="">Non précisé</option>}{o.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
  }
  if (s.t === 'bool') return <button type="button" id={id} role="switch" aria-checked={!!valeur} aria-label={s.l} className="bascule" onClick={() => onValeur(valeur ? null : true, valeur ?? null)}><span /></button>;
  if (s.t === 'date' || s.t === 'heure') return <input id={id} type={s.t === 'date' ? 'date' : 'time'} value={(valeur as string) ?? ''} onChange={(x) => { const r = lireSaisie(s, x.target.value); if ('m' in r) onErreur(r.m); else { onErreur(null); onValeur(r.v, valeur ?? null); } }} />;
  if (s.t === 'couleur') return <input id={id} type="color" value={(valeur as string) ?? '#888888'} onChange={(x) => onValeur(x.target.value, valeur)} />;
  if (s.t === 'ref') {
    const l = (s.vers === '*' ? [] : toutes(e, s.vers as TypeFiche)) as unknown as FicheBrute[];
    return <select id={id} value={(valeur as string) ?? ''} onChange={(x) => onValeur(x.target.value || null, valeur)}><option value="">{placeholder ?? 'Aucun'}</option>{l.filter((f) => f.id === valeur || !filtre || filtre(f)).map((f) => ({ id: f.id, nom: nomFiche(e, f) })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}</select>;
  }
  return <Texte {...{ s, id, valeur, onValeur, onErreur, placeholder, lignes }} />;
}
/** Champ d'une fiche existante : la valeur vue au départ accompagne l'envoi, pour repérer un vrai conflit. */
export function Champ({ f, cle, libelle, aide, placeholder, filtre, apres, lignes, sansLibelle }: { f: F; cle: string; libelle?: ReactNode; aide?: ReactNode; placeholder?: string; filtre?: (f: FicheBrute) => boolean; apres?: (v: unknown) => void; lignes?: number; sansLibelle?: boolean }) {
  const id = useId(); const [m, erreur] = useState<string | null>(null);
  const racine = definition(f.type)?.champs[cle.split('.')[0]]; if (!racine) return null;
  const s = (cle.includes('.') && racine.t === 'carte' ? racine.de : racine) as Spec; const v = lire(f.data as Record<string, unknown>, cle);
  return (
    <Etiquette id={id} libelle={sansLibelle ? undefined : (libelle ?? s.l)} erreur={m} aide={aide ?? s.aide} className={cx(`t-${s.t}`)}>
      <Saisie {...{ s, id, placeholder, filtre, lignes }} valeur={v} onErreur={erreur} onValeur={(n, depart) => { agir([{ action: 'modifier', id: f.id, champs: { [cle]: n }, avant: { [cle]: depart ?? null } }]); apres?.(n); }} />
    </Etiquette>
  );
}
/** Champ d'un formulaire de création. */
export function ChampNeuf<T extends TypeFiche>({ type, cle, valeur, onChange, libelle, aide, placeholder, erreur, filtre, lignes }: { type: T; cle: string; valeur: unknown; onChange: (v: unknown) => void; libelle?: ReactNode; aide?: ReactNode; placeholder?: string; erreur?: string | null; filtre?: (f: FicheBrute) => boolean; lignes?: number }) {
  const id = useId(); const [m, poser] = useState<string | null>(null); const s = (TYPES[type].champs as Record<string, Spec>)[cle]; if (!s) return null;
  return <Etiquette id={id} libelle={<>{libelle ?? s.l}{s.requis && <span className="requis" aria-label="obligatoire"> *</span>}</>} erreur={m ?? erreur} aide={aide ?? s.aide} className={`t-${s.t}`}><Direct {...{ s, id, valeur, onChange, placeholder, filtre, lignes }} onErreur={poser} /></Etiquette>;
}
/** Dans un formulaire, chaque frappe est transmise : rien ne se perd si l'on valide sans quitter le champ. */
function Direct({ s, id, valeur, onChange, placeholder, filtre, onErreur, lignes }: { s: Spec; id: string; valeur: unknown; onChange: (v: unknown) => void; placeholder?: string; filtre?: (f: FicheBrute) => boolean; onErreur: (m: string | null) => void; lignes?: number }) {
  const [t, poser] = useState(enTexte(s, valeur)); const actif = useRef(false);
  useEffect(() => { if (!actif.current) poser(enTexte(s, valeur)); }, [valeur]); // eslint-disable-line
  if (!['texte', 'long', 'url', 'entier', 'centimes', 'liste'].includes(s.t)) return <Saisie {...{ s, id, valeur, filtre, onErreur }} onValeur={(v) => onChange(v)} />;
  const p = { id, value: t, placeholder, onFocus: () => { actif.current = true; }, onBlur: () => { actif.current = false; const r = lireSaisie(s, t); onErreur('m' in r && t.trim() ? r.m : null); if ('v' in r) poser(enTexte(s, r.v)); }, onChange: (e: { target: { value: string } }) => { const x = e.target.value; poser(x); const r = lireSaisie(s, x); onChange('v' in r ? r.v : undefined); } };
  if (s.t === 'long') return <textarea rows={lignes ?? 3} {...p} />;
  const i = <input autoComplete="off" type={s.t === 'url' ? 'url' : 'text'} inputMode={s.t === 'url' ? 'url' : s.t === 'entier' ? 'numeric' : s.t === 'centimes' ? 'decimal' : undefined} {...p} />;
  return s.t === 'centimes' ? <span className="avec-unite">{i}<span aria-hidden>€</span></span> : i;
}
