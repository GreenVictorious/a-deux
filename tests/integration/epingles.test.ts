/** Les épingles : vraie base pour les droits, Pinterest simulé (aucun appel réel). */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installer, URL_SB, CLE } from './aide.ts';

let c: Awaited<ReturnType<typeof installer>>; let servir: (r: Request) => Promise<Response>; const vrai = globalThis.fetch; const appels: string[] = []; let pinterest: (u: URL) => Response = () => new Response('', { status: 500 });
const lire = async (jeton: string | null, corps: object) => { const r = await servir(new Request(`${URL_SB}/functions/v1/api/v1/epingles`, { method: 'POST', headers: { 'content-type': 'application/json', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify(corps) })); return { statut: r.status, corps: await r.json() as any }; };
const vers = (u: string) => new Response(null, { status: 302, headers: { location: u } }); const PIN = 'https://www.pinterest.com/pin/99360735500167749/';
const fiche = () => Response.json({ type: 'rich', title: 'Table aux bougies', thumbnail_url: 'https://i.pinimg.com/236x/a/b/c.jpg', thumbnail_width: 236, thumbnail_height: 354 });
beforeAll(async () => {
  c = await installer(); const env: Record<string, string> = { SUPABASE_URL: URL_SB, SUPABASE_ANON_KEY: CLE, URL_APP: 'http://127.0.0.1:4173' };
  (globalThis as any).Deno = { env: { get: (k: string) => env[k] }, serve: (h: typeof servir) => { servir = h; } };
  globalThis.fetch = (async (u: string | URL | Request, o?: RequestInit) => { const a = String(u instanceof Request ? u.url : u); if (a.startsWith(URL_SB)) return vrai(u, o); appels.push(a); return pinterest(new URL(a)); }) as typeof fetch;
  await import('../../serveur/api.ts');
});
afterAll(() => { globalThis.fetch = vrai; }); beforeEach(() => { appels.length = 0; });

describe('Épingles Pinterest', () => {
  it('suit un lien court jusqu’à l’épingle, sans garder qui l’a partagée', async () => {
    pinterest = (u) => (u.hostname === 'pin.it' ? vers('https://api.pinterest.com/url_shortener/3AbCd9/redirect/') : u.hostname === 'api.pinterest.com' ? vers('https://www.pinterest.com/pin/99360735500167749/sent/?invite_code=secret&sender=42') : fiche());
    const r = await lire(c.laurent.jeton, { espace: c.espace, liens: ['https://pin.it/3AbCd9'] });
    expect(r.corps.epingles).toEqual([{ id: '99360735500167749', url: PIN, titre: 'Table aux bougies', vignette: 'https://i.pinimg.com/236x/a/b/c.jpg', largeur: 236, hauteur: 354 }]); expect(appels.join()).not.toMatch(/secret|sender/);
  });
  it('reconnaît un tableau derrière un lien court', async () => {
    pinterest = (u) => (u.hostname === 'pin.it' ? vers('https://api.pinterest.com/url_shortener/5BxRb4Zv4/redirect/') : vers('https://www.pinterest.it/une-personne/mariage-de-noel/?invite_code=secret'));
    expect((await lire(c.laurent.jeton, { espace: c.espace, liens: ['https://pin.it/5BxRb4Zv4'] })).corps.epingles).toEqual([{ tableau: 'mariage de noel', url: 'https://www.pinterest.com/une-personne/mariage-de-noel/' }]); expect(appels).toHaveLength(2);
  });
  it('ne suit jamais un lien hors de chez Pinterest, ni une boucle', async () => {
    pinterest = () => vers('https://interne.exemple/secret'); expect((await lire(c.laurent.jeton, { espace: c.espace, liens: ['https://pin.it/3AbCd9'] })).corps.epingles[0]).toHaveProperty('erreur'); expect(appels).toEqual(['https://pin.it/3AbCd9']);
    appels.length = 0; pinterest = () => vers('https://pin.it/3AbCd9'); expect((await lire(c.laurent.jeton, { espace: c.espace, liens: ['https://pin.it/3AbCd9'] })).corps.epingles[0]).toHaveProperty('erreur'); expect(appels.length).toBeLessThanOrEqual(5);
    appels.length = 0; const r = await lire(c.laurent.jeton, { espace: c.espace, liens: ['http://169.254.169.254/latest', 'https://exemple.fr/pin/99360735500167749/', 42] }); expect(r.corps.epingles).toHaveLength(3); expect(r.corps.epingles.every((x: any) => x.erreur)).toBe(true); expect(appels).toEqual([]);
  });
  it('garde le lien quand Pinterest refuse, et le dit quand l’épingle a disparu', async () => {
    pinterest = () => new Response('non', { status: 403 }); expect((await lire(c.rebecca.jeton, { espace: c.espace, liens: [PIN] })).corps.epingles).toEqual([{ id: '99360735500167749', url: PIN }]);
    pinterest = () => new Response('<html>', { status: 200 }); expect((await lire(c.rebecca.jeton, { espace: c.espace, liens: [PIN] })).corps.epingles).toEqual([{ id: '99360735500167749', url: PIN }]);
    pinterest = () => Response.json({ error: 'Url was not found: x' }, { status: 400 }); expect((await lire(c.rebecca.jeton, { espace: c.espace, liens: [PIN] })).corps.epingles[0]).toMatchObject({ definitif: true });
  });
  it('n’appelle Pinterest pour personne d’autre que vous deux', async () => {
    expect((await lire(null, { espace: c.espace, liens: [PIN] })).statut).toBe(401); expect((await lire(c.tiers.jeton, { espace: c.espace, liens: [PIN] })).statut).toBe(403); expect(appels).toEqual([]);
  });
});
