/** Avant qu'une feuille quitte le carnet : à qui, et exactement quoi. */
import { useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { agir, etatCourant, useEtat } from '../donnees/carnet.ts';
import { csvPlacement, feuillePlacement, feuilleTraiteur } from '../domaine/exports.ts';
import { nomInvite, presence } from '../domaine/invites.ts';
import { modifier } from '../domaine/metier.ts';
import { fiche, toutes } from '../domaine/types.ts';
import { Bouton, Choisir, Depliant, Feuille, Note } from './base.tsx';
import { Etiquette } from './champs.tsx';
import { nomFichier, partageable, partagerFichier, telecharger } from './fichiers.ts';
import { dire } from './messages.ts';

export function BoutonsPdf({ fabriquer, nom, titre, apres, disabled }: { fabriquer: () => Promise<Blob>; nom: string; titre: string; apres?: () => void; disabled?: boolean }) {
  const [b, occupe] = useState(false); const mobile = partageable(new File([''], 'a.pdf', { type: 'application/pdf' }));
  const faire = async (partage: boolean) => { occupe(true); try { const f = await fabriquer(); const n = nomFichier(nom, 'pdf'); if (partage) await partagerFichier(f, n, titre); else { telecharger(f, n); dire('PDF enregistré'); } apres?.(); } catch (x) { console.error(x); dire('Le PDF n’a pas pu être préparé', { genre: 'erreur' }); } finally { occupe(false); } };
  return <><Bouton genre={mobile ? 'contour' : 'plein'} icone={<Download />} disabled={b || disabled} onClick={() => void faire(false)}>{b ? 'Préparation' : 'Enregistrer le PDF'}</Bouton>{mobile && <Bouton genre="plein" icone={<Share2 />} disabled={b || disabled} onClick={() => void faire(true)}>Partager</Bouton>}</>;
}
export function Partager({ genre, moment, onFermer }: { genre: 'traiteur' | 'placement'; moment: string; onFermer: () => void }) {
  const e = useEtat(); const m = fiche(e, 'moment', moment); const presents = new Set(toutes(e, 'invite').filter((i) => presence(i, moment) === 'present').map((i) => i.id)); const sante = toutes(e, 'sante').filter((s) => presents.has(s.data.invite_id));
  const [choisis, choisir] = useState<string[]>([]); const [noms, nommer] = useState(false); const f = feuilleTraiteur(e, moment, { besoins: choisis, noms }); const plan = feuillePlacement(e, moment);
  if (genre === 'placement') return <Feuille titre="Plan de table à partager" onFermer={onFermer} pied={<><Bouton genre="texte" onClick={() => telecharger(csvPlacement(e, moment), nomFichier(`placement-${m?.data.nom}`, 'csv'), 'text/csv;charset=utf-8')}>Tableau CSV</Bouton><BoutonsPdf nom={`placement-${m?.data.nom}`} titre="Plan de table" fabriquer={async () => (await import('../pdf/feuilles.ts')).pdfPlacement(etatCourant(), moment)} /></>}>
    <Note>Pour la salle ou l’équipe d’accueil. Contient les prénoms, les noms et les tables. Aucun besoin alimentaire ni coordonnée.</Note>
    <div className="apercu-feuille">{plan.map((t) => <p key={t.table}><strong>{t.table}</strong> {t.personnes.join(', ') || 'vide'}</p>)}</div></Feuille>;
  return (
    <Feuille titre="Feuille pour le traiteur" onFermer={onFermer} pied={<BoutonsPdf nom={`traiteur-${m?.data.nom}`} titre="Quantités pour le traiteur" fabriquer={async () => (await import('../pdf/feuilles.ts')).pdfTraiteur(etatCourant(), moment, { besoins: choisis, noms })} apres={() => { const ops = sante.filter((s) => choisis.includes(s.id) && !s.data.transmis).map((s) => modifier(s, { transmis: true })); if (ops.length) agir(ops); }} />}>
      <Note>Par défaut, seulement des quantités. Aucun nom, aucun besoin alimentaire tant que vous ne les cochez pas.</Note>
      {sante.length > 0 && <Etiquette libelle="Besoins alimentaires à transmettre">{sante.map((s) => { const i = fiche(e, 'invite', s.data.invite_id); return <button type="button" key={s.id} role="checkbox" aria-checked={choisis.includes(s.id)} className="case-ligne" onClick={() => choisir(choisis.includes(s.id) ? choisis.filter((x) => x !== s.id) : [...choisis, s.id])}><i /><span>{s.data.libelle}<small>{i && nomInvite(i)}{s.data.nature === 'allergie' ? ', allergie déclarée' : s.data.nature === 'a_confirmer' ? ', à confirmer' : ''}</small></span></button>; })}</Etiquette>}
      {choisis.length > 0 && <Etiquette libelle="Avec les noms ?"><Choisir libelle="Avec les noms ?" options={[['non', '« Un convive »'], ['oui', 'Avec le nom']] as const} valeur={noms ? 'oui' : 'non'} onChange={(x) => nommer(x === 'oui')} /></Etiquette>}
      <Depliant titre="Ce qui sera écrit" ouvert><div className="apercu-feuille">{f.lignes.map((l) => <p key={l.libelle}>{l.libelle} <strong>{l.valeur}</strong></p>)}{f.menus.map((x) => <p key={x.nom}>{x.nom} <strong>{x.nombre}</strong></p>)}{f.choix.map((c) => <p key={c.service}>{c.service} : {c.options.map((o) => `${o.nom} ${o.nombre}`).join(', ')}</p>)}{f.besoins.map((b, i) => <p key={i}>{b.qui} : {b.quoi}</p>)}{f.aConfirmer > 0 && <p>Réponses encore attendues <strong>{f.aConfirmer}</strong></p>}</div></Depliant>
    </Feuille>
  );
}
