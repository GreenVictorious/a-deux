/** Socle des fonctions serveur : environnement, appels à la base avec le jeton de la personne, erreurs en français. */
declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Response | Promise<Response>): void };

export const env = (k: string) => Deno.env.get(k) || undefined;
const cles = (k: string) => { try { return Object.values(JSON.parse(env(k) ?? '{}') as Record<string, string>)[0]; } catch { return undefined; } };
export const URL_BASE = () => env('SUPABASE_URL')!;
const clePublique = () => env('SUPABASE_ANON_KEY') ?? cles('SUPABASE_PUBLISHABLE_KEYS')!;
const cleServeur = () => env('SUPABASE_SERVICE_ROLE_KEY') ?? cles('SUPABASE_SECRET_KEYS')!;
export const urlApp = () => (env('URL_APP') ?? '').replace(/\/$/, '');
export const servir = (h: (r: Request) => Response | Promise<Response>) => Deno.serve(h);

export class Erreur extends Error {
  statut: number;
  constructor(message: string, statut = 400) { super(message); this.statut = statut; }
}

/** L'adresse vue de l'extérieur : en local, la passerelle la transmet par en-tête. */
export function origine(req: Request): string {
  const fixe = env('URL_PUBLIQUE');
  if (fixe) return fixe.replace(/\/$/, '');
  const base = new URL(URL_BASE());
  if (base.protocol === 'https:') return base.origin;
  const hote = req.headers.get('x-forwarded-host') ?? '127.0.0.1';
  const port = req.headers.get('x-forwarded-port');
  return `${req.headers.get('x-forwarded-proto') ?? 'http'}://${hote}${hote.includes(':') || !port || port === '80' || port === '443' ? '' : `:${port}`}`;
}
export const jeton = (req: Request): string | null => /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? null;

async function appeler(nom: string, args: object, cle: string, autorisation: string) {
  const r = await fetch(`${URL_BASE()}/rest/v1/rpc/${nom}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: cle, authorization: `Bearer ${autorisation}` }, body: JSON.stringify(args) });
  const corps = await r.text();
  if (!r.ok) {
    let d: { message?: string; code?: string } = {};
    try { d = JSON.parse(corps); } catch { /* corps non JSON */ }
    if (r.status === 401 || d.code?.startsWith('PGRST3')) throw new Erreur('Connexion expirée', 401);
    if (d.code === '42501') throw new Erreur(d.message ?? 'Accès refusé', 403);
    if (d.code === 'AD422' || d.code === 'AD409') throw new Erreur(d.message ?? 'Demande refusée', 422);
    // Le détail technique ne part ni vers l'assistant ni dans les journaux : seulement son code.
    console.error(`rpc ${nom} : ${r.status} ${d.code ?? ''}`);
    throw new Erreur('Le carnet ne répond pas correctement', 502);
  }
  return corps ? JSON.parse(corps) : null;
}
/** Agit avec les droits de la personne connectée, jamais au-delà. */
export const rpc = (token: string, nom: string, args: object = {}) => appeler(nom, args, clePublique(), token);
/** Réservé à la création des deux comptes. Aucun chemin d'assistant n'y mène. */
export const rpcServeur = (nom: string, args: object = {}) => appeler(nom, args, cleServeur(), cleServeur());
export async function admin(methode: string, chemin: string, corps?: object) {
  const c = cleServeur();
  const r = await fetch(`${URL_BASE()}/auth/v1/admin/${chemin}`, { method: methode, headers: { 'content-type': 'application/json', apikey: c, authorization: `Bearer ${c}` }, ...(corps ? { body: JSON.stringify(corps) } : {}) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = d.error_code ?? '';
    if (code === 'email_exists') throw new Erreur('Cette adresse a déjà un compte', 409);
    if (code === 'weak_password') throw new Erreur('Mot de passe trop simple : dix caractères au moins', 422);
    if (code === 'validation_failed' || code === 'email_address_invalid') throw new Erreur('Adresse électronique illisible', 422);
    throw new Erreur('Création du compte impossible', 502);
  }
  return d;
}

export const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info, accept, mcp-protocol-version, mcp-session-id, mcp-method, mcp-name, last-event-id', 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS', 'access-control-expose-headers': 'www-authenticate, mcp-session-id' };
export const json = (corps: unknown, statut = 200, plus: Record<string, string> = {}) => new Response(JSON.stringify(corps), { status: statut, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS, ...plus } });

export async function lireCorps(req: Request, max = 200_000): Promise<Record<string, any>> {
  const t = await req.text();
  if (t.length > max) throw new Erreur('Demande trop volumineuse', 413);
  try { const v = JSON.parse(t || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch { /* illisible */ }
  throw new Erreur('Corps JSON attendu', 400);
}
