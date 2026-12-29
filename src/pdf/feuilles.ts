import { lireFichier } from '../donnees/carnet.ts';
import { dateLongue, dateMoyenne, euros, heureFr, pluriel } from '../domaine/format.ts';
import { contactsUtiles, derouler, enHeure, lieuEtape, pourTemoins } from '../domaine/jourj.ts';
import { feuillePlacement, feuilleTraiteur } from '../domaine/exports.ts';
import { fiche, projet, toutes, type Etat, type Fiche } from '../domaine/types.ts';
import { couleur, GRIS, Papier } from './papier.ts';

const depart = (e: Etat) => ({ encres: [e.membres.find((m) => m.profil === 'Rebecca')?.encre ?? '#C2452D', e.membres.find((m) => m.profil === 'Laurent')?.encre ?? '#2B4A9B'] as [string, string], accent: projet(e)?.data.accent ?? '#7A3560' });
export async function pdfTraiteur(e: Etat, moment: string, o: { besoins: string[]; noms: boolean }): Promise<Blob> {
  const f = feuilleTraiteur(e, moment, o); const p = await Papier.ouvrir(`Pour le traiteur, ${f.titre.toLowerCase()}`, depart(e));
  p.titre(`${f.titre} : pour le traiteur`, [f.date && dateLongue(f.date), f.lieu].filter(Boolean).join(', '));
  p.section('Quantités'); for (const l of f.lignes) p.ligne({ titre: l.libelle, droite: l.valeur }); if (f.aConfirmer) p.ligne({ titre: 'Réponses encore attendues', detail: 'Non comptées ci-dessus', droite: String(f.aConfirmer) });
  if (f.menus.length) { p.section('Menus'); for (const m of f.menus) p.ligne({ titre: m.nom, droite: String(m.nombre) }); }
  for (const c of f.choix) { p.section(c.service); for (const x of c.options) p.ligne({ titre: x.nom, droite: String(x.nombre) }); }
  if (f.besoins.length) { p.section('Besoins alimentaires transmis'); for (const b of f.besoins) p.ligne({ titre: b.qui, detail: b.quoi }); }
  return p.finir();
}
export async function pdfPlacement(e: Etat, moment: string): Promise<Blob> {
  const m = fiche(e, 'moment', moment); const p = await Papier.ouvrir(`Plan de table, ${m?.data.nom.toLowerCase() ?? ''}`, depart(e)); p.titre('Plan de table', [m?.data.nom, m?.data.date && dateLongue(m.data.date)].filter(Boolean).join(', '));
  for (const t of feuillePlacement(e, moment)) { p.section(`${t.table} (${t.personnes.length})`); for (const x of t.personnes) p.ligne({ titre: x }); if (!t.personnes.length) p.ligne({ titre: 'Personne pour l’instant' }); }
  return p.finir();
}
export async function pdfJourJ(e: Etat, temoins: boolean): Promise<Blob> {
  const d = projet(e)?.data.date; const p = await Papier.ouvrir(temoins ? 'Le jour J, pour les témoins' : 'Le jour J', depart(e)); p.titre('Le jour J', [d && dateLongue(d), temoins ? 'feuille des témoins' : 'notre feuille'].filter(Boolean).join(', '));
  for (const j of derouler(e, temoins)) {
    if (j.jour && j.jour !== d) p.section(dateLongue(j.jour)); else p.section('Le déroulé');
    for (const c of j.creneaux) { const x = temoins ? pourTemoins(c.etape) : c.etape.data; const notes = temoins ? undefined : c.etape.data.notes;
      p.ligne({ marge: x.debut ? heureFr(x.debut) : '', titre: x.titre, detail: [lieuEtape(e, c.etape), x.responsable, x.contact, c.depart !== null && c.depart !== undefined ? `partir à ${heureFr(enHeure(c.depart))}` : null, x.duree ? `${x.duree} min` : null].filter(Boolean).join(', ') + (x.repli ? `\nEn repli : ${x.repli}` : '') + (notes ? `\n${notes}` : ''), case: false }); }
  }
  const s = [...toutes(e, 'invite').filter((i) => i.data.temoin).map((i) => ({ nom: `${i.data.prenom} ${i.data.nom ?? ''}`.trim(), role: 'témoin', telephone: undefined as string | undefined, contact: undefined as string | undefined })), ...contactsUtiles(e)];
  if (s.length) { p.section('Contacts utiles'); for (const x of s) p.ligne({ titre: x.nom, detail: [x.role, x.contact].filter(Boolean).join(', '), droite: x.telephone ?? '' }); }
  return p.finir();
}
export async function pdfPlanche(e: Etat, pl: Fiche<'planche'>, o: { notes: boolean; quantites: boolean }): Promise<Blob> {
  const p = await Papier.ouvrir(`${pl.data.nom}, planche d’inspiration`, depart(e)); p.titre(pl.data.nom, pl.data.ambiance);
  const pal = pl.data.palette ?? []; if (pal.length) { p.place(84); const l = Math.min(70, p.largeur / pal.length); pal.forEach((c, i) => { p.page.drawRectangle({ x: p.x + i * l, y: p.y - 52, width: l, height: 52, color: couleur(c) }); p.page.drawText(c.toUpperCase(), { x: p.x + i * l + 2, y: p.y - 64, size: 7.5, font: p.p.texte, color: GRIS }); }); p.y -= 80; }
  const parts = ([['Fleurs', 'fleurs'], ['Matières', 'matieres'], ['Lumière', 'lumiere'], ['Tables', 'tables'], ['Tenues', 'tenues'], ['Papeterie', 'papeterie']] as const).filter(([, k]) => pl.data[k]);
  if (parts.length) { p.section('En quelques mots'); for (const [l, k] of parts) p.ligne({ titre: l, detail: pl.data[k] }); }
  const ims = toutes(e, 'inspiration').filter((i) => i.data.planche_id === pl.id); const avec = ims.filter((i) => i.data.image_id && fiche(e, 'document', i.data.image_id));
  if (avec.length) {
    p.nouvelle(); p.y -= 6; const lc = (p.largeur - 14) / 2; let col = 0; let hauts = [p.y, p.y];
    for (const i of avec) {
      const d = fiche(e, 'document', i.data.image_id)!; let im = null; try { im = await p.image(await (await lireFichier(d.data.chemin)).arrayBuffer(), d.data.mime ?? 'image/jpeg'); } catch { /* image absente hors ligne */ } if (!im) continue;
      const h = Math.min(260, (im.height / im.width) * lc); const l = (im.width / im.height) * h; const note = o.notes ? [i.data.titre, i.data.note].filter(Boolean).join(' : ') : i.data.titre ?? ''; const lignes = note ? p.couper(note, lc, { taille: 9 }) : [];
      col = hauts[0] >= hauts[1] ? 0 : 1; if (hauts[col] - h - lignes.length * 12 - 20 < 58) { p.nouvelle(); hauts = [p.y, p.y]; col = 0; }
      const x = p.x + col * (lc + 14); p.page.drawImage(im, { x, y: hauts[col] - h, width: l, height: h }); let y = hauts[col] - h - 3; for (const t of lignes) { y -= 12; p.page.drawText(t, { x, y, size: 9, font: p.p.texte, color: GRIS }); } hauts[col] = y - 14;
    }
    p.y = Math.min(...hauts);
  }
  const sans = ims.filter((i) => !avec.includes(i)); if (sans.length) { p.section('Et aussi'); for (const i of sans) p.ligne({ titre: i.data.titre ?? 'Inspiration', detail: [o.notes ? i.data.note : null, i.data.source_url].filter(Boolean).join('\n') }); }
  if (o.quantites) { const t = toutes(e, 'tache').filter((x) => ims.some((i) => i.id === x.data.inspiration_id) && x.data.statut !== 'sans_objet'); if (t.length) { p.section('Quantités envisagées'); for (const x of t) p.ligne({ titre: x.data.titre, droite: x.data.quantite ? String(x.data.quantite) : '' }); } }
  return p.finir();
}
export async function pdfBudget(e: Etat): Promise<Blob> {
  const { calculerBudget, LIBELLE_SOURCE, echeances } = await import('../domaine/budget.ts'); const b = calculerBudget(e); const p = await Papier.ouvrir('Notre budget', depart(e)); p.titre('Notre budget', b.scenario ? `Scénario : ${b.scenario.data.nom}` : undefined);
  p.section('En résumé'); for (const [l, v] of [['Plafond', b.plafond], ['Réserve pour imprévus', b.reserve], ['Prévision totale', b.prevision], ['Marge estimée', b.marge], ['Engagé', b.engage], ['Payé', b.paye], ['Solde engagé à régler', b.solde]] as const) p.ligne({ titre: l, droite: euros(v) });
  if (b.sansChiffre.length) p.ligne({ titre: `${pluriel(b.sansChiffre.length, 'poste')} sans chiffre`, detail: b.sansChiffre.join(', ') });
  p.section('Par poste'); for (const l of b.postes) p.ligne({ titre: l.nom, detail: [LIBELLE_SOURCE[l.source], l.enveloppe !== null && `enveloppe ${euros(l.enveloppe)}`].filter(Boolean).join(', '), droite: euros(l.prevision) });
  const ec = echeances(e); if (ec.length) { p.section('À régler'); for (const x of ec) p.ligne({ titre: x.depense.data.libelle, detail: [x.paiement.data.libelle, x.paiement.data.prevu_le && dateMoyenne(x.paiement.data.prevu_le)].filter(Boolean).join(', '), droite: euros(x.paiement.data.montant) }); }
  return p.finir();
}
