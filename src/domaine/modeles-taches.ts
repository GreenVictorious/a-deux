/**
 * Liste de préparation adaptée à la France.
 *
 * `j` : repère en jours avant (négatif) ou après la fête. Ce sont des repères de confort, jamais des
 * délais légaux ; pour les démarches, seule la mairie concernée fait foi.
 */
export type Modele = {
  cle: string; titre: string; phase: 'fondations' | 'reserver' | 'dessiner' | 'inviter' | 'affiner' | 'derniere_ligne' | 'apres';
  j: number; notes?: string; lien?: string;
  ceremonie?: 'civile' | 'religieuse' | 'laique'; prestation?: string; apres?: string[];
};
export const LIEN_MARIAGE = 'https://www.service-public.gouv.fr/particuliers/vosdroits/F930';
const MAIRIE = 'Les pièces, les délais et les horaires varient : à confirmer avec la mairie concernée.';

export const MODELES: Modele[] = [
  { cle: 'priorites', titre: 'Dire chacun ses trois priorités', phase: 'fondations', j: -420 },
  { cle: 'budget', titre: 'Fixer un plafond et une réserve pour imprévus', phase: 'fondations', j: -410 },
  { cle: 'effectif', titre: 'Écrire une première liste d’invités', phase: 'fondations', j: -400 },
  { cle: 'periode', titre: 'Choisir une période et deux dates de repli', phase: 'fondations', j: -395 },
  { cle: 'style', titre: 'Explorer nos styles, chacun de son côté', phase: 'fondations', j: -380 },

  { cle: 'lieux', titre: 'Visiter trois lieux et comparer à périmètre égal', phase: 'reserver', j: -365, prestation: 'Lieu', apres: ['budget', 'effectif'] },
  { cle: 'lieu', titre: 'Réserver le lieu', phase: 'reserver', j: -330, prestation: 'Lieu', apres: ['lieux'] },
  { cle: 'mairie_contact', titre: 'Demander à la mairie les pièces du dossier et les créneaux', phase: 'reserver', j: -300, ceremonie: 'civile', notes: MAIRIE, lien: LIEN_MARIAGE },
  { cle: 'culte', titre: 'Rencontrer le lieu de culte et l’officiant', phase: 'reserver', j: -330, ceremonie: 'religieuse', notes: 'Préparation, documents et dates propres à chaque culte : à demander directement.' },
  { cle: 'officiant', titre: 'Choisir la personne qui mènera la cérémonie laïque', phase: 'reserver', j: -270, ceremonie: 'laique' },
  { cle: 'traiteur', titre: 'Rencontrer deux traiteurs et demander des devis détaillés', phase: 'reserver', j: -300, prestation: 'Traiteur', apres: ['effectif'] },
  { cle: 'photo', titre: 'Choisir le ou la photographe', phase: 'reserver', j: -300, prestation: 'Photographe' },
  { cle: 'video', titre: 'Choisir le ou la vidéaste', phase: 'reserver', j: -270, prestation: 'Vidéaste' },
  { cle: 'musique', titre: 'Choisir la musique de la soirée', phase: 'reserver', j: -270, prestation: 'DJ' },
  { cle: 'musiciens', titre: 'Choisir les musiciens de la cérémonie ou du cocktail', phase: 'reserver', j: -240, prestation: 'Musiciens' },
  { cle: 'assurance', titre: 'Vérifier l’assurance demandée par le lieu', phase: 'reserver', j: -180, prestation: 'Lieu' },
  { cle: 'temoins', titre: 'Demander à nos témoins', phase: 'reserver', j: -270, notes: 'Pour la cérémonie civile, le nombre de témoins et leurs pièces sont précisés par la mairie.' },

  { cle: 'planche', titre: 'Arrêter notre planche de style', phase: 'dessiner', j: -270, apres: ['style'] },
  { cle: 'tenue_a', titre: 'Premiers essayages de Rebecca', phase: 'dessiner', j: -270, prestation: 'Tenue' },
  { cle: 'tenue_b', titre: 'Premiers essayages de Laurent', phase: 'dessiner', j: -210, prestation: 'Tenue' },
  { cle: 'fleurs', titre: 'Présenter notre planche à un fleuriste', phase: 'dessiner', j: -200, prestation: 'Fleuriste', apres: ['planche'] },
  { cle: 'deco', titre: 'Lister la décoration à louer, acheter, fabriquer', phase: 'dessiner', j: -180, apres: ['planche'] },
  { cle: 'patissier', titre: 'Choisir le dessert et goûter', phase: 'dessiner', j: -150, prestation: 'Pâtissier' },
  { cle: 'coiffure', titre: 'Réserver coiffure et maquillage, prévoir un essai', phase: 'dessiner', j: -150, prestation: 'Coiffure et maquillage' },
  { cle: 'alliances', titre: 'Choisir nos alliances', phase: 'dessiner', j: -150, prestation: 'Alliances', notes: 'Prévoir le temps de la gravure et d’une mise à taille.' },
  { cle: 'location', titre: 'Réserver le matériel à louer', phase: 'dessiner', j: -150, prestation: 'Location' },
  { cle: 'contrat_mariage', titre: 'Se demander si un contrat de mariage nous convient', phase: 'dessiner', j: -180, ceremonie: 'civile', notes: 'Un notaire peut expliquer les régimes. Rien d’obligatoire.', lien: LIEN_MARIAGE },

  { cle: 'annonce', titre: 'Annoncer la date à nos proches', phase: 'inviter', j: -270 },
  { cle: 'adresses', titre: 'Réunir les adresses', phase: 'inviter', j: -210 },
  { cle: 'papeterie', titre: 'Dessiner et commander les invitations', phase: 'inviter', j: -180, prestation: 'Papeterie', apres: ['planche', 'adresses'] },
  { cle: 'envoi', titre: 'Envoyer les invitations', phase: 'inviter', j: -120, apres: ['papeterie'] },
  { cle: 'hebergements', titre: 'Bloquer des chambres et partager une liste d’hébergements', phase: 'inviter', j: -210, prestation: 'Hébergement' },
  { cle: 'navette', titre: 'Organiser navettes et covoiturages', phase: 'inviter', j: -90, prestation: 'Transport' },
  { cle: 'relance', titre: 'Relancer les réponses en attente', phase: 'inviter', j: -50, apres: ['envoi'] },

  { cle: 'mairie_dossier', titre: 'Déposer le dossier à la mairie', phase: 'affiner', j: -90, ceremonie: 'civile', notes: MAIRIE, lien: LIEN_MARIAGE, apres: ['mairie_contact'] },
  { cle: 'degustation', titre: 'Déguster et choisir le menu', phase: 'affiner', j: -90, prestation: 'Traiteur', apres: ['traiteur'] },
  { cle: 'allergies', titre: 'Recueillir allergies et préférences alimentaires', phase: 'affiner', j: -45 },
  { cle: 'retouches', titre: 'Essayage final et retouches', phase: 'affiner', j: -40, prestation: 'Tenue' },
  { cle: 'ceremonie', titre: 'Écrire la cérémonie, les textes et les vœux', phase: 'affiner', j: -60, ceremonie: 'laique' },
  { cle: 'textes_culte', titre: 'Choisir textes et musiques de la cérémonie religieuse', phase: 'affiner', j: -60, ceremonie: 'religieuse' },
  { cle: 'playlist', titre: 'Donner nos incontournables et nos interdits musicaux', phase: 'affiner', j: -45, prestation: 'DJ' },
  { cle: 'liste_photos', titre: 'Écrire la liste des photos de groupe', phase: 'affiner', j: -30, prestation: 'Photographe' },
  { cle: 'pluie', titre: 'Décider du plan pluie, et de qui le déclenche', phase: 'affiner', j: -45 },

  { cle: 'tables', titre: 'Finir le plan de table', phase: 'derniere_ligne', j: -21, apres: ['relance'] },
  { cle: 'effectif_traiteur', titre: 'Donner l’effectif définitif au traiteur', phase: 'derniere_ligne', j: -15, prestation: 'Traiteur', notes: 'La date limite figure au contrat : c’est elle qui compte.', apres: ['relance', 'allergies'] },
  { cle: 'deroule', titre: 'Partager le déroulé avec les témoins et les prestataires', phase: 'derniere_ligne', j: -14 },
  { cle: 'confirmer', titre: 'Confirmer les horaires avec chaque prestataire', phase: 'derniere_ligne', j: -10 },
  { cle: 'soldes', titre: 'Préparer les soldes à régler', phase: 'derniere_ligne', j: -10 },
  { cle: 'meteo', titre: 'Regarder la météo et trancher le plan pluie', phase: 'derniere_ligne', j: -2, apres: ['pluie'] },
  { cle: 'montage', titre: 'Installer le lieu', phase: 'derniere_ligne', j: -1 },
  { cle: 'valise', titre: 'Préparer alliances, papiers, tenues et trousse de secours', phase: 'derniere_ligne', j: -1 },

  { cle: 'rangement', titre: 'Ranger et rendre les clés', phase: 'apres', j: 1 },
  { cle: 'retours', titre: 'Rendre le matériel loué', phase: 'apres', j: 2, prestation: 'Location' },
  { cle: 'cautions', titre: 'Récupérer les cautions', phase: 'apres', j: 15 },
  { cle: 'soldes_fin', titre: 'Régler les derniers soldes', phase: 'apres', j: 15 },
  { cle: 'merci', titre: 'Écrire les remerciements', phase: 'apres', j: 30 },
  { cle: 'album', titre: 'Choisir les photos et l’album', phase: 'apres', j: 60, prestation: 'Photographe' },
];
