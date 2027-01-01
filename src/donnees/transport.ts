/** Le lien avec le serveur. Deux versions : Supabase, et une démonstration isolée qui reste sur l'appareil. */
import type { AccesAssistant, Avis, Devoilement, EntreeJournal, FicheBrute, Membre, Proposition, VoteCache } from '../domaine/types.ts';

export type Sync = {
  espace: { id: string; nom: string; seq: number; sauvegarde_le?: string | null } | null;
  membres: Membre[]; fiches: FicheBrute[]; avis: Avis[]; votes_caches: VoteCache[]; devoilements: Devoilement[];
  journal: EntreeJournal[]; propositions: Proposition[]; acces: AccesAssistant[];
};
/** `reseau` : à réessayer plus tard. Sinon le serveur a répondu non. */
export class ErreurServeur extends Error {
  reseau: boolean; statut: number;
  constructor(message: string, reseau = false, statut = 0) { super(message); this.reseau = reseau; this.statut = statut; }
}
export type Transport = {
  genre: 'supabase' | 'demo';
  moi: string; email: string;
  synchroniser(espace: string | null, depuis: number): Promise<Sync>;
  rpc<T = unknown>(nom: string, args: Record<string, unknown>): Promise<T>;
  api<T = unknown>(chemin: string, corps: Record<string, unknown>): Promise<T>;
  deposer(chemin: string, contenu: Blob): Promise<void>;
  telecharger(chemin: string): Promise<Blob>;
  retirer(chemins: string[]): Promise<void>;
  ecouter(espace: string, change: () => void): () => void;
  deconnecter(): Promise<void>;
};
