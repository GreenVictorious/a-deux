/** Prépare un Supabase local vide avec deux comptes réels et un tiers. Refuse de tourner ailleurs qu'en local. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const lignes = Object.fromEntries(readFileSync('.env.local', 'utf8').split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
export const URL_SB = lignes.VITE_SUPABASE_URL; export const CLE = lignes.VITE_SUPABASE_CLE; const SECRET = lignes.TEST_SECRET;
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(URL_SB)) throw new Error('Ces tests effacent la base : ils ne tournent que sur un Supabase local.');
export const API = `${URL_SB}/functions/v1/api/v1`; export const MCP = `${URL_SB}/functions/v1/mcp`;
export const APP = 'http://127.0.0.1:4173';
export const MDP = 'un mot de passe de test';

export const sql = (q: string) => execFileSync('docker', ['exec', '-i', 'supabase_db_a-deux', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', '-c', q], { encoding: 'utf8' }).trim();
export const vider = () => sql('set client_min_messages = error; truncate public.espaces cascade; delete from auth.users; delete from auth.oauth_clients;');
const client = () => createClient(URL_SB, CLE, { auth: { persistSession: false, autoRefreshToken: false } });

export type Compte = { sb: SupabaseClient; id: string; email: string; jeton: string };
export async function connecter(email: string, mdp = MDP): Promise<Compte> {
  const sb = client(); const { data, error } = await sb.auth.signInWithPassword({ email, password: mdp });
  if (error) throw error;
  return { sb, id: data.user.id, email, jeton: data.session.access_token };
}
export const post = async (url: string, corps: unknown, jeton?: string) => {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify(corps) });
  return { statut: r.status, corps: await r.json() as any, entetes: r.headers };
};
export async function installer() {
  vider();
  const a = await post(`${API}/rejoindre`, { code: 'code-local-de-test', profil: 'Laurent', email: 'laurent@essai.test', mot_de_passe: MDP });
  if (a.statut !== 200) throw new Error(JSON.stringify(a.corps));
  const laurent = await connecter('laurent@essai.test');
  const espace = (await laurent.sb.rpc('synchroniser')).data.espace.id as string;
  const code = (await laurent.sb.rpc('creer_invitation', { p_espace: espace, p_profil: 'Rebecca' })).data as string;
  const b = await post(`${API}/rejoindre`, { code, email: 'rebecca@essai.test', mot_de_passe: MDP });
  if (b.statut !== 200) throw new Error(JSON.stringify(b.corps));
  const rebecca = await connecter('rebecca@essai.test');
  const admin = createClient(URL_SB, SECRET, { auth: { persistSession: false } });
  await admin.auth.admin.createUser({ email: 'tiers@essai.test', password: MDP, email_confirm: true });
  const tiers = await connecter('tiers@essai.test');
  return { espace, laurent, rebecca, tiers };
}
export const creer = (type: string, champs: object, id: string = randomUUID()) => ({ action: 'creer', type, id, champs });
export const lot = (...operations: object[]) => ({ cle: randomUUID(), operations });
export async function appliquer(c: Compte, espace: string, ...lots: object[]) {
  const { data, error } = await c.sb.rpc('appliquer_lots', { p_espace: espace, p_lots: lots });
  if (error) throw error;
  return data as any[];
}

/** Parcours OAuth complet, comme le ferait un assistant : enregistrement, consentement dans l'app, échange du code. */
export async function connecterAssistant(c: Compte, espace: string, portee: 'lecture' | 'ecriture', nom = 'Assistant de test') {
  const meta = await (await fetch(`${URL_SB}/.well-known/oauth-authorization-server/auth/v1`)).json().catch(() => null) ?? await (await fetch(`${URL_SB}/auth/v1/.well-known/oauth-authorization-server`)).json() as any;
  const retour = 'https://claude.ai/api/mcp/auth_callback';
  const inscrit = await post(meta.registration_endpoint, { client_name: nom, redirect_uris: [retour], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' });
  const verif = randomBytes(32).toString('base64url'); const defi = createHash('sha256').update(verif).digest('base64url');
  const u = `${meta.authorization_endpoint}?${new URLSearchParams({ response_type: 'code', client_id: inscrit.corps.client_id, redirect_uri: retour, code_challenge: defi, code_challenge_method: 'S256', state: 'x', scope: 'openid', resource: MCP })}`;
  const r = await fetch(u, { redirect: 'manual' }); const consent = new URL(r.headers.get('location')!);
  const id = consent.searchParams.get('authorization_id')!;
  const d = await c.sb.auth.oauth.getAuthorizationDetails(id); if (d.error) throw d.error;
  const auto = await c.sb.rpc('autoriser_assistant', { p_espace: espace, p_client_id: inscrit.corps.client_id, p_nom: nom, p_portee: portee }); if (auto.error) throw auto.error;
  const ok = await c.sb.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true }); if (ok.error) throw ok.error;
  const code = new URL(ok.data.redirect_url).searchParams.get('code')!;
  const t = await fetch(meta.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: retour, client_id: inscrit.corps.client_id, code_verifier: verif }) });
  const jetons = await t.json() as any; if (!t.ok) throw new Error(JSON.stringify(jetons));
  return { jeton: jetons.access_token as string, refresh: jetons.refresh_token as string, client_id: inscrit.corps.client_id as string, consentement: consent, details: d.data as any };
}
let n = 0;
export async function mcp(jeton: string | undefined, method: string, params: object = {}) {
  const r = await fetch(MCP, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) });
  const t = await r.text(); const ligne = t.split('\n').filter((l) => l.startsWith('data:')).at(-1);
  return { statut: r.status, entetes: r.headers, corps: JSON.parse(ligne ? ligne.slice(5) : t || '{}') as any };
}
export async function outil(jeton: string, name: string, args: object = {}) {
  const r = await mcp(jeton, 'tools/call', { name, arguments: args });
  if (r.corps.error) return { erreur: r.corps.error.message as string };
  const t = r.corps.result.content[0].text as string;
  return r.corps.result.isError ? { erreur: t } : JSON.parse(t);
}
