/** Photos et documents : réduits et gardés sur l'appareil d'abord, envoyés ensuite. */
import { useEffect, useRef, useState } from 'react';
import { Camera, ExternalLink, FileText, Paperclip, Trash2 } from 'lucide-react';
import { adresseConnue, adresseFichier, agir, envoyerFichier, etatCourant, garderFichier, lireFichier, useEtat } from '../donnees/carnet.ts';
import { creer, supprimer, uid } from '../domaine/metier.ts';
import type { Donnees } from '../domaine/schema.ts';
import { fiche, toutes, type Fiche } from '../domaine/types.ts';
import { Bouton, BoutonIcone, cx, Feuille } from './base.tsx';
import { dire, direAvecRetour } from './messages.ts';

/** Sous la limite gratuite d'un gigaoctet. La base applique le même plafond (migration « place »). */
export const PLACE_MAX = 900e6;
type Categorie = Donnees<'document'>['categorie'];
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf', 'text/plain': 'txt', 'text/csv': 'csv', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx' };
export const estImage = (d: Fiche<'document'> | undefined) => !!d?.data.mime?.startsWith('image/');

/** 1 800 px suffisent à l'écran et à l'impression d'une planche ; les métadonnées (lieu, appareil) disparaissent au passage. */
async function reduire(f: File): Promise<Blob> {
  if (!f.type.startsWith('image/') && !/\.hei[cf]$/i.test(f.name)) return f;
  try {
    const im = await createImageBitmap(f, { imageOrientation: 'from-image' }); const k = Math.min(1, 1800 / Math.max(im.width, im.height));
    const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); im.close();
    return await new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('image'))), 'image/jpeg', 0.84));
  } catch { return f; }
}
export async function ajouterFichier(f: File, o: { lie?: string; categorie?: Categorie; id?: string } = {}): Promise<string | null> {
  const b = await reduire(f); const mime = b.type || f.type;
  if (!EXT[mime]) { dire('Format non accepté : photo, PDF, Word, Excel ou texte', { genre: 'erreur' }); return null; }
  if (b.size > 20e6) { dire('Fichier trop lourd : 20 Mo au plus', { genre: 'erreur' }); return null; }
  if (toutes(etatCourant(), 'document').reduce((n, d) => n + (d.data.taille ?? 0), b.size) > PLACE_MAX) { dire('Plus de place gratuite pour les fichiers. Retirez-en, puis libérez la place dans Réglages.', { genre: 'erreur' }); return null; }
  const id: string = o.id ?? uid(); const chemin = `${etatCourant().espace.id}/${id}.${EXT[mime]}`;
  await garderFichier(chemin, b); envoyerFichier(chemin);
  agir([creer('document', { nom: f.name.replace(/\.[^.]+$/, '').slice(0, 190) || 'Photo', chemin, mime, taille: b.size, categorie: o.categorie ?? (mime.startsWith('image/') ? 'photo' : 'autre'), lie_id: o.lie }, id)]);
  return id;
}
export function useAdresse(chemin: string | undefined) {
  const [u, poser] = useState<string | null>(chemin ? adresseConnue(chemin) ?? null : null); const [echec, rater] = useState(false);
  useEffect(() => { if (!chemin) { poser(null); return; } let vivant = true; rater(false); adresseFichier(chemin).then((x) => vivant && poser(x), () => vivant && rater(true)); return () => { vivant = false; }; }, [chemin]);
  return { u, echec };
}
export function Photo({ id, className, alt }: { id: string | undefined | null; className?: string; alt?: string }) {
  const e = useEtat(); const d = fiche(e, 'document', id); const { u, echec } = useAdresse(d?.data.chemin);
  if (!d) return null;
  return u ? <img className={cx('photo', className)} src={u} alt={alt ?? d.data.nom} draggable={false} /> : <span className={cx('photo attente', className)}>{echec ? 'Photo indisponible hors ligne' : ''}</span>;
}
export async function ouvrirDocument(d: Fiche<'document'>) {
  const onglet = window.open('', '_blank');
  try { const b = await lireFichier(d.data.chemin); const u = URL.createObjectURL(b); if (onglet) onglet.location.href = u; else { const a = document.createElement('a'); a.href = u; a.download = d.data.nom; a.click(); } setTimeout(() => URL.revokeObjectURL(u), 120000); }
  catch { onglet?.close(); dire('Document indisponible sans réseau', { genre: 'erreur' }); }
}
export function BoutonFichier({ onFichiers, libelle = 'Photo ou document', photo, genre, petit }: { onFichiers: (f: File[]) => void; libelle?: string; photo?: boolean; genre?: 'plein' | 'contour' | 'texte'; petit?: boolean }) {
  const r = useRef<HTMLInputElement>(null);
  return <><input ref={r} type="file" hidden multiple accept={photo ? 'image/*' : 'image/*,application/pdf,.docx,.xlsx,.txt,.csv'} data-fichier onChange={(x) => { const f = [...(x.target.files ?? [])]; x.target.value = ''; if (f.length) onFichiers(f); }} /><Bouton genre={genre} petit={petit} icone={photo ? <Camera /> : <Paperclip />} onClick={() => r.current?.click()}>{libelle}</Bouton></>;
}
/**
 * À l'ordinateur : déposer un devis ou une photo n'importe où sur la fiche, ou coller une image copiée.
 * Le premier bloc de pièces de la page ou de la feuille reçoit le tout.
 */
export function useDepot(ref: React.RefObject<HTMLElement | null>, onFichiers: (f: File[]) => void, actif: boolean, /** Rend vrai quand le texte ou le lien lui convient. */ onTexte?: (t: string) => boolean) {
  const recevoir = useRef(onFichiers); recevoir.current = onFichiers; const lireTexte = useRef(onTexte); lireTexte.current = onTexte;
  useEffect(() => {
    const zone = ref.current?.closest<HTMLElement>('dialog, .page'); if (!actif || !zone || zone.dataset.depot !== undefined) return; zone.dataset.depot = '';
    const porte = (x: DragEvent) => !!x.dataTransfer?.types.includes('Files') || (!!lireTexte.current && !!x.dataTransfer?.types.includes('text/uri-list')); const texte = (d: DataTransfer | null) => [d?.getData('text/uri-list'), d?.getData('text/plain')].filter(Boolean).join('\n');
    const survol = (x: DragEvent) => { if (!porte(x)) return; x.preventDefault(); x.dataTransfer!.dropEffect = 'copy'; zone.dataset.depot = 'survol'; };
    const sortie = (x: DragEvent) => { if (!zone.contains(x.relatedTarget as Node)) zone.dataset.depot = ''; };
    const depot = (x: DragEvent) => { if (!porte(x)) return; x.preventDefault(); zone.dataset.depot = ''; if (lireTexte.current?.(texte(x.dataTransfer))) return; const f = [...x.dataTransfer!.files]; if (f.length) recevoir.current(f); };
    const coller = (x: ClipboardEvent) => { const f = [...(x.clipboardData?.files ?? [])]; const d = [...document.querySelectorAll('dialog[open]')].at(-1); if ((d ?? zone) !== zone) return; if (!(x.target as HTMLElement).closest?.('input, textarea') && lireTexte.current?.(texte(x.clipboardData))) { x.preventDefault(); return; } if (!f.length) return; x.preventDefault(); recevoir.current(f); };
    zone.addEventListener('dragover', survol); zone.addEventListener('dragleave', sortie); zone.addEventListener('drop', depot); document.addEventListener('paste', coller);
    return () => { delete zone.dataset.depot; zone.removeEventListener('dragover', survol); zone.removeEventListener('dragleave', sortie); zone.removeEventListener('drop', depot); document.removeEventListener('paste', coller); };
  }, [actif]); // eslint-disable-line
}
export const documentsDe = (e: ReturnType<typeof useEtat>, id: string) => toutes(e, 'document').filter((d) => d.data.lie_id === id).sort((a, b) => b.cree_le.localeCompare(a.cree_le));
export function Pieces({ lie, categorie, libelle, sansAjout }: { lie: string; categorie?: Categorie; libelle?: string; sansAjout?: boolean }) {
  const e = useEtat(); const l = documentsDe(e, lie); const [vue, voir] = useState<string | null>(null); const im = l.filter(estImage); const autres = l.filter((d) => !estImage(d)); const zone = useRef<HTMLDivElement>(null); const recevoir = (f: File[]) => f.forEach((x) => void ajouterFichier(x, { lie, categorie })); useDepot(zone, recevoir, !sansAjout);
  return (
    <div className="pieces" ref={zone}>
      {im.length > 0 && <div className="vignettes">{im.map((d) => <button key={d.id} type="button" onClick={() => voir(d.id)} aria-label={`Voir ${d.data.nom}`}><Photo id={d.id} /></button>)}</div>}
      {autres.map((d) => <div className="piece" key={d.id}><FileText aria-hidden /><button type="button" className="lien" onClick={() => void ouvrirDocument(d)}>{d.data.nom}<ExternalLink aria-hidden /></button><BoutonIcone libelle={`Retirer ${d.data.nom}`} onClick={() => direAvecRetour('Document retiré', agir([supprimer(d)]))}><Trash2 /></BoutonIcone></div>)}
      {!sansAjout && <div className="actions"><BoutonFichier petit libelle={libelle} onFichiers={recevoir} /><span className="discret seulement-large">ou déposez-les ici, ou collez une image</span></div>}
      {vue && <VoirPhoto id={vue} onFermer={() => voir(null)} />}
    </div>
  );
}
export function VoirPhoto({ id, onFermer }: { id: string; onFermer: () => void }) {
  const e = useEtat(); const d = fiche(e, 'document', id); if (!d) return null;
  return <Feuille large titre={d.data.nom} onFermer={onFermer} pied={<><Bouton genre="texte" icone={<Trash2 />} onClick={() => { direAvecRetour('Photo retirée', agir([supprimer(d)])); onFermer(); }}>Retirer</Bouton><Bouton onClick={() => void ouvrirDocument(d)} icone={<ExternalLink />}>Ouvrir en grand</Bouton></>}><Photo id={id} className="grande" /></Feuille>;
}
