/** La recherche web : vraie base pour les droits et le plafond, fournisseur simulé (aucune clé, aucun appel réel). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { installer, URL_SB, CLE } from './aide.ts';

let c: Awaited<ReturnType<typeof installer>>; let servir: (r: Request) => Promise<Response>;
const env: Record<string, string | undefined> = {}; const vrai = globalThis.fetch; let fournisseur: () => Response = () => Response.json({ results: [] }); const recus: { url: string; corps: any; cle: string }[] = [];
const chercher = async (jeton: string | null, corps: object) => { const r = await servir(new Request(`${URL_SB}/functions/v1/api/v1/recherche`, { method: 'POST', headers: { 'content-type': 'application/json', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify(corps) })); return { statut: r.status, corps: await r.json() as any }; };
beforeAll(async () => {
  c = await installer(); Object.assign(env, { SUPABASE_URL: URL_SB, SUPABASE_ANON_KEY: CLE, URL_APP: 'http://127.0.0.1:4173' });
  (globalThis as any).Deno = { env: { get: (k: string) => env[k] }, serve: (h: typeof servir) => { servir = h; } };
  globalThis.fetch = (async (u: string | URL | Request, o?: RequestInit) => { if (!String(u instanceof Request ? u.url : u).includes('recherche.test')) return vrai(u, o); recus.push({ url: String(u), corps: JSON.parse(String(o!.body)), cle: new Headers(o!.headers).get('authorization') ?? '' }); return fournisseur(); }) as typeof fetch;
  await import('../../serveur/api.ts');
});
afterAll(() => { globalThis.fetch = vrai; });

describe('Recherche de prestataires', () => {
  it('sans clé, propose le mode manuel et n’appelle personne', async () => { const r = await chercher(c.laurent.jeton, { espace: c.espace, requete: 'lieu mariage Yvelines' }); expect(r.corps.mode).toBe('manuel'); expect(recus).toHaveLength(0); });
  it('avec une clé, renvoie des résultats sourcés sans jamais exposer la clé', async () => {
    Object.assign(env, { TAVILY_API_KEY: 'cle-de-test', TAVILY_URL: 'https://recherche.test', RECHERCHES_PAR_MOIS: '2' });
    fournisseur = () => Response.json({ results: [{ title: 'Un domaine', url: 'https://www.exemple.fr/lieu', content: 'Texte\n long' }, { title: 'Piège', url: 'javascript:alert(1)', content: '' }] });
    const r = await chercher(c.laurent.jeton, { espace: c.espace, requete: 'lieu mariage Yvelines' }); expect(r.corps).toMatchObject({ mode: 'web', fournisseur: 'Tavily', usage: { nombre: 1, plafond: 2 } }); expect(r.corps.resultats).toEqual([{ titre: 'Un domaine', url: 'https://www.exemple.fr/lieu', extrait: 'Texte long', site: 'exemple.fr' }]); expect(JSON.stringify(r.corps)).not.toContain('cle-de-test'); expect(recus[0].corps.search_depth).toBe('basic');
  });
  it('explique un quota ou une panne du fournisseur', async () => { fournisseur = () => new Response('{}', { status: 432 }); const r = await chercher(c.rebecca.jeton, { espace: c.espace, requete: 'traiteur Versailles' }); expect(r.statut).toBe(429); expect(JSON.stringify(r.corps)).toMatch(/quota/); });
  it('s’arrête au plafond du mois, avant tout appel payant', async () => { const n = recus.length; const r = await chercher(c.laurent.jeton, { espace: c.espace, requete: 'photographe' }); expect(r.statut).toBeGreaterThanOrEqual(400); expect(JSON.stringify(r.corps)).toMatch(/plafond/i); expect(recus).toHaveLength(n); });
  it('refuse un tiers et une demande sans connexion', async () => { const n = recus.length; expect((await chercher(c.tiers.jeton, { espace: c.espace, requete: 'photographe' })).statut).toBeGreaterThanOrEqual(400); expect((await chercher(null, { espace: c.espace, requete: 'photographe' })).statut).toBe(401); expect(recus).toHaveLength(n); });
});
