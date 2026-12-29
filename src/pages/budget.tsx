import { useState } from 'react';
import { Check, ChevronRight, FileDown, Plus, Trash2, Undo2 } from 'lucide-react';
import { agir, etatCourant, useEtat } from '../donnees/carnet.ts';
import { useBrouillon } from '../donnees/brouillons.ts';
import { aPlanifier, calculerBudget, HYPOTHESE_REPARTITION, LIBELLE_SOURCE, paiementsDe, payeSur, proposerEnveloppes, sortiesParMois, type Budget, type Explication, type LignePoste } from '../domaine/budget.ts';
import { aujourdhui, dateCourte, dateMoyenne, dateRelative, euros, mois, pluriel } from '../domaine/format.ts';
import { annulerDepense, creer, modifier, repartirBudget, supprimer, supprimerAvecSuite, uid } from '../domaine/metier.ts';
import { fiche, monProfil, projet, toutes, type Fiche } from '../domaine/types.ts';
import { Ajouter } from '../ui/ajouter.tsx';
import { Bouton, BoutonIcone, Confirmer, cx, Feuille, Ligne, Liste, Note, Page, Section, Vide } from '../ui/base.tsx';
import { Champ, ChampNeuf } from '../ui/champs.tsx';
import { direAvecRetour } from '../ui/messages.ts';
import { BoutonsPdf } from '../ui/partager.tsx';
import { Pieces } from '../ui/pieces.tsx';
import { aller, useRoute } from '../ui/route.ts';
import { DateMarge } from './accueil.tsx';
import { Scenarios } from './scenarios.tsx';

export function PageBudget() {
  const r = useRoute(); const e = useEtat(); const [, vue, id] = r.chemin;
  if (vue === 'scenarios') return <Scenarios id={id} />;
  if (vue === 'depense') { const d = fiche(e, 'depense', id); return d ? <Depense key={d.id} d={d} /> : <Page titre="Dépense introuvable" retour="#/budget"><Vide titre="Cette dépense n’existe plus." /></Page>; }
  return <Vue />;
}
/** Un chiffre se touche : il dit de quoi il est fait. */
export function Expliquer({ x, onFermer }: { x: Explication; onFermer: () => void }) {
  const e = useEtat();
  return <Feuille titre={x.titre} onFermer={onFermer}><p className="grand-montant">{euros(x.total)}</p><p className="discret">{x.phrase}</p><ul className="compte-lignes">{x.lignes.map((l, i) => { const f = l.ficheId ? e.fiches.get(l.ficheId) : undefined; const lien = f?.type === 'depense' ? `#/budget/depense/${f.id}` : null; return <li key={i} className={cx(l.montant === null && 'inconnu')}><span>{lien ? <a href={lien}>{l.libelle}</a> : l.libelle}{l.note && <small>{l.note}</small>}</span><b className="montant">{l.montant === null ? 'pas de chiffre' : euros(l.montant)}</b></li>; })}</ul></Feuille>;
}
/** La règle graduée : plafond, réserve, prévu, engagé, payé, sur une même échelle. */
function Regle({ b, ouvrir }: { b: Budget; ouvrir: (k: keyof Budget['explications']) => void }) {
  const max = Math.max(b.plafond ?? 0, b.prevision + b.reserve, b.engage, 1); const p = (n: number) => `${Math.max(0, Math.min(100, (n / max) * 100))}%`;
  return <div className="regle-budget">
    <div className="regle" aria-hidden><i className="prevu" style={{ width: p(b.prevision) }} /><i className="engage" style={{ width: p(b.engage) }} /><i className="paye" style={{ width: p(b.paye) }} />{b.plafond !== null && b.reserve > 0 && <i className="reserve" style={{ left: p(b.plafond - b.reserve), width: p(b.reserve) }} />}{b.plafond !== null && <i className="plafond" style={{ left: p(b.plafond) }} />}</div>
    <dl className="chiffres">{([['prevision', 'Prévu', b.prevision], ['engage', 'Engagé', b.engage], ['paye', 'Payé', b.paye], ['solde', 'Reste dû', b.solde]] as const).map(([k, l, v]) => <div key={k} className={k}><dt>{l}</dt><dd><button type="button" onClick={() => ouvrir(k)} className="montant">{euros(v)}</button></dd></div>)}</dl>
  </div>;
}
function Vue() {
  const e = useEtat(); const b = calculerBudget(e); const [x, expliquer] = useState<Explication | null>(null); const [regler, reglage] = useState(false); const [ajout, ajouter] = useState(false); const [poste, ouvrir] = useState<string | null>(null); const [contrib, contribuer] = useState(false); const [pdf, exporter] = useState(false);
  const mm = sortiesParMois(e); const plan = aPlanifier(e); const vide = !b.postes.length;
  return (
    <Page titre="Budget" large actions={!vide && <Bouton petit icone={<Plus />} onClick={() => ajouter(true)}>Dépense</Bouton>}>
      {vide ? <Vide titre="Par quoi commencer ?" action={<Bouton genre="plein" onClick={() => reglage(true)}>Fixer un cadre</Bouton>}>Un plafond, une réserve et vos priorités suffisent pour proposer une première répartition. Vous pourrez tout changer.</Vide> : <>
        <div className="corps tete-budget">{b.marge === null ? <><p className="grand-montant">{euros(b.prevision)}</p><p className="discret">prévus. <button type="button" className="lien" onClick={() => reglage(true)}>Fixer un plafond</button></p></> : <button type="button" className={cx('marge-budget', b.marge < 0 && 'retard')} onClick={() => expliquer(b.explications.marge)}><span className="grand-montant">{euros(Math.abs(b.marge))}</span><span>{b.marge < 0 ? 'de trop par rapport au plafond' : 'de marge'}{b.sansChiffre.length > 0 && b.marge >= 0 && <em>, avant {pluriel(b.sansChiffre.length, 'poste')} sans chiffre</em>}</span></button>}
          <Regle b={b} ouvrir={(k) => expliquer(b.explications[k])} />
          {b.plafond !== null && <p className="discret">Plafond {euros(b.plafond)}, dont {euros(b.reserve)} de réserve. <button type="button" className="lien" onClick={() => reglage(true)}>Modifier</button></p>}
          {b.scenario && <p><a href="#/budget/scenarios">Scénario : {b.scenario.data.nom}</a></p>}</div>
        <div className="volets budget"><div>
        {mm.length > 0 && <Section titre="À payer" note={plan.length > 0 ? <>{euros(plan.reduce((s, y) => s + y.montant, 0))} engagés sans échéance : {plan.map((y, i) => <span key={y.depense.id}>{i > 0 && ', '}<a href={`#/budget/depense/${y.depense.id}`}>{y.depense.data.libelle}</a></span>)}</> : undefined}>{mm.map((g) => <div key={g.cle}><p className="corps mois"><span className={cx(g.cle === 'retard' && 'retard')}>{g.cle === 'retard' ? 'En retard' : g.cle === 'sans_date' ? 'Sans date' : mois(`${g.cle}-01`)}</span><b className="montant">{euros(g.total)}</b></p><Liste>{g.lignes.map((l) => <Ligne key={l.paiement.id} marge={<DateMarge d={l.paiement.data.prevu_le} retard={l.retard} />} titre={l.depense.data.libelle} detail={[l.paiement.data.libelle, l.paiement.data.prevu_le && dateRelative(l.paiement.data.prevu_le)].filter(Boolean).join(', ')} droite={<b className="montant">{euros(l.paiement.data.montant)}</b>} lien={`#/budget/depense/${l.depense.id}`} />)}</Liste></div>)}</Section>}
        </div><div>
        <Section titre="Par poste" action={<Bouton petit genre="texte" icone={<Plus />} onClick={() => { const n = uid(); agir([creer('poste', { nom: 'Nouveau poste', ordre: b.postes.length + 1 }, n)]); ouvrir(n); }}>Poste</Bouton>}><ul className="liste">{b.postes.map((l) => <Poste key={l.poste?.id ?? 'sans'} l={l} onOuvrir={() => l.poste && ouvrir(l.poste.id)} />)}</ul>{b.inconnus.length > 0 && <p className="corps discret espace">Suppléments encore sans prix : {b.inconnus.join(', ')}.</p>}</Section>
        </div><div>
        <Section titre="Et si…"><Liste><Ligne titre="Comparer des scénarios" detail="Un autre lieu, moins de monde au dîner, une autre formule" lien="#/budget/scenarios" chevron /></Liste></Section>
        {b.cautions.versees > 0 && <Section titre="Cautions"><p className="corps">{euros(b.cautions.dehors)} versés à récupérer{b.cautions.rendues > 0 && `, ${euros(b.cautions.rendues)} déjà rendus`}. <span className="discret">Comptées à part : ce ne sont pas des dépenses.</span></p></Section>}
        <Section titre="Contributions" action={<Bouton petit genre="texte" icone={<Plus />} onClick={() => contribuer(true)}>Ajouter</Bouton>}>{toutes(e, 'contribution').length ? <Liste>{toutes(e, 'contribution').map((c) => <Contribution key={c.id} c={c} />)}</Liste> : <p className="corps discret">Une participation de la famille se note ici. Elle n’est jamais transmise aux assistants.</p>}</Section>
        <div className="corps espace"><Bouton petit icone={<FileDown />} onClick={() => exporter(true)}>Exporter</Bouton></div>
        </div></div>
      </>}
      {x && <Expliquer x={x} onFermer={() => expliquer(null)} />}{regler && <Cadre onFermer={() => reglage(false)} />}{ajout && <Ajouter type="depense" onFermer={() => ajouter(false)} />}{poste && <FichePoste id={poste} onFermer={() => ouvrir(null)} />}{contrib && <NouvelleContribution onFermer={() => contribuer(false)} />}
      {pdf && <Feuille titre="Exporter le budget" onFermer={() => exporter(false)} pied={<BoutonsPdf nom="budget" titre="Notre budget" fabriquer={async () => (await import('../pdf/feuilles.ts')).pdfBudget(etatCourant())} />}><p>Le PDF contient les montants, les postes et les échéances. Il est fabriqué sur cet appareil. Les tableaux CSV se trouvent dans Plus, Réglages.</p></Feuille>}
    </Page>
  );
}
function Poste({ l, onOuvrir }: { l: LignePoste; onOuvrir: () => void }) {
  const [ouvert, basculer] = useState(false); const max = Math.max(l.enveloppe ?? 0, l.prevision ?? 0, 1); const depasse = l.enveloppe !== null && l.prevision !== null && l.prevision > l.enveloppe;
  return <li className={cx('poste', ouvert && 'ouvert')}>
    <button type="button" className="poste-tete" aria-expanded={ouvert} onClick={() => basculer(!ouvert)}><ChevronRight aria-hidden className="plie" /><span className="poste-nom">{l.nom}<small className={cx(`source-${l.source}`)}>{LIBELLE_SOURCE[l.source]}{depasse && <span className="retard">, {euros(l.prevision! - l.enveloppe!)} au-dessus de l’enveloppe</span>}</small></span><span className="poste-montant"><b className="montant">{l.prevision === null ? '?' : euros(l.prevision)}</b>{l.enveloppe !== null && <small className="montant">sur {euros(l.enveloppe)}</small>}</span>
      <i className="jauge" aria-hidden><i className={cx('vu', depasse && 'trop')} style={{ width: `${((l.prevision ?? 0) / max) * 100}%` }} /><i className="engage" style={{ width: `${(Math.min(l.engage, max) / max) * 100}%` }} />{l.enveloppe !== null && depasse && <i className="cap" style={{ left: `${(l.enveloppe / max) * 100}%` }} />}</i></button>
    {ouvert && <div className="poste-corps"><ul className="compte-lignes">{l.lignes.map((x, i) => <li key={i}><span>{x.ficheId && l.depenses.some((d) => d.id === x.ficheId) ? <a href={`#/budget/depense/${x.ficheId}`}>{x.libelle}</a> : x.libelle}{x.note && <small>{x.note}</small>}</span><b className="montant">{euros(x.montant)}</b></li>)}{!l.lignes.length && <li><span>Aucun chiffre pour l’instant.</span></li>}</ul>{l.notes.map((n) => <p key={n} className="discret">{n}</p>)}<div className="actions">{l.poste && <Bouton petit onClick={onOuvrir}>Modifier le poste</Bouton>}{l.poste?.data.categorie && <Bouton petit genre="texte" onClick={() => aller(`#/prestataires?cat=${encodeURIComponent(l.poste!.data.categorie!)}`)}>Voir les offres</Bouton>}</div></div>}
  </li>;
}
function FichePoste({ id, onFermer }: { id: string; onFermer: () => void }) {
  const e = useEtat(); const p = fiche(e, 'poste', id); if (!p) return null; const n = toutes(e, 'depense').filter((d) => d.data.poste_id === id).length;
  return <Feuille titre={p.data.nom} onFermer={onFermer} pied={<Bouton genre="texte" icone={<Trash2 />} disabled={n > 0} onClick={() => { direAvecRetour('Poste supprimé', agir([supprimer(p)])); onFermer(); }}>{n ? 'Contient des dépenses' : 'Supprimer'}</Bouton>}><div className="champs"><Champ f={p} cle="nom" /><Champ f={p} cle="enveloppe" aide="Ce que vous voulez y consacrer." /><Champ f={p} cle="estimation" aide="Ce que vous pensez que cela coûtera. Remplacée dès qu’un contrat est signé." /><Champ f={p} cle="estimation_source" placeholder="Prix vu sur un site, avis d’amis…" /><Champ f={p} cle="reste_a_prevoir" /><Champ f={p} cle="categorie" /><Champ f={p} cle="sans_objet" aide="Le poste sort des totaux." /></div></Feuille>;
}
/** Le cadre : plafond, réserve, puis une proposition qu'on accepte en entier ou pas. */
export function Cadre({ onFermer }: { onFermer: () => void }) {
  const e = useEtat(); const p = projet(e)?.data; const b = useBrouillon<{ plafond?: number; reserve?: number }>('cadre', { plafond: p?.plafond, reserve: p?.reserve }); const reserve = b.v.reserve ?? (b.v.plafond ? Math.round((b.v.plafond * 0.08) / 10000) * 10000 : 0); const priorites = Object.values(p?.priorites ?? {}).flat() as string[];
  const prop = b.v.plafond && reserve < b.v.plafond ? proposerEnveloppes(b.v.plafond, reserve, priorites) : []; const deja = toutes(e, 'poste').some((x) => x.data.enveloppe);
  const garder = (enveloppes: boolean) => { const pr = projet(e); direAvecRetour('Cadre enregistré', agir(enveloppes ? repartirBudget(e, b.v.plafond!, reserve, priorites) : pr ? [modifier(pr, { plafond: b.v.plafond ?? null, reserve })] : [])); b.vider(); onFermer(); };
  return <Feuille titre="Notre cadre" onFermer={onFermer} pied={<>{deja && <Bouton onClick={() => garder(false)} disabled={!b.v.plafond}>Garder mes enveloppes</Bouton>}<Bouton genre="plein" disabled={!prop.length} onClick={() => garder(true)}>{deja ? 'Refaire la répartition' : 'Utiliser cette répartition'}</Bouton></>}>
    <div className="champs"><ChampNeuf type="projet" cle="plafond" valeur={b.v.plafond} onChange={(x) => b.changer({ plafond: x as number })} aide="Le montant à ne pas dépasser, tout compris." /><ChampNeuf type="projet" cle="reserve" valeur={reserve || undefined} onChange={(x) => b.changer({ reserve: x as number })} aide="Autour de 8 % est proposé par défaut. Elle ne compte jamais comme disponible." /></div>
    {prop.length > 0 && <><h3>Une première répartition</h3><p className="discret">{HYPOTHESE_REPARTITION}{priorites.length > 0 && ` Vos priorités : ${priorites.join(', ')}.`}</p><ul className="compte-lignes">{prop.map((x) => <li key={x.nom}><span>{x.nom}</span><b className="montant">{euros(x.enveloppe)}</b></li>)}</ul></>}
  </Feuille>;
}
function Contribution({ c }: { c: Fiche<'contribution'> }) {
  const [o, ouvrir] = useState(false);
  return <><Ligne marge={<button type="button" className="coche" role="checkbox" aria-checked={!!c.data.recu_le} aria-label={`Contribution de ${c.data.de} reçue`} onClick={() => agir([modifier(c, { recu_le: c.data.recu_le ? null : aujourdhui() })])} />} titre={c.data.de} detail={c.data.recu_le ? `reçue le ${dateCourte(c.data.recu_le)}` : c.data.prevu_le ? `prévue ${dateRelative(c.data.prevu_le)}` : 'annoncée'} droite={<b className="montant">{euros(c.data.montant)}</b>} onClick={() => ouvrir(true)} />{o && <Feuille titre="Contribution" onFermer={() => ouvrir(false)} pied={<Bouton genre="texte" icone={<Trash2 />} onClick={() => { direAvecRetour('Contribution supprimée', agir([supprimer(c)])); ouvrir(false); }}>Supprimer</Bouton>}><div className="champs"><Champ f={c} cle="de" /><Champ f={c} cle="montant" /><Champ f={c} cle="prevu_le" /><Champ f={c} cle="recu_le" /><Champ f={c} cle="notes" /></div></Feuille>}</>;
}
function NouvelleContribution({ onFermer }: { onFermer: () => void }) {
  const b = useBrouillon<{ de?: string; montant?: number; prevu_le?: string }>('contribution', {}); const pret = !!b.v.de?.trim() && b.v.montant !== undefined;
  return <Feuille titre="Une contribution" onFermer={onFermer} pied={<Bouton genre="plein" disabled={!pret} onClick={() => { agir([creer('contribution', { de: b.v.de!, montant: b.v.montant!, prevu_le: b.v.prevu_le })]); b.vider(); onFermer(); }}>Ajouter</Bouton>}><div className="champs"><ChampNeuf type="contribution" cle="de" valeur={b.v.de} onChange={(x) => b.changer({ de: x as string })} /><ChampNeuf type="contribution" cle="montant" valeur={b.v.montant} onChange={(x) => b.changer({ montant: x as number })} /><ChampNeuf type="contribution" cle="prevu_le" valeur={b.v.prevu_le} onChange={(x) => b.changer({ prevu_le: x as string })} /></div></Feuille>;
}
function Depense({ d }: { d: Fiche<'depense'> }) {
  const e = useEtat(); const l = paiementsDe(e, d.id); const s = payeSur(e, d.id); const caution = d.data.nature === 'caution'; const [annule, annuler] = useState(false); const [sur, demander] = useState(false); const [ouvert, ouvrir] = useState<string | null>(null); const v = fiche(e, 'prestataire', d.data.prestataire_id);
  const reste = Math.max(0, d.data.montant - s.net); const prevu = l.filter((p) => !p.data.paye_le && p.data.sens !== 'remboursement').reduce((n, p) => n + p.data.montant, 0); const ajouter = (sens: 'sortie' | 'remboursement') => { const id = uid(); agir([creer('paiement', { depense_id: d.id, libelle: sens === 'sortie' ? (l.length ? 'Solde' : 'Paiement') : caution ? 'Caution rendue' : 'Remboursement', montant: sens === 'sortie' ? Math.max(0, reste - prevu) : caution ? s.net : 0, sens }, id)]); ouvrir(id); };
  return (
    <Page titre={d.data.libelle} retour="#/budget" surtitre={[caution ? 'Caution restituable' : fiche(e, 'poste', d.data.poste_id)?.data.nom, d.data.statut === 'annulee' && 'annulée'].filter(Boolean).join(', ')} actions={<BoutonIcone libelle="Supprimer" onClick={() => demander(true)}><Trash2 /></BoutonIcone>}>
      <div className="corps espace"><p className="grand-montant">{euros(d.data.montant)}</p><p className="discret">{caution ? (s.net > 0 ? `${euros(s.net)} à récupérer` : s.rendu > 0 ? 'Rendue en entier' : 'À verser') : <>{euros(s.net)} payés, {euros(d.data.statut === 'annulee' ? 0 : reste)} restent dus</>}{v && <> · <a href={`#/prestataires/${v.id}`}>{v.data.nom}</a></>}</p></div>
      <Section titre="Paiements" action={<Bouton petit genre="texte" icone={<Plus />} onClick={() => ajouter('sortie')}>Échéance</Bouton>}>{l.length ? <Liste>{l.map((p) => <Paiement key={p.id} p={p} ouvrir={() => ouvrir(p.id)} />)}</Liste> : <p className="corps discret">Ajoutez les échéances du contrat : l’acompte, puis le solde.</p>}{reste - prevu > 0 && d.data.statut !== 'annulee' && l.length > 0 && <p className="corps discret espace">{euros(reste - prevu)} sans échéance.</p>}{(s.sorti > 0) && <div className="corps espace"><Bouton petit icone={<Undo2 />} onClick={() => ajouter('remboursement')}>{caution ? 'Caution rendue' : 'Remboursement reçu'}</Bouton></div>}</Section>
      <Section titre="Justificatifs"><div className="corps"><Pieces lie={d.id} categorie="facture" libelle="Facture ou reçu" /></div></Section>
      <Section titre="Détails"><div className="corps champs"><Champ f={d} cle="libelle" /><Champ f={d} cle="montant" /><Champ f={d} cle="poste_id" /><Champ f={d} cle="nature" /><Champ f={d} cle="date" /><Champ f={d} cle="notes" />{d.data.statut !== 'annulee' && !caution && <div><Bouton petit onClick={() => annuler(true)}>Annuler cet engagement</Bouton></div>}</div></Section>
      {ouvert && fiche(e, 'paiement', ouvert) && <FichePaiement p={fiche(e, 'paiement', ouvert)!} onFermer={() => ouvrir(null)} />}{annule && <Annuler d={d} onFermer={() => annuler(false)} />}
      {sur && <Confirmer titre="Supprimer cette dépense ?" texte={l.some((p) => p.data.paye_le) ? 'Des paiements sont déjà notés. Pour garder leur trace, annulez plutôt l’engagement.' : 'Ses échéances disparaîtront avec elle.'} oui="Supprimer" danger onOui={() => { direAvecRetour('Dépense supprimée', agir(supprimerAvecSuite(e, d))); aller('#/budget', { remplacer: true }); }} onNon={() => demander(false)} />}
    </Page>
  );
}
function Paiement({ p, ouvrir }: { p: Fiche<'paiement'>; ouvrir: () => void }) {
  const e = useEtat(); const fait = !!p.data.paye_le; const rendu = p.data.sens === 'remboursement';
  const regler = () => { const s = agir([modifier(p, fait ? { paye_le: null } : { paye_le: aujourdhui(), payeur: p.data.payeur ?? monProfil(e) })]); if (!fait) direAvecRetour(rendu ? 'Remboursement noté' : 'Paiement noté comme réglé', s); };
  return <Ligne marge={<button type="button" className="coche" role="checkbox" aria-checked={fait} aria-label={`${p.data.libelle ?? 'Paiement'} réglé`} onClick={regler} />} titre={p.data.libelle ?? (rendu ? 'Remboursement' : 'Paiement')} detail={fait ? `${rendu ? 'reçu' : 'réglé'} le ${dateMoyenne(p.data.paye_le!)}${p.data.payeur ? `, ${p.data.payeur}` : ''}` : p.data.prevu_le ? <span className={cx(p.data.prevu_le < aujourdhui() && 'retard')}>{dateMoyenne(p.data.prevu_le)}, {dateRelative(p.data.prevu_le)}</span> : 'sans date'} droite={<b className="montant">{rendu ? '+ ' : ''}{euros(p.data.montant)}</b>} onClick={ouvrir} />;
}
function FichePaiement({ p, onFermer }: { p: Fiche<'paiement'>; onFermer: () => void }) {
  return <Feuille titre={p.data.libelle ?? 'Paiement'} onFermer={onFermer} pied={<><Bouton genre="texte" icone={<Trash2 />} onClick={() => { direAvecRetour('Échéance supprimée', agir([supprimer(p)])); onFermer(); }}>Supprimer</Bouton><Bouton genre="plein" icone={<Check />} onClick={onFermer}>Terminé</Bouton></>}><Note>Le carnet note les paiements. Il n’en déclenche aucun et ne garde aucune carte bancaire.</Note><div className="champs"><Champ f={p} cle="libelle" /><Champ f={p} cle="montant" />{p.data.sens !== 'remboursement' && <Champ f={p} cle="prevu_le" />}<Champ f={p} cle="paye_le" /><Champ f={p} cle="payeur" /></div><Pieces lie={p.id} categorie="facture" libelle="Justificatif" /></Feuille>;
}
function Annuler({ d, onFermer }: { d: Fiche<'depense'>; onFermer: () => void }) {
  const e = useEtat(); const s = payeSur(e, d.id); const [frais, poser] = useState<number>(0); const [recu, recevoir] = useState<string | undefined>(); const rendu = Math.max(0, s.net - frais);
  return <Feuille titre="Annuler cet engagement" onFermer={onFermer} pied={<Bouton genre="plein" onClick={() => { direAvecRetour('Engagement annulé', agir(annulerDepense(e, d, frais, recu))); onFermer(); }}>Annuler l’engagement</Bouton>}>
    <p>Les paiements déjà faits restent dans l’historique. Les échéances à venir disparaissent. Rien n’est envoyé au prestataire.</p><ChampNeuf type="depense" cle="montant" libelle="Frais d’annulation retenus" valeur={frais || undefined} onChange={(x) => poser((x as number) ?? 0)} aide="D’après votre contrat. Laissez vide s’il n’y en a pas." />
    {s.net > 0 && <><Note>{euros(s.net)} déjà versés. {rendu ? `${euros(rendu)} doivent vous revenir` : 'Rien ne vous revient'}{frais > s.net && `, et ${euros(frais - s.net)} restent à payer`}.</Note>{rendu > 0 && <ChampNeuf type="paiement" cle="paye_le" libelle="Remboursé le" valeur={recu} onChange={(x) => recevoir(x as string)} aide="Laissez vide tant que l’argent n’est pas arrivé." />}</>}
  </Feuille>;
}
