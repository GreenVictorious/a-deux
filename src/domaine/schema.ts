/**
 * Le schéma du carnet : la seule définition des fiches.
 *
 * Tout en découle : les types TypeScript, la validation dans l'app, la validation SQL
 * (`npm run schema` écrit une migration à partir de ce fichier), les formulaires,
 * et ce qu'un assistant a le droit de lire ou d'écrire.
 *
 * `ia: false`   → ce champ n'est jamais transmis à un assistant.
 * `decisif`     → modifier ce champ invite à revoir un accord déjà donné.
 */

type Commun = { l: string; requis?: true; ia?: false; decisif?: true; aide?: string };
type Valeurs = Record<string, string>;

export type Spec =
  | (Commun & { t: 'texte' | 'long' | 'url' | 'couleur'; max?: number })
  | (Commun & { t: 'date' | 'heure' | 'instant' | 'bool' })
  | (Commun & { t: 'entier' | 'centimes'; min?: number; max?: number })
  | (Commun & { t: 'choix'; valeurs: Valeurs })
  | (Commun & { t: 'ref' | 'refs'; vers: string })
  | (Commun & { t: 'liste'; max?: number })
  | (Commun & { t: 'carte'; de: Spec })
  | (Commun & { t: 'json'; max?: number; _?: unknown });

type Opt = Omit<Commun, 'l'>;
const simple = <const T extends string, M extends Opt>(t: T) =>
  <const O extends M>(l: string, o?: O) => ({ t, l, ...o }) as unknown as { t: T; l: string } & O;
const texte = simple<'texte', Opt & { max?: number }>('texte');
const long = simple<'long', Opt & { max?: number }>('long');
const url = simple<'url', Opt>('url');
const couleur = simple<'couleur', Opt>('couleur');
const date = simple<'date', Opt>('date');
const heure = simple<'heure', Opt>('heure');
const bool = simple<'bool', Opt>('bool');
const entier = simple<'entier', Opt & { min?: number; max?: number }>('entier');
const liste = simple<'liste', Opt & { max?: number }>('liste');
const centimes = <const O extends Opt>(l: string, o?: O) => ({ t: 'centimes', l, min: 0, ...o }) as unknown as { t: 'centimes'; l: string; min: number } & O;
const choix = <const V extends Valeurs, const O extends Opt>(l: string, valeurs: V, o?: O) => ({ t: 'choix', l, valeurs, ...o }) as unknown as { t: 'choix'; l: string; valeurs: V } & O;
const ref = <const O extends Opt>(l: string, vers: string, o?: O) => ({ t: 'ref', l, vers, ...o }) as unknown as { t: 'ref'; l: string; vers: string } & O;
const refs = <const O extends Opt>(l: string, vers: string, o?: O) => ({ t: 'refs', l, vers, ...o }) as unknown as { t: 'refs'; l: string; vers: string } & O;
const carte = <D extends Spec>(l: string, de: D, o: Opt = {}) => ({ t: 'carte' as const, l, de, ...o });
const json = <T>(l: string, o: Opt & { max?: number } = {}) =>
  ({ t: 'json' as const, l, ...o }) as Commun & { t: 'json'; max?: number; _?: T };

export const PROFILS = ['Rebecca', 'Laurent'] as const;
export type Profil = (typeof PROFILS)[number];

const RESPONSABLE = { Rebecca: 'Rebecca', Laurent: 'Laurent', Ensemble: 'Ensemble' } as const;
const PAYEUR = { Rebecca: 'Rebecca', Laurent: 'Laurent', Ensemble: 'Ensemble', Autre: 'Autre' } as const;
const COTE = { Rebecca: 'Côté Rebecca', Laurent: 'Côté Laurent', Ensemble: 'Les deux' } as const;
const OUI_NON = { oui: 'Oui', non: 'Non' } as const;

export const PRESENCES = {
  non_invite: 'Non invité',
  a_inviter: 'À inviter',
  en_attente: 'En attente',
  present: 'Présent',
  absent: 'Absent',
} as const;
export type Presence = keyof typeof PRESENCES;

/** Ce qu'une offre peut inclure, et que l'on compare ligne à ligne. */
export const PRESTATIONS = {
  personnel: 'Personnel',
  service: 'Service',
  boissons: 'Boissons',
  mobilier: 'Tables et chaises',
  vaisselle: 'Vaisselle et nappage',
  bouchon: 'Droit de bouchon',
  heures_sup: 'Heures supplémentaires',
  menage: 'Ménage',
  livraison: 'Livraison',
  couchages: 'Couchages',
  brunch: 'Brunch du lendemain',
} as const;
export type Prestation = keyof typeof PRESTATIONS;

export const CATEGORIES = [
  'Lieu', 'Traiteur', 'Photographe', 'Vidéaste', 'DJ', 'Musiciens', 'Fleuriste', 'Hébergement', 'Transport',
  'Pâtissier', 'Tenue', 'Coiffure et maquillage', 'Location', 'Papeterie', 'Officiant', 'Alliances',
] as const;

const CHOIX_PRESENCE = choix('Présence', PRESENCES);
const CHOIX_PRESTATION = choix('Prestation', { inclus: 'Inclus', en_sus: 'En sus', absent: 'Non proposé' });

export type TarifMoment = {
  moment_id: string;
  adulte?: number | null;
  enfant?: number | null;
  prestataire?: number | null;
  minimum?: number | null;
  minimum_base?: 'adultes' | 'couverts';
};
export type Effectif = { adultes: number; enfants: number };
export type ServiceMenu = { cle: string; nom: string; options: { cle: string; nom: string }[] };
export type OptionDecision = { cle: string; libelle: string; detail?: string; fiche_id?: string };
export type SourceDevis = { champ: string; passage?: string; page?: string };

export type DefType = {
  l: string;
  pluriel: string;
  titre: string;
  champs: Record<string, Spec>;
  /** Accès des assistants. `creer` et `modifier` = écriture directe ; le reste passe par une validation humaine. */
  ia: { lire: boolean; creer?: true; modifier?: string[]; interdits?: Record<string, string[]> };
};
const type = <const C>(d: Omit<DefType, 'champs'> & { champs: C }) => d;

export const TYPES = {
  projet: type({
    l: 'Projet', pluriel: 'Projet', titre: 'secteur', ia: { lire: true },
    champs: {
      date: date('Date du mariage', { decisif: true }),
      periode: texte('Période envisagée', { aide: 'Par exemple « fin de printemps 2028 »' }),
      periode_debut: date('Au plus tôt'),
      periode_fin: date('Au plus tard'),
      secteur: texte('Secteur de recherche'),
      effectif_min: entier('Effectif bas', { min: 0, max: 2000 }),
      effectif_max: entier('Effectif haut', { min: 0, max: 2000 }),
      plafond: centimes('Plafond'),
      reserve: centimes('Réserve pour imprévus'),
      ceremonies: liste('Cérémonies'),
      prestations: liste('Prestations envisagées'),
      priorites: carte('Priorités', { t: 'liste', l: 'Priorités' } as const),
      mairie: texte('Mairie concernée'),
      accent: couleur('Couleur d’accent', { ia: false }),
      scenario_actif: ref('Scénario actif', 'scenario'),
      hypotheses: long('Hypothèses de répartition'),
      accueil_fait: bool('Accueil terminé', { ia: false }),
    },
  }),

  moment: type({
    l: 'Moment', pluriel: 'Moments', titre: 'nom', ia: { lire: true },
    champs: {
      nom: texte('Nom', { requis: true, max: 80 }),
      genre: choix('Nature', {
        mairie: 'Mairie', ceremonie: 'Cérémonie', cocktail: 'Vin d’honneur', diner: 'Dîner', soiree: 'Soirée', brunch: 'Brunch', autre: 'Autre',
      }),
      date: date('Date'),
      debut: heure('Début'),
      fin: heure('Fin'),
      lieu_id: ref('Lieu', 'prestataire'),
      lieu: texte('Lieu (texte libre)'),
      repas: choix('Repas', { aucun: 'Pas de repas', cocktail: 'Pièces cocktail', assis: 'Repas assis', buffet: 'Buffet' }),
      ordre: entier('Ordre'),
      notes: long('Notes'),
    },
  }),

  foyer: type({
    l: 'Foyer', pluriel: 'Foyers', titre: 'nom', ia: { lire: true },
    champs: {
      nom: texte('Nom du foyer', { requis: true, max: 120 }),
      cote: choix('Côté', COTE),
      adresse: long('Adresse', { ia: false }),
      email: texte('Courriel', { ia: false }),
      telephone: texte('Téléphone', { ia: false }),
      invitation_le: date('Invitation envoyée le'),
      relance_le: date('Relancer le'),
      notes: long('Notes', { ia: false }),
    },
  }),

  invite: type({
    l: 'Invité', pluriel: 'Invités', titre: 'prenom', ia: { lire: true },
    champs: {
      prenom: texte('Prénom', { requis: true, max: 80 }),
      nom: texte('Nom', { max: 80 }),
      foyer_id: ref('Foyer', 'foyer'),
      categorie: choix('Âge', { adulte: 'Adulte', enfant: 'Enfant', bebe: 'Bébé' }, { requis: true }),
      accompagnant: bool('Accompagnant encore anonyme'),
      cote: choix('Côté', COTE),
      temoin: bool('Témoin'),
      presences: carte('Présence', CHOIX_PRESENCE),
      menus: carte('Menu', ref('Menu', 'menu')),
      choix: carte('Choix par service', texte('Choix')),
      tables: carte('Table', ref('Table', 'table')),
      chaise_haute: bool('Chaise haute'),
      place_assise: bool('Place assise indispensable'),
      acces: long('Besoin d’accès', { ia: false }),
      hebergement: choix('Hébergement', { non_demande: 'Non demandé', a_trouver: 'À trouver', reserve: 'Réservé', autonome: 'S’en occupe' }),
      hebergement_id: ref('Hébergement réservé', 'prestataire'),
      transport: choix('Transport', { autonome: 'Autonome', navette: 'Navette', covoiturage: 'Covoiturage', a_organiser: 'À organiser' }),
      notes: long('Notes', { ia: false }),
    },
  }),

  sante: type({
    l: 'Besoin alimentaire', pluriel: 'Besoins alimentaires', titre: 'libelle', ia: { lire: false },
    champs: {
      invite_id: ref('Invité', 'invite', { requis: true }),
      nature: choix('Nature', { preference: 'Préférence', allergie: 'Allergie déclarée', a_confirmer: 'À confirmer avec le traiteur' }, { requis: true }),
      libelle: texte('Précision', { requis: true, max: 200 }),
      transmis: bool('Transmis au traiteur'),
    },
  }),

  menu: type({
    l: 'Menu', pluriel: 'Menus', titre: 'nom', ia: { lire: true },
    champs: {
      nom: texte('Nom', { requis: true, max: 100 }),
      moment_id: ref('Moment', 'moment'),
      public: choix('Pour', { adulte: 'Adultes', enfant: 'Enfants', prestataire: 'Prestataires', alternative: 'Alternative' }),
      services: json<ServiceMenu[]>('Services'),
      boissons: long('Boissons'),
      prestataire_id: ref('Traiteur', 'prestataire'),
      prix: centimes('Prix par personne', { decisif: true }),
      notes: long('Notes'),
    },
  }),

  repas_equipe: type({
    l: 'Repas d’équipe', pluriel: 'Repas d’équipe', titre: 'libelle', ia: { lire: true },
    champs: {
      libelle: texte('Équipe', { requis: true, max: 100 }),
      moment_id: ref('Moment', 'moment', { requis: true }),
      nombre: entier('Nombre de repas', { requis: true, min: 0, max: 200 }),
      prestataire_id: ref('Prestataire', 'prestataire'),
      menu_id: ref('Menu', 'menu'),
    },
  }),

  table: type({
    l: 'Table', pluriel: 'Tables', titre: 'nom', ia: { lire: true },
    champs: {
      nom: texte('Nom', { requis: true, max: 60 }),
      capacite: entier('Places', { requis: true, min: 1, max: 100 }),
      forme: choix('Forme', { ronde: 'Ronde', rectangulaire: 'Rectangulaire', banquet: 'Banquet' }),
      moment_id: ref('Moment', 'moment'),
      ordre: entier('Ordre'),
    },
  }),

  prestataire: type({
    l: 'Prestataire', pluriel: 'Prestataires', titre: 'nom',
    ia: {
      lire: true, creer: true,
      modifier: [
        'categorie', 'ville', 'adresse', 'site', 'email', 'telephone', 'contact_nom', 'source_url', 'consulte_le', 'source_nature',
        'capacite_assise', 'capacite_debout', 'exclusivite', 'plan_pluie', 'accessibilite', 'stationnement', 'traiteur_libre',
        'hebergement', 'couchages', 'heure_fin', 'nuisances', 'saison', 'distance_km', 'duree_min', 'notes', 'relance_le', 'statut',
      ],
      interdits: { statut: ['retenu', 'option'], disponibilite: ['confirmee'] },
    },
    champs: {
      nom: texte('Nom', { requis: true, max: 160 }),
      categorie: texte('Catégorie', { requis: true, max: 60 }),
      statut: choix('Où en est-on ?', {
        piste: 'Piste', a_contacter: 'À contacter', contacte: 'Contacté', visite: 'Visite prévue ou faite',
        devis_recu: 'Devis reçu', option: 'Option posée', retenu: 'Réservé', ecarte: 'Écarté',
      }),
      ville: texte('Ville', { max: 120 }),
      adresse: texte('Adresse'),
      distance_km: entier('Distance (km)', { min: 0, max: 20000 }),
      duree_min: entier('Trajet (min)', { min: 0, max: 5000 }),
      contact_nom: texte('Contact'),
      email: texte('Courriel professionnel'),
      telephone: texte('Téléphone professionnel'),
      site: url('Site officiel'),
      source_url: url('Source'),
      source_nature: choix('Nature de la source', {
        officiel: 'Site officiel', document: 'Document reçu', visite: 'Vu sur place', annuaire: 'Annuaire', recommandation: 'Recommandation', assistant: 'Assistant', recherche: 'Recherche web',
      }),
      consulte_le: date('Consulté le'),
      capacite_assise: entier('Capacité assise', { min: 0, max: 5000 }),
      capacite_debout: entier('Capacité debout', { min: 0, max: 5000 }),
      exclusivite: choix('Exclusivité', OUI_NON),
      plan_pluie: choix('Plan pluie', OUI_NON),
      accessibilite: choix('Accessible en fauteuil', OUI_NON),
      stationnement: choix('Stationnement', OUI_NON),
      traiteur_libre: choix('Traiteur libre', OUI_NON),
      hebergement: choix('Hébergement sur place', OUI_NON),
      couchages: entier('Couchages', { min: 0, max: 1000 }),
      heure_fin: heure('Fin de soirée au plus tard'),
      nuisances: texte('Nuisances, voisinage'),
      saison: texte('Saison concernée'),
      disponibilite: choix('Disponibilité', { a_verifier: 'À vérifier', confirmee: 'Confirmée', indisponible: 'Indisponible' }, { decisif: true }),
      disponibilite_le: date('Réponse datée du'),
      disponibilite_source: texte('Confirmée par'),
      visite_le: date('Visite le'),
      visite_heure: heure('Heure de visite'),
      relance_le: date('Relancer le'),
      option_expire_le: date('L’option expire le', { decisif: true }),
      photos: refs('Photos', 'document'),
      notes: long('Notes'),
    },
  }),

  question: type({
    l: 'Question', pluriel: 'Questions', titre: 'texte', ia: { lire: true, creer: true, modifier: ['reponse', 'statut'] },
    champs: {
      prestataire_id: ref('Prestataire', 'prestataire', { requis: true }),
      texte: texte('Question', { requis: true, max: 400 }),
      statut: choix('État', { ouverte: 'À poser', repondue: 'Répondue' }),
      reponse: long('Réponse'),
    },
  }),

  echange: type({
    l: 'Échange', pluriel: 'Échanges', titre: 'resume', ia: { lire: true },
    champs: {
      prestataire_id: ref('Prestataire', 'prestataire', { requis: true }),
      le: date('Date', { requis: true }),
      canal: choix('Canal', { courriel: 'Courriel', telephone: 'Téléphone', visite: 'Visite', autre: 'Autre' }),
      resume: long('Résumé', { requis: true }),
    },
  }),

  devis: type({
    l: 'Devis', pluriel: 'Devis', titre: 'libelle',
    ia: { lire: true, creer: true, interdits: { statut: ['signe', 'refuse', 'remplace'] } },
    champs: {
      prestataire_id: ref('Prestataire', 'prestataire', { requis: true }),
      libelle: texte('Formule', { max: 160 }),
      statut: choix('État', { candidat: 'Candidat', signe: 'Signé', refuse: 'Écarté', expire: 'Expiré', remplace: 'Remplacé' }),
      version: entier('Version', { min: 1 }),
      remplace_id: ref('Remplace', 'devis'),
      poste_id: ref('Poste de budget', 'poste'),
      base: choix('Base de prix', { forfait: 'Forfait', par_personne: 'Par personne' }),
      montant: centimes('Montant total', { decisif: true }),
      ttc: choix('Taxes', { ttc: 'TTC', ht: 'HT', inconnu: 'Non précisé' }),
      fixe: centimes('Part fixe', { decisif: true }),
      tarifs: json<TarifMoment[]>('Tarifs par personne', { decisif: true }),
      effectif_reference: entier('Effectif du devis', { min: 0 }),
      prestations: carte('Prestations', CHOIX_PRESTATION),
      supplements: carte('Suppléments', centimes('Supplément')),
      acompte: centimes('Acompte demandé'),
      caution: centimes('Caution restituable'),
      annulation: long('Conditions d’annulation'),
      exclusions: long('Exclusions'),
      saison: texte('Saison concernée'),
      date_prestation: date('Date de la prestation', { decisif: true }),
      recu_le: date('Reçu le'),
      valable_jusqu: date('Valable jusqu’au'),
      documents: refs('Documents', 'document', { ia: false }),
      sources: json<SourceDevis[]>('Passages sources', { ia: false }),
      incertitudes: liste('À vérifier'),
      notes: long('Notes'),
    },
  }),

  poste: type({
    l: 'Poste', pluriel: 'Postes', titre: 'nom', ia: { lire: true },
    champs: {
      nom: texte('Nom', { requis: true, max: 80 }),
      categorie: texte('Catégorie de prestataire', { max: 60 }),
      enveloppe: centimes('Enveloppe'),
      estimation: centimes('Estimation'),
      estimation_source: texte('D’où vient cette estimation ?'),
      reste_a_prevoir: centimes('Reste à prévoir en plus des engagements'),
      ordre: entier('Ordre'),
      sans_objet: bool('Sans objet'),
    },
  }),

  depense: type({
    l: 'Dépense', pluriel: 'Dépenses', titre: 'libelle', ia: { lire: true },
    champs: {
      libelle: texte('Libellé', { requis: true, max: 160 }),
      poste_id: ref('Poste', 'poste'),
      prestataire_id: ref('Prestataire', 'prestataire'),
      devis_id: ref('Devis', 'devis'),
      nature: choix('Nature', { engagement: 'Engagement', achat: 'Achat direct', caution: 'Caution restituable', frais_annulation: 'Frais d’annulation' }),
      statut: choix('État', { engagee: 'Engagée', annulee: 'Annulée' }),
      montant: centimes('Montant TTC', { requis: true, decisif: true }),
      date: date('Date'),
      justificatifs: refs('Justificatifs', 'document', { ia: false }),
      notes: long('Notes'),
    },
  }),

  paiement: type({
    l: 'Paiement', pluriel: 'Paiements', titre: 'libelle', ia: { lire: true },
    champs: {
      depense_id: ref('Dépense', 'depense', { requis: true }),
      libelle: texte('Libellé', { max: 120 }),
      sens: choix('Sens', { sortie: 'À payer', remboursement: 'Remboursement reçu' }),
      montant: centimes('Montant', { requis: true }),
      prevu_le: date('Échéance'),
      paye_le: date('Réglé le'),
      payeur: choix('Payé par', PAYEUR),
      justificatifs: refs('Justificatifs', 'document', { ia: false }),
    },
  }),

  contribution: type({
    l: 'Contribution', pluriel: 'Contributions', titre: 'de', ia: { lire: false },
    champs: {
      de: texte('De la part de', { requis: true, max: 120 }),
      montant: centimes('Montant', { requis: true }),
      prevu_le: date('Prévue le'),
      recu_le: date('Reçue le'),
      notes: long('Notes'),
    },
  }),

  scenario: type({
    l: 'Scénario', pluriel: 'Scénarios', titre: 'nom', ia: { lire: true },
    champs: {
      nom: texte('Nom', { requis: true, max: 80 }),
      notes: long('Hypothèses'),
      initial: bool('Scénario de départ'),
      effectifs: carte('Effectifs', { t: 'json', l: 'Effectif' } as Commun & { t: 'json'; _?: Effectif }),
      devis_retenus: carte('Offre retenue', ref('Devis', 'devis')),
      tarifs: carte('Tarifs modifiés', { t: 'json', l: 'Tarifs' } as Commun & { t: 'json'; _?: TarifMoment[] }),
      couts: carte('Coût supposé', centimes('Coût')),
    },
  }),

  tache: type({
    l: 'Tâche', pluriel: 'Tâches', titre: 'titre',
    ia: { lire: true, creer: true, modifier: ['titre', 'notes', 'assignee', 'echeance', 'heure', 'rappel_le', 'source_url', 'prestataire_id'] },
    champs: {
      titre: texte('Titre', { requis: true, max: 240 }),
      notes: long('Notes'),
      assignee: choix('Pour', RESPONSABLE),
      statut: choix('État', { a_faire: 'À faire', en_cours: 'En cours', faite: 'Faite', sans_objet: 'Sans objet' }),
      echeance: date('Échéance'),
      heure: heure('Heure'),
      decalage: entier('Jours par rapport au mariage'),
      fixe: bool('Date fixe, à ne jamais déplacer'),
      rappel_le: date('Rappel le'),
      phase: choix('Phase', {
        fondations: 'Poser les bases', reserver: 'Réserver l’essentiel', dessiner: 'Dessiner la fête', inviter: 'Inviter',
        affiner: 'Affiner', derniere_ligne: 'Dernière ligne droite', apres: 'Après la fête',
      }),
      depend_de: refs('Après', 'tache'),
      prestataire_id: ref('Prestataire', 'prestataire'),
      inspiration_id: ref('Inspiration', 'inspiration'),
      quantite: entier('Quantité', { min: 0 }),
      cout: centimes('Coût estimé'),
      source_url: url('Lien'),
      modele: texte('Modèle', { ia: false }),
      faite_le: date('Faite le'),
    },
  }),

  idee: type({
    l: 'Idée', pluriel: 'Idées', titre: 'titre', ia: { lire: true, creer: true, modifier: ['titre', 'notes', 'source_url'] },
    champs: {
      titre: texte('Titre', { requis: true, max: 240 }),
      notes: long('Notes'),
      source_url: url('Lien'),
      documents: refs('Photos et fichiers', 'document', { ia: false }),
      statut: choix('Rangement', { a_classer: 'À classer', gardee: 'Gardée', archivee: 'Archivée' }),
    },
  }),

  planche: type({
    l: 'Planche', pluriel: 'Planches', titre: 'nom', ia: { lire: true },
    champs: {
      nom: texte('Nom', { requis: true, max: 100 }),
      ambiance: long('L’ambiance en quelques mots'),
      palette: liste('Palette', { max: 8 }),
      typo: choix('Lettres', {
        royale: 'Anglaise royale', plume: 'Écriture à la plume', romain: 'Romain classique', affiche: 'Affiche', moderne: 'Linéale contemporaine', italique: 'Italique fine',
      }),
      motif: choix('Ornement', { sapin: 'Sapin et filets d’or', filet: 'Filet double', branche: 'Branchages', arche: 'Arche', confetti: 'Formes libres', aucun: 'Aucun' }),
      matieres: texte('Matières'),
      fleurs: texte('Fleurs'),
      lumiere: texte('Lumière'),
      tenues: texte('Tenues'),
      papeterie: texte('Papeterie'),
      tables: texte('Tables'),
      statut: choix('État', { exploration: 'À explorer', finaliste: 'Finaliste', retenue: 'Notre style', ecartee: 'Écartée' }),
      couverture_id: ref('Image de couverture', 'document', { ia: false }),
      ordre: entier('Ordre'),
      modele: texte('Modèle', { ia: false }),
    },
  }),

  inspiration: type({
    l: 'Inspiration', pluriel: 'Inspirations', titre: 'titre', ia: { lire: true, creer: true },
    champs: {
      planche_id: ref('Planche', 'planche'),
      titre: texte('Titre', { max: 160 }),
      note: long('Ce qui nous plaît'),
      genre: choix('Genre', {
        photo: 'Photo', lien: 'Lien', palette: 'Palette', typographie: 'Typographie', matiere: 'Matière', fleurs: 'Fleurs',
        lumiere: 'Lumière', tenue: 'Tenue', papeterie: 'Papeterie', table: 'Table',
      }),
      image_id: ref('Image', 'document', { ia: false }),
      source_url: url('Lien'),
      couleurs: liste('Couleurs', { max: 8 }),
      ordre: entier('Ordre'),
    },
  }),

  decision: type({
    l: 'Décision', pluriel: 'Décisions', titre: 'question', ia: { lire: true },
    champs: {
      question: texte('Ce qu’on décide', { requis: true, max: 240 }),
      sujet_id: ref('Sujet', '*'),
      options: json<OptionDecision[]>('Options'),
      independant: bool('Avis cachés jusqu’à la révélation'),
      reserve: bool('Réservé'),
      retenue: texte('Option retenue', { decisif: true }),
      echeance: date('À trancher avant le'),
      close: bool('Classée'),
      notes: long('Notes'),
    },
  }),

  document: type({
    l: 'Document', pluriel: 'Documents', titre: 'nom', ia: { lire: true },
    champs: {
      nom: texte('Nom', { requis: true, max: 200 }),
      chemin: texte('Emplacement', { requis: true, ia: false }),
      mime: texte('Format', { ia: false }),
      taille: entier('Taille', { ia: false }),
      categorie: choix('Classement', {
        photo: 'Photo', devis: 'Devis', contrat: 'Contrat', facture: 'Facture', plan: 'Plan', administratif: 'Administratif', autre: 'Autre',
      }),
      lie_id: ref('Rattaché à', '*'),
      version_de: ref('Nouvelle version de', 'document'),
    },
  }),

  deroule: type({
    l: 'Étape du jour J', pluriel: 'Déroulé', titre: 'titre', ia: { lire: true },
    champs: {
      titre: texte('Étape', { requis: true, max: 160 }),
      jour: date('Jour'),
      debut: heure('Début'),
      duree: entier('Durée (min)', { min: 0, max: 1440 }),
      lieu: texte('Lieu'),
      responsable: texte('Responsable'),
      contact: texte('Contact utile', { ia: false }),
      trajet: entier('Trajet avant (min)', { min: 0, max: 1440 }),
      marge: entier('Marge (min)', { min: 0, max: 1440 }),
      genre: choix('Nature', {
        installation: 'Installation', livraison: 'Livraison', preparatifs: 'Préparatifs', ceremonie: 'Cérémonie', repas: 'Repas',
        fete: 'Fête', photo: 'Photo', deplacement: 'Déplacement', rangement: 'Rangement',
      }),
      repli: long('Solution de repli'),
      public: choix('Visible par', { temoins: 'Nous et les témoins', nous: 'Nous seulement' }),
      notes: long('Notes privées', { ia: false }),
      prestataire_id: ref('Prestataire', 'prestataire'),
    },
  }),

  rendezvous: type({
    l: 'Rendez-vous', pluriel: 'Rendez-vous', titre: 'titre', ia: { lire: true },
    champs: {
      titre: texte('Titre', { requis: true, max: 160 }),
      le: date('Date', { requis: true }),
      heure: heure('Heure'),
      duree: entier('Durée (min)', { min: 0, max: 1440 }),
      lieu: texte('Lieu'),
      prestataire_id: ref('Prestataire', 'prestataire'),
      notes: long('Notes'),
    },
  }),
};

export type TypeFiche = keyof typeof TYPES;

type TypeDe<S> =
  S extends { t: 'choix'; valeurs: infer V } ? keyof V & string
  : S extends { t: 'entier' | 'centimes' } ? number
  : S extends { t: 'bool' } ? boolean
  : S extends { t: 'refs' | 'liste' } ? string[]
  : S extends { t: 'carte'; de: infer D } ? Record<string, TypeDe<D>>
  : S extends { t: 'json'; _?: infer J } ? J
  : string;

type Champs<T extends TypeFiche> = (typeof TYPES)[T]['champs'];
type Requis<C> = { [K in keyof C]: C[K] extends { requis: true } ? K : never }[keyof C];
export type Donnees<T extends TypeFiche> =
  { [K in keyof Champs<T> as K extends Requis<Champs<T>> ? K : never]: TypeDe<Champs<T>[K]> } &
  { [K in keyof Champs<T> as K extends Requis<Champs<T>> ? never : K]?: TypeDe<Champs<T>[K]> };

export const definition = (t: string): DefType | undefined => (TYPES as unknown as Record<string, DefType>)[t];

/** `presences.<id>` → la spécification de la valeur de la carte. */
export function specDe(t: string, cle: string): Spec | undefined {
  const champs = definition(t)?.champs;
  if (!champs) return undefined;
  const i = cle.indexOf('.');
  if (i < 0) return champs[cle];
  const c = champs[cle.slice(0, i)];
  return c?.t === 'carte' ? c.de : undefined;
}

export const champsLisiblesIA = (t: string): string[] => {
  const d = definition(t);
  return d?.ia.lire ? Object.entries(d.champs).filter(([, s]) => s.ia !== false).map(([k]) => k) : [];
};

/** Forme compacte embarquée dans la base (voir scripts/generer-schema.ts). */
export function schemaPourSql() {
  const compacter = (s: Spec): Record<string, unknown> => ({
    t: s.t,
    ...(s.requis ? { requis: true } : {}),
    ...('min' in s && s.min !== undefined ? { min: s.min } : {}),
    ...('max' in s && s.max !== undefined ? { max: s.max } : {}),
    ...(s.t === 'choix' ? { valeurs: Object.keys(s.valeurs) } : {}),
    ...(s.t === 'ref' || s.t === 'refs' ? { vers: s.vers } : {}),
    ...(s.t === 'carte' ? { de: compacter(s.de) } : {}),
  });
  return Object.fromEntries(
    Object.entries(TYPES as unknown as Record<string, DefType>).map(([nom, d]) => [nom, {
      champs: Object.fromEntries(Object.entries(d.champs).map(([k, s]) => [k, { ...compacter(s), l: s.l }])),
      ia: {
        lire: champsLisiblesIA(nom),
        creer: d.ia.creer ?? false,
        modifier: d.ia.modifier ?? [],
        interdits: d.ia.interdits ?? {},
      },
    }]),
  );
}
