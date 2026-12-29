/** Installe la version hors ligne et propose la suivante quand elle est prête, sans jamais recharger de force. */
import { dire } from '../ui/messages.ts';
export function surveillerVersion() {
  if (!('serviceWorker' in navigator)) return;
  const premier = !navigator.serviceWorker.controller; let recharge = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!premier && !recharge) { recharge = true; location.reload(); } });
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).then((r) => {
    const proposer = (w: ServiceWorker | null) => { if (w && navigator.serviceWorker.controller) dire('Une nouvelle version est prête', { duree: 600000, action: { libelle: 'Mettre à jour', faire: () => w.postMessage('prendre-la-suite') } }); };
    proposer(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') proposer(w); }); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void r.update().catch(() => undefined); });
  }).catch(() => undefined);
}
