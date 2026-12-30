/**
 * Épingles Pinterest : suivre un lien court et demander de quoi montrer l'épingle, par l'adresse que Pinterest
 * prévoit pour les sites qui affichent ses épingles (oEmbed). Ni clé, ni compte, ni image recopiée.
 */
import { lireLienPinterest, lireReponse, type Epingle, type LienPinterest } from '../src/domaine/epingles.ts';
import { env } from './commun.ts';

export type ReponseEpingle = Epingle | { tableau: string; url: string } | { erreur: string; definitif?: boolean };
const CHEZ_PINTEREST = new Set(['pin.it', 'api.pinterest.com', 'www.pinterest.com', 'pinterest.com']);
const lire = (u: string, suivre = false) => fetch(u, { redirect: suivre ? 'follow' : 'manual', signal: AbortSignal.timeout(8000), headers: { accept: suivre ? 'application/json' : 'text/html,*/*', 'user-agent': 'Mozilla/5.0 (compatible; carnet)' } });

/** Un lien court mène à une épingle ou à un tableau en quelques bonds. On n'en suit aucun hors de chez Pinterest. */
async function deplier(court: string): Promise<LienPinterest | null> {
  let u = court;
  for (let i = 0; i < 5; i++) {
    const l = lireLienPinterest(u); if (l && l.genre !== 'court') return l;
    if (!CHEZ_PINTEREST.has(new URL(u).hostname)) return null;
    const r = await lire(u); await r.body?.cancel(); const suite = r.headers.get('location'); if (!suite) return null;
    u = new URL(suite, u).href; if (!u.startsWith('https://')) return null;
  }
  return null;
}
async function une(lien: string): Promise<ReponseEpingle> {
  const recu = lireLienPinterest(lien); if (!recu) return { erreur: 'Ce lien n’est pas une épingle', definitif: true };
  try {
    const l = recu.genre === 'court' ? await deplier(recu.url) : recu; if (!l || l.genre === 'court') return { erreur: 'Ce lien court ne mène pas à une épingle' };
    if (l.genre === 'tableau') return { tableau: l.nom, url: l.url }; const id = l.id; const sans = lireReponse(id, null);
    try {
      const r = await lire(`${env('PINTEREST_URL') ?? 'https://www.pinterest.com'}/oembed.json?url=${encodeURIComponent(sans.url)}`, true);
      // Pour une épingle retirée ou privée, Pinterest répond 400 et « Url was not found ».
      if (r.status === 404 || (r.status === 400 && /not found/i.test(await r.text()))) { if (!r.bodyUsed) await r.body?.cancel(); return { erreur: 'Cette épingle n’existe plus, ou elle est privée', definitif: true }; }
      if (!r.ok) { if (!r.bodyUsed) await r.body?.cancel(); return sans; }
      return lireReponse(id, await r.json());
    } catch { return sans; }
  } catch { return { erreur: 'Pinterest ne répond pas pour le moment' }; }
}
export const lireEpingles = (liens: unknown): Promise<ReponseEpingle[]> => Promise.all((Array.isArray(liens) ? liens : []).slice(0, 12).map((x) => une(String(x).slice(0, 600))));
