/** Sauvegarde complète et restauration. Rien n'est jamais effacé par une restauration. */
import { TYPES, type Spec } from './schema.ts';
import { projet, type Avis, type Etat, type FicheBrute, type Membre, type Operation } from './types.ts';

export type Sauvegarde = { format: 'a-deux'; version: 1; le: string; espace: string; membres: Membre[]; fiches: FicheBrute[]; avis: Avis[] };
export const sauvegarder = (e: Etat): Sauvegarde => ({ format: 'a-deux', version: 1, le: new Date().toISOString(), espace: e.espace.id, membres: e.membres, fiches: [...e.fiches.values()].filter((f) => !f.supprime_le), avis: e.avis.filter((a) => !a.supprime_le) });
export function lireSauvegarde(x: unknown): Sauvegarde | null {
  const s = x as Sauvegarde; if (!s || s.format !== 'a-deux' || s.version !== 1 || !Array.isArray(s.fiches)) return null;
  return { ...s, fiches: s.fiches.filter((f) => f && typeof f.id === 'string' && f.type in TYPES && typeof f.data === 'object') };
}
const spec = (type: string) => TYPES[type as keyof typeof TYPES].champs as Record<string, Spec>;
const porteRef = (s: Spec) => s.t === 'ref' || s.t === 'refs' || (s.t === 'carte' && (s.de.t === 'ref' || s.de.t === 'refs'));
const egal = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export type PlanRestauration = { lots: Operation[][]; recreees: number; remises: number; retablies: number; identiques: number; fichiers: { chemin: string; vers: string }[] };

/**
 * `manquantes` : ne recrée que ce qui a disparu. `retour` : rétablit aussi les anciennes valeurs des fiches encore là.
 * Les fiches ajoutées depuis restent en place dans les deux cas.
 */
export function planifierRestauration(e: Etat, s: Sauvegarde, mode: 'manquantes' | 'retour'): PlanRestauration {
  const r: PlanRestauration = { lots: [], recreees: 0, remises: 0, retablies: 0, identiques: 0, fichiers: [] };
  const socle: Operation[] = []; const liens: Operation[] = []; const presentes = new Set([...e.fiches.values()].map((f) => f.id)); const prevues = new Set([...presentes, ...s.fiches.map((f) => f.id)]);
  const chemin = (c: string) => `${e.espace.id}/${c.split('/').pop()}`; const p = projet(e);
  // Les fiches citées comme obligatoires passent d'abord : un paiement a besoin de sa dépense.
  const rang = (t: string): number => { const d = Object.values(spec(t)).filter((c) => c.requis && c.t === 'ref').map((c) => (c as { vers: string }).vers); return d.length ? 1 + Math.max(...d.map(rang)) : 0; };
  for (const f of [...s.fiches].sort((a, b) => rang(a.type) - rang(b.type))) {
    const champs = spec(f.type); const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(f.data)) { const c = champs[k]; if (!c || v === null) continue; data[k] = f.type === 'document' && k === 'chemin' ? chemin(String(v)) : c.t === 'refs' ? (v as string[]).filter((x) => prevues.has(x)) : c.t === 'ref' && !prevues.has(String(v)) ? undefined : v; if (data[k] === undefined) delete data[k]; }
    if (f.type === 'document' && typeof f.data.chemin === 'string') r.fichiers.push({ chemin: f.data.chemin, vers: chemin(f.data.chemin) });
    const ici = f.type === 'projet' && p ? (p as unknown as FicheBrute) : e.fiches.get(f.id);
    if (ici && !ici.supprime_le) {
      const change = Object.keys({ ...champs }).filter((k) => !egal(ici.data[k], data[k]) && !(f.type === 'document' && k === 'chemin'));
      if (!change.length || mode === 'manquantes') { r.identiques++; continue; }
      liens.push({ action: 'modifier', id: ici.id, champs: Object.fromEntries(change.map((k) => [k, data[k] ?? null])), base: ici.version }); r.retablies++; continue;
    }
    if (ici) {
      socle.push({ action: 'restaurer', id: f.id }); r.remises++; const change = Object.keys(champs).filter((k) => !egal(ici.data[k], data[k]));
      if (change.length) liens.push({ action: 'modifier', id: f.id, champs: Object.fromEntries(change.map((k) => [k, data[k] ?? null])) }); continue;
    }
    const tot = Object.fromEntries(Object.entries(data).filter(([k]) => !porteRef(champs[k]) || champs[k].requis)); const tard = Object.fromEntries(Object.entries(data).filter(([k]) => porteRef(champs[k]) && !champs[k].requis));
    socle.push({ action: 'creer', type: f.type, id: f.id, champs: tot }); r.recreees++; if (Object.keys(tard).length) liens.push({ action: 'modifier', id: f.id, champs: tard });
  }
  const tout = [...socle, ...liens]; for (let i = 0; i < tout.length; i += 400) r.lots.push(tout.slice(i, i + 400));
  return r;
}
