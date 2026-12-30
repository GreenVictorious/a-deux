import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { seSouvenir, souvenir } from './brouillons.ts';
import { ErreurServeur, type Sync, type Transport } from './transport.ts';

export const URL_SB = (import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
const CLE = import.meta.env.VITE_SUPABASE_CLE ?? '';
export const configure = !!URL_SB && !!CLE;
export const URL_MCP = `${URL_SB}/functions/v1/mcp`;
export const URL_API = `${URL_SB}/functions/v1/api/v1`;

/**
 * Deux places devant un même appareil, chacune avec sa propre connexion. L'une tient le clavier, l'autre peut être là aussi.
 * Au téléphone, seule la première sert.
 */
const PLACES = ['a-deux-session', 'a-deux-session-2']; const CLAVIER = 'a-deux:clavier';
const clients: (SupabaseClient | undefined)[] = []; let clavier = souvenir(CLAVIER) === '1' ? 1 : 0;
const client = (i: number) => (clients[i] ??= createClient(URL_SB, CLE, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: PLACES[i] } }));
/** La connexion de la personne au clavier. */
export const sb = () => client(clavier);
export const sbAutre = () => client(1 - clavier);
export const passerLeClavier = () => { clavier = 1 - clavier; seSouvenir(CLAVIER, String(clavier)); };
export type Personne = { id: string; email?: string };
/**
 * La personne connue de cet appareil, sans rien demander au réseau. Un jeton dure une heure : dehors, sans réseau,
 * il a presque toujours expiré, et le carnet gardé sur le téléphone doit s'ouvrir quand même.
 */
const connue = (i: number): Personne | null => { try { const u = (JSON.parse(souvenir(PLACES[i]) ?? 'null') as { user?: Personne } | null)?.user; return u?.id ? { id: u.id, email: u.email } : null; } catch { return null; } };
export const personneConnue = () => connue(clavier);
export const autreConnu = () => connue(1 - clavier);

const reseau = (m: string) => /fetch|network|load failed|timeout|aborted/i.test(m);
export async function appelApi<T>(chemin: string, corps: object, jeton?: string): Promise<T> {
  let r: Response;
  try { r = await fetch(`${URL_API}/${chemin}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify(corps) }); } catch { throw new ErreurServeur('Pas de réseau pour le moment', true); }
  const d = await r.json().catch(() => ({})) as { erreur?: string };
  if (!r.ok) throw new ErreurServeur(d.erreur ?? 'Le serveur ne répond pas correctement', r.status >= 500, r.status);
  return d as T;
}
export async function seConnecter(email: string, motDePasse: string, c = sb()) {
  const { error } = await c.auth.signInWithPassword({ email: email.trim(), password: motDePasse });
  if (!error) return;
  if (error.code === 'invalid_credentials') throw new ErreurServeur('Adresse ou mot de passe incorrect');
  if (error.status === 429) throw new ErreurServeur('Trop d’essais. Réessayez dans quelques minutes.');
  throw new ErreurServeur(reseau(error.message) ? 'Pas de réseau pour le moment' : 'Connexion impossible pour le moment', true);
}
export const rejoindre = (d: { code: string; email?: string; mot_de_passe: string; profil?: string }) => appelApi<{ email: string; profil: string; premier?: boolean; retour?: boolean }>('rejoindre', d);

export function transportSupabase(u: Personne, c = sb()): Transport {
  /** Jamais de demande sans jeton valable : le serveur la prendrait pour celle d'un inconnu et refuserait un geste légitime. */
  const jeton = async (): Promise<string> => {
    if (navigator.onLine === false) throw new ErreurServeur('Pas de réseau pour le moment', true);
    const s = (await c.auth.getSession()).data.session; if (s?.user.id !== u.id) throw new ErreurServeur('Pas de réseau pour le moment', true);
    return s.access_token;
  };
  const rpc = async <T,>(nom: string, args: Record<string, unknown>): Promise<T> => {
    await jeton();
    const { data, error, status } = await c.rpc(nom, args);
    if (error) {
      const refus = status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;
      throw new ErreurServeur(refus && !reseau(error.message) ? error.message : 'Pas de réseau pour le moment', !refus, status);
    }
    return data as T;
  };
  return {
    genre: 'supabase', moi: u.id, email: u.email ?? '',
    synchroniser: (espace, depuis) => rpc<Sync>('synchroniser', { p_espace: espace, p_depuis: depuis }),
    rpc,
    api: async <T,>(chemin: string, corps: Record<string, unknown>) => appelApi<T>(chemin, corps, await jeton()),
    async deposer(chemin, contenu) {
      await jeton();
      const { error } = await c.storage.from('documents').upload(chemin, contenu, { contentType: contenu.type || 'application/octet-stream', cacheControl: '31536000' });
      // Déjà déposé lors d'un essai précédent dont la réponse s'est perdue : c'est réussi.
      if (error && !/exists/i.test(error.message)) {
        const statut = Number((error as { statusCode?: string }).statusCode ?? 0);
        const refus = statut >= 400 && statut < 500 && statut !== 401 && statut !== 429;
        throw new ErreurServeur(refus ? (statut === 413 ? 'Fichier trop lourd : 20 Mo au plus' : statut === 403 ? 'Plus de place gratuite pour les fichiers. Libérez-en dans Réglages, puis réessayez.' : 'Ce type de fichier n’est pas accepté') : 'Pas de réseau pour le moment', !refus, statut);
      }
    },
    async telecharger(chemin) {
      await jeton();
      const { data, error } = await c.storage.from('documents').download(chemin);
      if (error || !data) throw new ErreurServeur('Fichier indisponible pour le moment', true);
      return data;
    },
    async retirer(chemins) { await jeton(); for (let i = 0; i < chemins.length; i += 100) { const { error } = await c.storage.from('documents').remove(chemins.slice(i, i + 100)); if (error) throw new ErreurServeur('Impossible pour le moment', true); } },
    ecouter(espace, change) {
      const canal = c.channel(`espace-${espace}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'espaces', filter: `id=eq.${espace}` }, change)
        .subscribe((s) => { if (s === 'SUBSCRIBED') change(); });
      return () => { void c.removeChannel(canal); };
    },
    async deconnecter() { await c.auth.signOut({ scope: 'local' }); },
  };
}
