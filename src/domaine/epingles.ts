/**
 * Les épingles Pinterest. Le carnet garde le lien de l'épingle et ce que vous en écrivez. L'image, le titre et l'auteur
 * viennent de Pinterest à chaque affichage et ne sont enregistrés nulle part : c'est la règle de Pinterest pour qui montre
 * ses épingles (https://policy.pinterest.com/en/developer-guidelines). Une épingle retirée par son auteur disparaît donc d'ici.
 */
export type LienPinterest = { genre: 'epingle'; id: string; url: string } | { genre: 'court'; url: string } | { genre: 'tableau'; url: string; nom: string };
/** Ce que Pinterest dit d'une épingle : de quoi la montrer. */
export type Epingle = { id: string; url: string; titre?: string; auteur?: string; vignette?: string; largeur?: number; hauteur?: number };

const HOTE = /^(?:[a-z]{2,3}\.|www\.)?pinterest\.(?:com|at|ca|ch|cl|co\.kr|co\.uk|com\.au|com\.mx|de|dk|es|fr|ie|info|it|jp|net|nz|ph|pt|ru|se)$/;
const PIN = /^\/(?:amp\/)?pin\/(?:[^/]*--)?(\d{5,25})(?:\/|$)/;
const PAS_UN_TABLEAU = new Set(['pin', 'pin-builder', 'search', 'ideas', 'today', 'explore', 'business', 'settings', 'login', 'categories', 'videos', 'oauth', 'resource', 'amp']);
export const adresseEpingle = (id: string) => `https://www.pinterest.com/pin/${id}/`;

/** Lit une adresse Pinterest, et la débarrasse de ce qui dit qui l'a partagée. */
export function lireLienPinterest(brut: string | undefined | null): LienPinterest | null {
  let u: URL; try { u = new URL(brut ?? ''); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null; const hote = u.hostname.toLowerCase();
  if (hote === 'pin.it') { const c = /^\/([\w-]{3,40})\/?$/.exec(u.pathname)?.[1]; return c ? { genre: 'court', url: `https://pin.it/${c}` } : null; }
  if (!HOTE.test(hote)) return null;
  const id = PIN.exec(u.pathname)?.[1]; if (id) return { genre: 'epingle', id, url: adresseEpingle(id) };
  const [qui, quoi, reste] = u.pathname.split('/').filter(Boolean);
  if (qui && quoi && !reste && !PAS_UN_TABLEAU.has(qui) && !quoi.startsWith('_')) { let nom = quoi; try { nom = decodeURIComponent(quoi); } catch { /* tel quel */ } return { genre: 'tableau', url: `https://www.pinterest.com/${qui}/${quoi}/`, nom: nom.replace(/-/g, ' ') }; }
  return null;
}
export const LIENS = /https?:\/\/[^\s<>"'«»]+/gi;
/** Toutes les adresses Pinterest d'un texte, une seule fois chacune. Un partage de téléphone en contient une au milieu d'une phrase. */
export function liensPinterest(texte: string): LienPinterest[] {
  const vus = new Map<string, LienPinterest>();
  for (const m of texte.matchAll(LIENS)) { const l = lireLienPinterest(m[0].replace(/[),.;!?…]+$/, '')); if (l && !vus.has(l.url)) vus.set(l.url, l); }
  return [...vus.values()];
}
/** Une réponse de Pinterest n'est jamais crue sur parole : image de chez eux seulement, texte borné. */
export function lireReponse(id: string, x: unknown): Epingle {
  const r: Epingle = { id, url: adresseEpingle(id) }; if (!x || typeof x !== 'object') return r; const d = x as Record<string, unknown>;
  const titre = typeof d.title === 'string' ? d.title.replace(/\s+/g, ' ').trim().slice(0, 160) : ''; if (titre && !/^(pinterest|pin)$/i.test(titre)) r.titre = titre;
  if (typeof d.author_name === 'string' && d.author_name.trim()) r.auteur = d.author_name.replace(/\s+/g, ' ').trim().slice(0, 80);
  let v: URL | null = null; try { v = new URL(String(d.thumbnail_url)); } catch { /* sans image */ }
  if (v?.protocol === 'https:' && /^(?:[a-z0-9-]+\.)*pinimg\.com$/.test(v.hostname)) { r.vignette = v.href; const [l, h] = [Number(d.thumbnail_width), Number(d.thumbnail_height)]; if (l > 0 && h > 0 && l < 5000 && h < 9000) { r.largeur = Math.round(l); r.hauteur = Math.round(h); } }
  return r;
}
/** Pinterest range la même image en plusieurs tailles : une petite pour la mosaïque, une nette pour l'écran d'un téléphone récent. */
export const tailles = (v: string): string | undefined => (/\/236x\//.test(v) ? [236, 474, 736].map((n) => `${v.replace('/236x/', `/${n}x/`)} ${n}w`).join(', ') : undefined);
