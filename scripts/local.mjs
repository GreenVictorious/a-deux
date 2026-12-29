/** Démarre un Supabase local complet et écrit .env.local pour l'app. Nécessite Docker. */
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';

const env = { ...process.env, URL_APP: process.env.URL_APP ?? 'http://127.0.0.1:4173', DO_NOT_TRACK: '1', SUPABASE_TELEMETRY_DISABLED: '1' };
const sb = (...a) => execFileSync('npx', ['supabase', ...a], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

execFileSync('node', ['scripts/construire-fonctions.mjs'], { stdio: 'inherit' });
if (!existsSync('supabase/functions/.env')) {
  writeFileSync('supabase/functions/.env', 'CODE_INSTALLATION=code-local-de-test\nURL_APP=' + env.URL_APP + '\n');
}
sb('start', '-x', 'studio,imgproxy,logflare,vector,supavisor,postgres-meta');
const etat = JSON.parse(sb('status', '-o', 'json').match(/\{[\s\S]*\}/)[0]);
writeFileSync('.env.local', [
  `VITE_SUPABASE_URL=${etat.API_URL}`,
  `VITE_SUPABASE_CLE=${etat.PUBLISHABLE_KEY}`,
  `TEST_SECRET=${etat.SECRET_KEY}`,
  `TEST_DB=${etat.DB_URL}`, '',
].join('\n'));
console.log(`Supabase local prêt : ${etat.API_URL}`);
