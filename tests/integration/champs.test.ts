/** Tout ce que l'app sait saisir, la vraie base sait le garder : chaque champ de chaque fiche, avec les mêmes limites des deux côtés. */
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { appliquer, creer, installer, lot } from './aide.ts';
import { TYPES, type Spec } from '../../src/domaine/schema.ts';
import { operationsTaches, proposerTaches } from '../../src/domaine/taches.ts';
import { MODELES } from '../../src/domaine/modeles-taches.ts';
import { validerChamps } from '../../src/domaine/validation.ts';
import { etatVide } from '../../src/domaine/types.ts';

let c: Awaited<ReturnType<typeof installer>>; const poses: Record<string, string> = {}; const types = Object.keys(TYPES) as (keyof typeof TYPES)[];
const champs = (t: string) => Object.entries((TYPES as unknown as Record<string, { champs: Record<string, Spec> }>)[t].champs);
beforeAll(async () => { c = await installer(); });
const LIENS = ['https://www.pinterest.com/pin/99360735500167749/', 'http://a.fr', 'https://www.service-public.gouv.fr/particuliers/vosdroits/F930', `https://exemple.fr/?q=${'a'.repeat(1900)}`, 'HTTPS://Exemple.fr/été?x=1&y=(2)#ancre'];
const valeurs = (s: Spec): unknown[] => {
  switch (s.t) {
    case 'texte': return ['É « à » 1'.slice(0, s.max ?? 300), 'x'.repeat(s.max ?? 300)]; case 'long': return ['Une ligne\nune autre', 'x'.repeat(s.max ?? 8000)]; case 'url': return LIENS; case 'couleur': return ['#A1b2C3']; case 'date': return ['2028-02-29']; case 'heure': return ['23:59']; case 'bool': return [true, false];
    case 'entier': case 'centimes': return [s.min ?? 0, Math.min(s.max ?? 1000, 1000)]; case 'choix': return Object.keys(s.valeurs); case 'liste': return [['un', 'deux']]; case 'json': return [[{ a: 1 }]];
    case 'ref': return s.vers === '*' ? [Object.values(poses)[0]] : poses[s.vers] ? [poses[s.vers]] : []; case 'refs': return poses[s.vers] ? [[poses[s.vers]]] : []; case 'carte': return valeurs(s.de).map((v) => ({ [randomUUID()]: v })); default: return [];
  }
};
describe('chaque champ', () => {
  it('se garde dans la vraie base', async () => {
    // Les fiches qui en citent une autre viennent après elle.
    const reste = [...types]; while (reste.length) {
      const avant = reste.length; for (const t of [...reste]) { const o = champs(t).filter(([, s]) => s.requis).map(([k, s]) => [k, valeurs(s)[0]] as const); if (o.some(([, v]) => v === undefined)) continue; const id = randomUUID(); const [r] = await appliquer(c.laurent, c.espace, lot(creer(t, Object.fromEntries(o), id))); expect(r.statut, `${t} : ${r.message}`).toBe('applique'); poses[t] = id; reste.splice(reste.indexOf(t), 1); }
      if (reste.length === avant) throw new Error(`Sans parent possible : ${reste}`);
    }
    const essais = types.filter((t) => t !== 'projet').flatMap((t) => { const requis = Object.fromEntries(champs(t).filter(([, s]) => s.requis).map(([k, s]) => [k, valeurs(s)[0]])); return champs(t).flatMap(([k, s]) => valeurs(s).map((v) => ({ t, k, v, d: { ...requis, [k]: v } }))); });
    expect(essais.length).toBeGreaterThan(300); const refus: string[] = [];
    for (let i = 0; i < essais.length; i += 40) { const part = essais.slice(i, i + 40); const r = await appliquer(c.laurent, c.espace, ...part.map((x) => lot(creer(x.t, x.d)))); r.forEach((x, n) => { if (x.statut !== 'applique') refus.push(`${part[n].t}.${part[n].k} = ${JSON.stringify(part[n].v).slice(0, 60)} : ${x.message}`); }); }
    expect(refus).toEqual([]);
  });
  it('un lien douteux est refusé des deux côtés', async () => {
    for (const u of ['javascript:alert(1)', 'https://', 'exemple.fr', 'https://a b.fr', 'https://a.fr/<script>', `https://a.fr/${'a'.repeat(2010)}`]) {
      expect(validerChamps('idee', { titre: 'x', source_url: u }, true).length, u).toBeGreaterThan(0); const [r] = await appliquer(c.laurent, c.espace, lot(creer('idee', { titre: 'x', source_url: u }))); expect(r.statut, u).toBe('refuse'); expect(r.message).toMatch(/lien http/);
    }
  });
  it('toutes les étapes proposées s’ajoutent d’un coup, liens officiels compris', async () => {
    const e = etatVide(c.laurent.id); const l = MODELES.map((modele) => ({ modele, serre: false })) as ReturnType<typeof proposerTaches>; const ops = operationsTaches(e, l, randomUUID); expect(ops.filter((o) => (o as { champs: { source_url?: string } }).champs.source_url).length).toBeGreaterThan(0);
    const [r] = await appliquer(c.rebecca, c.espace, lot(...ops)); expect(r.statut, r.message).toBe('applique');
  });
});
