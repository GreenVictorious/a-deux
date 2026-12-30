/**
 * Met la base, la configuration et les fonctions en ligne, puis vérifie que les portes sont bien fermées.
 * Lancé par GitHub Actions. À la main : remplir .env.deploiement (modèle : .env.example), puis « npm run deployer ».
 * « npm run deployer -- --essai » affiche les étapes sans rien envoyer.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

if (existsSync('.env.deploiement')) for (const l of readFileSync('.env.deploiement', 'utf8').split('\n')) { const m = /^([A-Z_]+)=(.*)$/.exec(l.trim()); if (m && !process.env[m[1]]) process.env[m[1]] = m[2]; }
/** Un espace ou un retour à la ligne se glisse facilement en collant une valeur : il ne compte jamais. */
for (const k of ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF', 'SUPABASE_DB_PASSWORD', 'CODE_INSTALLATION', 'URL_APP']) if (process.env[k]) process.env[k] = process.env[k].trim();
const e = process.env; const essai = process.argv.includes('--essai'); const manque = ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF', 'SUPABASE_DB_PASSWORD', 'CODE_INSTALLATION', 'URL_APP'].filter((k) => !e[k]);
const sortie = (k, v) => { if (e.GITHUB_OUTPUT) appendFileSync(e.GITHUB_OUTPUT, `${k}=${v}\n`); };
const arreter = (m) => { console.error(`\n✗ ${m}`); process.exit(1); };
if (manque.length && !essai) {
  if (e.GITHUB_ACTIONS && manque.length >= 4) { console.log('::notice::Supabase n’est pas encore configuré : seule la démonstration est mise en ligne.'); sortie('pret', 'non'); process.exit(0); }
  arreter(`Il manque : ${manque.join(', ')}. Le README explique où trouver chaque valeur.`);
}
if (!essai && e.CODE_INSTALLATION.length < 12) arreter('CODE_INSTALLATION doit compter douze caractères au moins.');
// Ces signes seraient lus autrement dans le fichier de secrets : le code enregistré ne serait plus celui que vous taperez.
if (!essai && /["'`$#\\\r\n]/.test(e.CODE_INSTALLATION)) arreter('CODE_INSTALLATION : gardez seulement des lettres, des chiffres et des tirets.');
if (!essai && !/^https:\/\//.test(e.URL_APP)) arreter('URL_APP doit commencer par https://');
e.URL_APP = (e.URL_APP ?? 'https://exemple.github.io/a-deux').replace(/\/+$/, ''); const ref = e.SUPABASE_PROJECT_REF ?? 'reference-du-projet'; const base = `https://${ref}.supabase.co`;

const sb = (titre, args, muet) => {
  console.log(`\n→ ${titre}`); if (essai) { console.log(`  supabase ${args.join(' ')}`); return ''; }
  try { return execFileSync('npx', ['supabase', ...args], { encoding: 'utf8', stdio: ['ignore', muet ? 'pipe' : 'inherit', 'inherit'], env: { ...e, DO_NOT_TRACK: '1', SUPABASE_TELEMETRY_DISABLED: '1' } }); } catch { return arreter(`Étape interrompue : ${titre}. Rien d’autre n’a été modifié. Corrigez puis relancez, la commande reprend sans risque.`); }
};
/** Jamais de dépense par surprise : on ne publie que sur une organisation Supabase gratuite, sauf accord explicite. */
console.log('\n→ Vérifier que la formule est gratuite');
if (!essai) {
  const lire = async (chemin) => { const r = await fetch(`${e.SUPABASE_API ?? 'https://api.supabase.com'}/v1/${chemin}`, { headers: { authorization: `Bearer ${e.SUPABASE_ACCESS_TOKEN}` } }); return r.ok ? r.json() : null; };
  const projet = await lire(`projects/${ref}`).catch(() => null); if (!projet) arreter('Projet Supabase introuvable. Vérifiez SUPABASE_PROJECT_REF et SUPABASE_ACCESS_TOKEN.');
  const organisation = projet.organization_slug ?? projet.organization_id; const formule = organisation ? (await lire(`organizations/${organisation}`).catch(() => null))?.plan : null;
  if (formule === 'free') console.log('  ✓ Supabase Free : 0 €');
  else if (e.FORMULE_PAYANTE_ACCEPTEE === 'oui') console.log(`  Formule « ${formule ?? 'inconnue'} », acceptée par FORMULE_PAYANTE_ACCEPTEE.`);
  else arreter(formule ? `Ce projet est dans une organisation Supabase « ${formule} », qui peut être facturée. Créez-le dans une organisation Free. Rien n’a été envoyé.` : 'Impossible de vérifier que l’organisation Supabase est gratuite. Rien n’a été envoyé. Le plus souvent, le jeton est limité au projet : créez-en un avec « Resource access : Organization » et « Permissions : Full access ». Sinon, contrôlez la formule dans Supabase, Organization, Billing, puis ajoutez la variable FORMULE_PAYANTE_ACCEPTEE=oui.');
}
sb('Relier le projet', ['link', '--project-ref', ref, '--yes']);
sb('Mettre la base à jour', ['db', 'push', '--remote', '--yes']);
sb('Régler la connexion et l’accès des assistants', ['config', 'push', '--yes']);
const secrets = 'supabase/functions/.env.en-ligne';
if (!essai) writeFileSync(secrets, Object.entries({ URL_APP: e.URL_APP, CODE_INSTALLATION: e.CODE_INSTALLATION, TAVILY_API_KEY: e.TAVILY_API_KEY, RECHERCHES_PAR_MOIS: e.RECHERCHES_PAR_MOIS }).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('\n'), { mode: 0o600 });
try { sb('Déposer les secrets des fonctions', ['secrets', 'set', '--env-file', secrets, '--yes'], true); } finally { rmSync(secrets, { force: true }); }
sb('Mettre les fonctions en ligne', ['functions', 'deploy', '--use-api', '--yes']);
const cles = sb('Lire la clé publique', ['projects', 'api-keys', '--output', 'json'], true);
if (essai) { console.log('\n→ Vérifier : santé de l’API, base fermée sans connexion, découverte OAuth, MCP fermé sans jeton'); process.exit(0); }
const l = JSON.parse(cles.match(/\[[\s\S]*\]/)?.[0] ?? '[]'); const cle = (l.find((k) => k.type === 'publishable') ?? l.find((k) => k.name === 'anon'))?.api_key; if (!cle) arreter('Clé publique introuvable.');

console.log('\n→ Vérifier');
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const verifier = async (nom, faire) => { for (let i = 0; ; i++) { let ok = false; try { ok = await faire(); } catch { /* le service démarre */ } if (ok) { console.log(`  ✓ ${nom}`); return; } if (i >= 9) arreter(`Vérification échouée : ${nom}`); await attendre(3000); } };
await verifier('l’API répond', async () => (await (await fetch(`${base}/functions/v1/api/v1/sante`)).json()).ok === true);
await verifier('sans connexion, la base ne montre rien', async () => { const r = await fetch(`${base}/rest/v1/fiches?select=id&limit=1`, { headers: { apikey: cle } }); return r.status >= 400 || (await r.json()).length === 0; });
await verifier('l’inscription publique est fermée', async () => (await fetch(`${base}/auth/v1/signup`, { method: 'POST', headers: { apikey: cle, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'personne@example.com', password: 'jamais-accepte-1' }) })).status >= 400);
await verifier('les assistants trouvent où se connecter', async () => { const r = await (await fetch(`${base}/auth/v1/.well-known/oauth-authorization-server`)).json(); return !!r.registration_endpoint; });
await verifier('le serveur MCP refuse qui n’a pas de jeton', async () => (await fetch(`${base}/functions/v1/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' })).status === 401);
try { const p = await (await fetch(`${base}/functions/v1/api/v1/sante/pinterest`)).json(); console.log(p.ok ? '  ✓ Pinterest répond' : '  · Pinterest ne répond pas à ce serveur : les épingles resteront des liens'); } catch { console.log('  · Pinterest : non vérifié'); }
sortie('pret', 'oui'); sortie('url', base); sortie('cle', cle);
writeFileSync('.env.production.local', `VITE_SUPABASE_URL=${base}\nVITE_SUPABASE_CLE=${cle}\n`);
console.log(`\nTout est en place. Adresse pour les assistants : ${base}/functions/v1/mcp`);
