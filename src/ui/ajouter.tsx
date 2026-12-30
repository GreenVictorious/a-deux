/** Le bouton « + » : noter en quelques secondes, ranger plus tard si l'on veut. */
import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, CalendarClock, FileText, ListChecks, Receipt, Store, UserPlus, Vote } from 'lucide-react';
import { agir, useEtat } from '../donnees/carnet.ts';
import { jeterBrouillon, useBrouillon } from '../donnees/brouillons.ts';
import { enumerer, aujourdhui, cleTexte } from '../domaine/format.ts';
import { moments } from '../domaine/invites.ts';
import { creer, modifier, posteDe, uid } from '../domaine/metier.ts';
import { CATEGORIES, type Profil } from '../domaine/schema.ts';
import { liensPinterest } from '../domaine/epingles.ts';
import { fiche, monProfil, toutes, type Operation } from '../domaine/types.ts';
import { Bouton, Choisir, Feuille, Note } from './base.tsx';
import { ChampNeuf, Etiquette } from './champs.tsx';
import { dire, direAvecRetour } from './messages.ts';
import { RangerEpingles } from './epingles.tsx';
import { ajouterFichier, BoutonFichier } from './pieces.tsx';
import { aller } from './route.ts';

export type Neuf = 'tache' | 'invite' | 'devis' | 'depense' | 'prestataire' | 'rendezvous' | 'decision';
const TITRES: Record<Neuf, string> = { tache: 'Une tâche', invite: 'Des invités', devis: 'Un devis', depense: 'Une dépense', prestataire: 'Un prestataire', rendezvous: 'Un rendez-vous', decision: 'Une décision' };
const TUILES: [Neuf, string, ReactNode][] = [['tache', 'Tâche', <ListChecks key="1" />], ['invite', 'Invités', <UserPlus key="2" />], ['devis', 'Devis', <FileText key="3" />], ['depense', 'Dépense', <Receipt key="4" />], ['prestataire', 'Prestataire', <Store key="5" />], ['rendezvous', 'Rendez-vous', <CalendarClock key="6" />], ['decision', 'Décision', <Vote key="7" />]];
export const separerLien = (t: string) => { const m = /https?:\/\/[^\s<>"]+/i.exec(t); const reste = m ? t.replace(m[0], '').trim() : t.trim(); return { lien: m?.[0], texte: reste }; };

export function Ajouter({ onFermer, type, depart, idee }: { onFermer: () => void; type?: Neuf; depart?: Record<string, unknown>; idee?: string }) {
  const [genre, choisir] = useState<Neuf | null>(type ?? null); const b = useBrouillon('note', { t: '' }); const e = useEtat();
  const note = (ev?: FormEvent) => {
    ev?.preventDefault(); const { lien, texte } = separerLien(b.v.t); if (!texte && !lien) return;
    const [l1, ...reste] = (texte || new URL(lien!).hostname.replace(/^www\./, '')).split('\n'); const titre = l1.slice(0, 240); const suite = [l1.slice(240), ...reste].join('\n').trim();
    b.vider(); direAvecRetour('Noté dans « À classer »', agir([creer('idee', { titre, notes: suite || undefined, source_url: lien, statut: 'a_classer' })])); onFermer();
  };
  const photos = async (f: File[]) => {
    onFermer(); const ids = (await Promise.all(f.map((x) => ajouterFichier(x, { categorie: 'photo' })))).filter((x): x is string => !!x); if (!ids.length) return;
    const titre = b.v.t.trim().slice(0, 240) || (ids.length > 1 ? `${ids.length} photos` : 'Une photo'); b.vider(); direAvecRetour('Dans « À classer »', agir([creer('idee', { titre, documents: ids, statut: 'a_classer' })]));
  };
  if (genre) return <Feuille titre={TITRES[genre]} onFermer={onFermer}><Neufs type={genre} depart={depart} idee={idee} onFini={onFermer} retour={type ? undefined : () => choisir(null)} /></Feuille>;
  const epingles = liensPinterest(b.v.t).length > 0;
  return (
    <Feuille titre="Ajouter" onFermer={onFermer}>
      <form className="note-libre" onSubmit={note}>
        <textarea data-depart="" rows={3} value={b.v.t} onChange={(x) => b.changer({ t: x.target.value })} placeholder="Une idée, un lien, une chose à ne pas oublier…" aria-label="Note rapide" onKeyDown={(x) => { if (x.key === 'Enter' && (x.metaKey || x.ctrlKey) && !epingles) note(); }} onPaste={(x) => { const f = [...x.clipboardData.files]; if (f.length) { x.preventDefault(); void photos(f); } }} />
        {!epingles && <div className="actions"><BoutonFichier photo libelle="Photo" onFichiers={(f) => void photos(f)} /><Bouton genre="plein" type="submit" disabled={!b.v.t.trim()}>Garder</Bouton></div>}
      </form>
      {epingles && <RangerEpingles texte={b.v.t} onFini={() => { b.vider(); onFermer(); }} />}
      <h3 className="ou">Ou directement</h3>
      <div className="tuiles">{TUILES.map(([k, l, i]) => <button type="button" key={k} onClick={() => choisir(k)}>{i}<span>{l}</span></button>)}</div>
      {!e.membres.length && <Note>Le carnet se prépare.</Note>}
    </Feuille>
  );
}

type V = Record<string, any>;
const DEPART: Record<Neuf, (moi?: Profil) => V> = {
  tache: (moi) => ({ assignee: moi }), invite: () => ({ categorie: 'adulte' }), devis: () => ({ base: 'forfait' }), depense: () => ({}), prestataire: () => ({}), rendezvous: () => ({}), decision: () => ({}),
};
function Neufs({ type, depart, idee, onFini, retour }: { type: Neuf; depart?: V; idee?: string; onFini: () => void; retour?: () => void }) {
  const e = useEtat(); const cle = `neuf-${type}${idee ?? depart?.prestataire_id ?? ''}`; const b = useBrouillon<V>(cle, { ...DEPART[type](monProfil(e)), ...depart }); const v = b.v; const [fichiers, joindre] = useState<File[]>([]); const [m, erreur] = useState<string | null>(null);
  const champ = (t: Parameters<typeof ChampNeuf>[0]['type'], k: string, o: Partial<Parameters<typeof ChampNeuf>[0]> = {}) => <ChampNeuf type={t} cle={k} valeur={v[k]} onChange={(x) => b.changer({ [k]: x ?? undefined })} {...o} />;
  const ms = moments(e);

  const valider = async (ev: FormEvent) => {
    ev.preventDefault(); erreur(null); const ops: Operation[] = []; const id = uid(); let message = 'Ajouté'; let ensuite: string | null = null; let lie: string | null = null;
    const manque = (x: unknown, quoi: string) => { if (x === undefined || x === null || (typeof x === 'string' && !x.trim())) { erreur(quoi); return true; } return false; };
    if (type === 'tache') { if (manque(v.titre, 'Que faut-il faire ?')) return; ops.push(creer('tache', { titre: v.titre, assignee: v.assignee, echeance: v.echeance, notes: v.notes, prestataire_id: v.prestataire_id, source_url: v.source_url, statut: 'a_faire' }, id)); message = 'Tâche ajoutée'; }
    if (type === 'rendezvous') { if (manque(v.titre, 'De quoi s’agit-il ?') || manque(v.le, 'Quel jour ?')) return; ops.push(creer('rendezvous', { titre: v.titre, le: v.le, heure: v.heure, lieu: v.lieu, prestataire_id: v.prestataire_id }, id)); message = 'Rendez-vous noté'; }
    if (type === 'prestataire') { if (manque(v.nom, 'Quel nom ?') || manque(v.categorie, 'Quelle catégorie ?')) return; ops.push(creer('prestataire', { nom: v.nom, categorie: v.categorie, ville: v.ville, site: v.site ?? v.source_url, notes: v.notes, statut: 'piste', disponibilite: 'a_verifier', ...(v.site || v.source_url ? { consulte_le: aujourdhui() } : {}) }, id)); message = 'Piste ajoutée'; ensuite = `#/prestataires/${id}`; lie = id; }
    if (type === 'decision') { if (manque(v.question, 'Que faut-il décider ?')) return; const options = String(v.options ?? '').split('\n').map((x) => x.trim()).filter(Boolean).map((libelle, i) => ({ cle: `o${i + 1}`, libelle })); ops.push(creer('decision', { question: v.question, options: options.length ? options : undefined, echeance: v.echeance, independant: v.independant }, id)); message = 'À décider ensemble'; ensuite = `#/decider/${id}`; }
    if (type === 'devis') {
      let p = v.prestataire_id as string | undefined;
      if (!p) { if (manque(v.nom, 'De qui vient ce devis ?') || manque(v.categorie, 'Quelle catégorie ?')) return; p = uid(); ops.push(creer('prestataire', { nom: v.nom, categorie: v.categorie, statut: 'devis_recu', disponibilite: 'a_verifier' }, p)); }
      const f = fiche(e, 'prestataire', p); const versions = toutes(e, 'devis').filter((d) => d.data.prestataire_id === p).length;
      ops.push(creer('devis', { prestataire_id: p, libelle: v.libelle, montant: v.montant, base: v.base ?? 'forfait', ttc: v.ttc ?? 'inconnu', statut: 'candidat', version: versions + 1, recu_le: aujourdhui(), poste_id: posteDe(e, f?.data.categorie ?? v.categorie)?.id }, id));
      if (f && ['piste', 'a_contacter', 'contacte', undefined].includes(f.data.statut)) ops.push(modifier(f, { statut: 'devis_recu' }));
      message = 'Devis ajouté, à compléter'; ensuite = `#/prestataires/${p}`; lie = id;
    }
    if (type === 'depense') {
      if (manque(v.libelle, 'Pour quoi ?') || manque(v.montant, 'Quel montant ?')) return;
      ops.push(creer('depense', { libelle: v.libelle, montant: v.montant, poste_id: v.poste_id, nature: 'achat', statut: 'engagee', date: v.date ?? aujourdhui() }, id));
      ops.push(creer('paiement', { depense_id: id, libelle: 'Paiement', montant: v.montant, sens: 'sortie', ...(v.regle === 'oui' ? { paye_le: v.date ?? aujourdhui(), payeur: v.payeur ?? monProfil(e) } : { prevu_le: v.prevu_le }) })); message = 'Dépense ajoutée'; lie = id;
    }
    if (type === 'invite') {
      const noms = String(v.prenoms ?? '').split(/\n|,| et /).map((x) => x.trim()).filter(Boolean); if (!noms.length) { erreur('Au moins un prénom'); return; } const nets = noms.map((n) => n.replace(/\s*\(.*\)$/, ''));
      const existant = toutes(e, 'foyer').find((x) => x.id === v.foyer_id); const nomFoyer = String(v.nom_foyer ?? '').trim() || [enumerer(nets), v.nom].filter(Boolean).join(' '); const foyer = existant?.id ?? uid();
      const jumeau = toutes(e, 'invite').find((i) => nets.some((n) => cleTexte(`${n} ${v.nom ?? ''}`) === cleTexte(`${i.data.prenom} ${i.data.nom ?? ''}`)));
      if (jumeau && !v.sur) { erreur(`${jumeau.data.prenom} ${jumeau.data.nom ?? ''} figure déjà dans la liste. Validez à nouveau si c’est une autre personne.`); b.changer({ sur: true }); return; }
      if (!existant) ops.push(creer('foyer', { nom: nomFoyer.slice(0, 120), cote: v.cote }, foyer));
      const presences = Object.fromEntries(((v.moments as string[] | undefined) ?? ms.map((x) => x.id)).map((k) => [k, 'a_inviter' as const]));
      for (const n of noms) { const enfant = /\s*\((enfant|bébé|bebe)\)$/i.exec(n); ops.push(creer('invite', { prenom: n.replace(/\s*\(.*\)$/, '').slice(0, 80), nom: v.nom, categorie: enfant ? (enfant[1].toLowerCase() === 'enfant' ? 'enfant' : 'bebe') : v.categorie ?? 'adulte', cote: v.cote, foyer_id: foyer, presences })); }
      message = noms.length > 1 ? `${noms.length} personnes ajoutées` : `${nets[0]} est dans la liste`;
    }
    if (idee) { const i = fiche(e, 'idee', idee); if (i) ops.push(modifier(i, { statut: 'archivee' })); for (const d of (i?.data.documents ?? [])) { const x = fiche(e, 'document', d); if (x && lie) ops.push(modifier(x, { lie_id: lie })); } }
    b.vider(); jeterBrouillon(cle); const s = agir(ops); direAvecRetour(message, s);
    for (const f of fichiers) void ajouterFichier(f, { lie: lie ?? undefined, categorie: type === 'devis' ? 'devis' : type === 'depense' ? 'facture' : undefined });
    onFini(); if (ensuite) aller(ensuite); void s.fin.then((r) => { if (r.statut === 'refuse') dire(r.message ?? 'Refusé', { genre: 'erreur' }); });
  };

  const connus = [...new Set([...CATEGORIES, ...toutes(e, 'prestataire').map((x) => x.data.categorie)])];
  const categorie = <Etiquette id="cat" libelle="Catégorie *"><input id="cat" list="categories" value={v.categorie ?? ''} onChange={(x) => b.changer({ categorie: x.target.value })} placeholder="Lieu, traiteur, fleuriste…" /><datalist id="categories">{connus.map((c) => <option key={c} value={c} />)}</datalist></Etiquette>;
  return (
    <form className="formulaire" onSubmit={(x) => void valider(x)}>
      {b.repris && <Note>Vous aviez commencé cette saisie. <button type="button" className="lien" onClick={b.vider}>Repartir de zéro</button></Note>}
      {type === 'tache' && <>{champ('tache', 'titre', { placeholder: 'Appeler, réserver, choisir…' })}{champ('tache', 'assignee')}{champ('tache', 'echeance')}{champ('tache', 'prestataire_id')}{champ('tache', 'notes', { lignes: 2 })}</>}
      {type === 'rendezvous' && <>{champ('rendezvous', 'titre', { placeholder: 'Visite, dégustation, essayage…' })}<div className="deux">{champ('rendezvous', 'le')}{champ('rendezvous', 'heure')}</div>{champ('rendezvous', 'lieu')}{champ('rendezvous', 'prestataire_id')}</>}
      {type === 'prestataire' && <>{champ('prestataire', 'nom')}{categorie}{champ('prestataire', 'ville')}{champ('prestataire', 'site', { placeholder: 'https://' })}{champ('prestataire', 'notes', { lignes: 2 })}</>}
      {type === 'decision' && <>{champ('decision', 'question', { placeholder: 'Orchestre ou playlist ?' })}<Etiquette id="options" libelle="Options, une par ligne" aide="Laissez vide pour un simple oui ou non."><textarea id="options" rows={3} value={v.options ?? ''} onChange={(x) => b.changer({ options: x.target.value })} /></Etiquette>{champ('decision', 'echeance')}{champ('decision', 'independant', { libelle: 'Répondre chacun de son côté', aide: 'Les avis se découvrent quand vous avez répondu tous les deux.' })}</>}
      {type === 'devis' && <>{champ('devis', 'prestataire_id', { placeholder: 'Un nouveau prestataire' })}{!v.prestataire_id && <>{champ('prestataire', 'nom', { libelle: 'Son nom' })}{categorie}</>}{champ('devis', 'libelle', { placeholder: 'Formule week-end, cocktail et dîner…' })}{champ('devis', 'montant', { aide: 'Laissez vide si le prix manque ou s’il est par personne : vous le préciserez sur la fiche.' })}{champ('devis', 'ttc')}</>}
      {type === 'depense' && <>{champ('depense', 'libelle')}{champ('depense', 'montant')}{champ('depense', 'poste_id')}<Etiquette libelle="Déjà réglée ?"><Choisir libelle="Déjà réglée ?" options={[['oui', 'Oui'], ['non', 'Pas encore']] as const} valeur={v.regle} onChange={(x) => b.changer({ regle: x })} /></Etiquette>{v.regle === 'oui' ? <>{champ('paiement', 'payeur')}{champ('depense', 'date', { libelle: 'Réglée le' })}</> : champ('paiement', 'prevu_le')}</>}
      {type === 'invite' && <><Etiquette id="prenoms" libelle="Prénoms *" aide="Plusieurs à la fois : séparez par des virgules. Ajoutez (enfant) ou (bébé) si besoin."><textarea id="prenoms" rows={2} value={v.prenoms ?? ''} onChange={(x) => b.changer({ prenoms: x.target.value, sur: undefined })} placeholder="Hélène, Marc, Lou (enfant)" /></Etiquette>{champ('invite', 'nom', { libelle: 'Nom de famille' })}{champ('invite', 'foyer_id', { libelle: 'Foyer existant' })}{!v.foyer_id && <Etiquette id="nf" libelle="Nouveau foyer"><input id="nf" value={v.nom_foyer ?? ''} placeholder="Rempli tout seul si vide" onChange={(x) => b.changer({ nom_foyer: x.target.value })} /></Etiquette>}{champ('invite', 'cote')}
        <Etiquette libelle="Invités à" aide="Chacun répondra moment par moment."><Choisir plusieurs libelle="Invités à" options={ms.map((x) => [x.id, x.data.nom] as const)} valeur={(v.moments as string[]) ?? ms.map((x) => x.id)} onChange={(k) => { const l = (v.moments as string[]) ?? ms.map((x) => x.id); b.changer({ moments: l.includes(k) ? l.filter((x) => x !== k) : [...l, k] }); }} /></Etiquette></>}
      {['devis', 'depense', 'prestataire'].includes(type) && <div className="joindre"><BoutonFichier petit libelle={type === 'devis' ? 'Photo ou PDF du devis' : type === 'depense' ? 'Justificatif' : 'Photos'} onFichiers={(f) => joindre([...fichiers, ...f])} />{fichiers.length > 0 && <span>{fichiers.map((f) => f.name).join(', ')}</span>}</div>}
      {m && <Note genre="alerte">{m}</Note>}
      <div className="actions">{retour && <Bouton genre="texte" icone={<ArrowLeft />} onClick={retour}>Autre chose</Bouton>}<Bouton genre="plein" type="submit">Ajouter</Bouton></div>
    </form>
  );
}
