/**
 * Choisit où le site sera servi et donne son adresse définitive aux étapes suivantes.
 * Avec un jeton Cloudflare : Cloudflare Pages (gratuit, dépôt privé possible). Sinon : GitHub Pages (gratuit, dépôt public).
 */
import { appendFileSync } from 'node:fs';

const e = process.env; const sortir = (o) => { for (const [k, v] of Object.entries(o)) { console.log(`${k} : ${v}`); if (e.GITHUB_OUTPUT) appendFileSync(e.GITHUB_OUTPUT, `${k}=${v}\n`); } };
if (!e.CLOUDFLARE_API_TOKEN || !e.CLOUDFLARE_ACCOUNT_ID) {
  // GitHub Pages s'active à la main, une fois. Avant cela, on l'explique au lieu d'échouer.
  const r = e.GITHUB_TOKEN ? await fetch(`${e.GITHUB_API_URL}/repos/${e.GITHUB_REPOSITORY}/pages`, { headers: { authorization: `Bearer ${e.GITHUB_TOKEN}`, accept: 'application/vnd.github+json' } }) : null;
  if (r?.status === 404) { console.log('::notice title=Dernier réglage avant la mise en ligne::Dans Settings, Pages, choisissez « GitHub Actions » comme source, puis relancez « Mettre en ligne ».'); sortir({ genre: 'attente' }); }
  else sortir({ genre: 'github' });
}
else {
  const nom = (e.NOM_DU_SITE || 'a-deux-carnet').toLowerCase().replace(/[^a-z0-9-]/g, '-'); const api = `${e.CLOUDFLARE_API ?? 'https://api.cloudflare.com/client/v4'}/accounts/${e.CLOUDFLARE_ACCOUNT_ID}/pages/projects`;
  const appel = async (u, o = {}) => { const r = await fetch(u, { ...o, headers: { authorization: `Bearer ${e.CLOUDFLARE_API_TOKEN}`, 'content-type': 'application/json' } }); return { statut: r.status, corps: await r.json().catch(() => ({})) }; };
  let r = await appel(`${api}/${nom}`);
  if (r.statut === 404) r = await appel(api, { method: 'POST', body: JSON.stringify({ name: nom, production_branch: 'main' }) });
  if (!r.corps?.result?.subdomain) { console.error(`✗ Cloudflare a répondu ${r.statut}. Vérifiez le numéro de compte et que le jeton a le droit « Cloudflare Pages : Edit ».`); process.exit(1); }
  sortir({ genre: 'cloudflare', projet: nom, url: `https://${r.corps.result.subdomain}`, chemin: '/' });
}
