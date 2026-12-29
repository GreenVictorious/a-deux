import { dire } from './messages.ts';
export const nomFichier = (s: string, ext: string) => `${s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()}.${ext}`;
export function telecharger(b: Blob | string, nom: string, mime = 'text/plain;charset=utf-8') {
  const u = URL.createObjectURL(typeof b === 'string' ? new Blob([b], { type: mime }) : b); const a = document.createElement('a'); a.href = u; a.download = nom; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
/** Le partage du téléphone ouvre la liste des destinataires : rien ne part sans un choix explicite. */
export const partageable = (f: File) => !!navigator.canShare?.({ files: [f] });
export async function partagerFichier(b: Blob, nom: string, titre: string) { const f = new File([b], nom, { type: b.type }); try { await navigator.share({ files: [f], title: titre }); } catch (x) { if ((x as Error).name !== 'AbortError') telecharger(b, nom); } }
export async function copier(t: string, mot = 'Copié') { try { await navigator.clipboard.writeText(t); dire(mot); return true; } catch { const z = document.createElement('textarea'); z.value = t; z.style.position = 'fixed'; z.style.opacity = '0'; (document.querySelector('dialog[open]') ?? document.body).append(z); z.select(); const ok = document.execCommand('copy'); z.remove(); dire(ok ? mot : 'Copie impossible : sélectionnez le texte', ok ? {} : { genre: 'erreur' }); return ok; } }
