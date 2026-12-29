/** Chrome propose l'installation très tôt, avant que la page Réglages soit chargée : on garde l'invitation au chaud. */
type Invite = Event & { prompt: () => Promise<void> };
let invite: Invite | null = null; const abonnes = new Set<() => void>(); const prevenir = () => abonnes.forEach((f) => f());
export const installation = { abonner: (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; }, lire: () => invite, proposer: async () => { const i = invite; invite = null; prevenir(); await i?.prompt(); } };
addEventListener('beforeinstallprompt', (x) => { x.preventDefault(); invite = x as Invite; prevenir(); });
addEventListener('appinstalled', () => { invite = null; prevenir(); });
