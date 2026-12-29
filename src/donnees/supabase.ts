import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { ErreurServeur, type Sync, type Transport } from './transport.ts';

export const URL_SB = (import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
const CLE = import.meta.env.VITE_SUPABASE_CLE ?? '';
export const configure = !!URL_SB && !!CLE;
export const URL_MCP = `${URL_SB}/functions/v1/mcp`;
export const URL_API = `${URL_SB}/functions/v1/api/v1`;

let client: SupabaseClient | null = null;
export const sb = () => (client ??= createClient(URL_SB, CLE, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'a-deux-session' } }));

const reseau = (m: string) => /fetch|network|load failed|timeout|aborted/i.test(m);
export async function appelApi<T>(chemin: string, corps: object, jeton?: string): Promise<T> {
  let r: Response;
  try { r = await fetch(`${URL_API}/${chemin}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify(corps) }); } catch { throw new ErreurServeur('Pas de réseau pour le moment', true); }
  const d = await r.json().catch(() => ({})) as { erreur?: string };
  if (!r.ok) throw new ErreurServeur(d.erreur ?? 'Le serveur ne répond pas correctement', r.status >= 500, r.status);
  return d as T;
}
export async function seConnecter(email: string, motDePasse: string) {
  const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password: motDePasse });
  if (!error) return;
  if (error.code === 'invalid_credentials') throw new ErreurServeur('Adresse ou mot de passe incorrect');
  if (error.status === 429) throw new ErreurServeur('Trop d’essais. Réessayez dans quelques minutes.');
  throw new ErreurServeur(reseau(error.message) ? 'Pas de réseau pour le moment' : 'Connexion impossible pour le moment', true);
}
export const rejoindre = (d: { code: string; email?: string; mot_de_passe: string; profil?: string }) => appelApi<{ email: string; profil: string; premier?: boolean; retour?: boolean }>('rejoindre', d);

export function transportSupabase(session: Session): Transport {
  const c = sb();
  const rpc = async <T,>(nom: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error, status } = await c.rpc(nom, args);
    if (error) {
      const refus = status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;
      throw new ErreurServeur(refus && !reseau(error.message) ? error.message : 'Pas de réseau pour le moment', !refus, status);
    }
    return data as T;
  };
  return {
    genre: 'supabase', moi: session.user.id, email: session.user.email ?? '',
    synchroniser: (espace, depuis) => rpc<Sync>('synchroniser', { p_espace: espace, p_depuis: depuis }),
    rpc,
    api: async <T,>(chemin: string, corps: Record<string, unknown>) => appelApi<T>(chemin, corps, (await c.auth.getSession()).data.session?.access_token),
    async deposer(chemin, contenu) {
      const { error } = await c.storage.from('documents').upload(chemin, contenu, { contentType: contenu.type || 'application/octet-stream', cacheControl: '31536000' });
      // Déjà déposé lors d'un essai précédent dont la réponse s'est perdue : c'est réussi.
      if (error && !/exists/i.test(error.message)) {
        const statut = Number((error as { statusCode?: string }).statusCode ?? 0);
        const refus = statut >= 400 && statut < 500 && statut !== 401 && statut !== 429;
        throw new ErreurServeur(refus ? (statut === 413 ? 'Fichier trop lourd : 20 Mo au plus' : statut === 403 ? 'Plus de place gratuite pour les fichiers. Libérez-en dans Réglages, puis réessayez.' : 'Ce type de fichier n’est pas accepté') : 'Pas de réseau pour le moment', !refus, statut);
      }
    },
    async telecharger(chemin) {
      const { data, error } = await c.storage.from('documents').download(chemin);
      if (error || !data) throw new ErreurServeur('Fichier indisponible pour le moment', true);
      return data;
    },
    async retirer(chemins) { for (let i = 0; i < chemins.length; i += 100) { const { error } = await c.storage.from('documents').remove(chemins.slice(i, i + 100)); if (error) throw new ErreurServeur('Impossible pour le moment', true); } },
    ecouter(espace, change) {
      const canal = c.channel(`espace-${espace}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'espaces', filter: `id=eq.${espace}` }, change)
        .subscribe((s) => { if (s === 'SUBSCRIBED') change(); });
      return () => { void c.removeChannel(canal); };
    },
    async deconnecter() { await c.auth.signOut({ scope: 'local' }); },
  };
}
