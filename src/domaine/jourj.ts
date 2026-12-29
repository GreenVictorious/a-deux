import { fiche, projet, toutes, type Etat, type Fiche } from './types.ts';

export type Etape = Fiche<'deroule'>;
export const enMinutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
export const enHeure = (m: number) => { const x = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
export type Creneau = { etape: Etape; debut: number | null; fin: number | null; depart: number | null; tension?: string };

/** Le déroulé trié, avec l'heure de départ et les enchaînements impossibles. Après minuit reste le même soir. */
export function derouler(e: Etat, temoins = false): { jour: string | null; creneaux: Creneau[] }[] {
  const jourJ = projet(e)?.data.date ?? null;
  const parJour = new Map<string | null, Creneau[]>();
  for (const x of toutes(e, 'deroule')) {
    if (temoins && x.data.public === 'nous') continue;
    const j = x.data.jour ?? jourJ;
    let debut = x.data.debut ? enMinutes(x.data.debut) : null;
    if (debut !== null && debut < 300) debut += 1440;
    parJour.set(j, [...(parJour.get(j) ?? []), { etape: x, debut, fin: debut === null ? null : debut + (x.data.duree ?? 0), depart: debut === null || !x.data.trajet ? null : debut - x.data.trajet - (x.data.marge ?? 0) }]);
  }
  return [...parJour].sort(([a], [b]) => (a ?? '9').localeCompare(b ?? '9')).map(([jour, l]) => {
    const creneaux = l.sort((a, b) => (a.debut ?? 9999) - (b.debut ?? 9999));
    for (const [i, c] of creneaux.entries()) {
      const memes = creneaux.slice(0, i).filter((p) => p.fin !== null && p.etape.data.responsable && p.etape.data.responsable === c.etape.data.responsable);
      const avant = memes.at(-1);
      const besoin = c.depart ?? c.debut;
      if (avant?.fin != null && besoin !== null && avant.fin > besoin) c.tension = `${c.etape.data.responsable} est encore sur « ${avant.etape.data.titre} » jusqu’à ${enHeure(avant.fin).replace(':', ' h ')}`;
    }
    return { jour, creneaux };
  });
}
/** Ce que les témoins ont le droit de voir : ni budget, ni notes privées. */
export const pourTemoins = (x: Etape) => ({
  titre: x.data.titre, debut: x.data.debut, duree: x.data.duree, lieu: x.data.lieu, responsable: x.data.responsable, contact: x.data.contact, trajet: x.data.trajet, marge: x.data.marge, repli: x.data.repli,
});
export const contactsUtiles = (e: Etat) =>
  toutes(e, 'prestataire').filter((p) => p.data.statut === 'retenu').map((p) => ({ nom: p.data.nom, role: p.data.categorie, contact: p.data.contact_nom, telephone: p.data.telephone }));

export const ETAPES_DEPART: { titre: string; debut: string; duree: number; genre: Etape['data']['genre'] }[] = [
  { titre: 'Installation et livraisons', debut: '09:00', duree: 180, genre: 'installation' },
  { titre: 'Préparatifs et coiffure', debut: '10:00', duree: 180, genre: 'preparatifs' },
  { titre: 'Mairie', debut: '14:30', duree: 45, genre: 'ceremonie' },
  { titre: 'Cérémonie', debut: '16:00', duree: 60, genre: 'ceremonie' },
  { titre: 'Photos de groupe', debut: '17:00', duree: 45, genre: 'photo' },
  { titre: 'Vin d’honneur', debut: '17:30', duree: 150, genre: 'repas' },
  { titre: 'Dîner', debut: '20:00', duree: 150, genre: 'repas' },
  { titre: 'Ouverture du bal', debut: '22:30', duree: 240, genre: 'fete' },
  { titre: 'Rangement', debut: '03:00', duree: 60, genre: 'rangement' },
];
export const lieuEtape = (e: Etat, x: Etape) => x.data.lieu ?? fiche(e, 'prestataire', x.data.prestataire_id)?.data.nom;
