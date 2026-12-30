/** Écrit une migration SQL contenant le schéma des fiches, si et seulement s'il a changé. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { schemaPourSql } from '../src/domaine/schema.ts';

const dossier = new URL('../supabase/migrations/', import.meta.url);
const corps = JSON.stringify(schemaPourSql());
if (corps.includes('$schema$')) throw new Error('délimiteur interdit');
const sql = `-- Fichier généré par « npm run schema » à partir de src/domaine/schema.ts. Ne pas modifier à la main.
create or replace function public.schema_fiches() returns jsonb
language sql immutable parallel safe set search_path = '' as $f$
  select $schema$${corps}$schema$::jsonb;
$f$;
revoke all on function public.schema_fiches() from public, anon, authenticated;
`;
const existants = readdirSync(dossier).filter((f) => f.endsWith('_schema_fiches.sql')).sort();
const dernier = existants.at(-1);
if (dernier && readFileSync(new URL(dernier, dossier), 'utf8') === sql) {
  console.log(`Schéma inchangé (${dernier}).`);
} else {
  const verifier = process.argv.includes('--verifier');
  if (verifier) { console.error('Le schéma a changé : lancer « npm run schema ».'); process.exit(1); }
  // Toujours après la dernière migration : la base en ligne refuse celles qui arriveraient avant.
  const derniere = readdirSync(dossier).map((f) => Number(f.slice(0, 14))).filter(Boolean).sort((a, b) => a - b).at(-1) ?? 0;
  const apres = Math.max(Number(new Date().toISOString().replace(/\D/g, '').slice(0, 14)), derniere + 1);
  const nom = process.argv.includes('--initial')
    ? '20270101000000_schema_fiches.sql'
    : `${apres}_schema_fiches.sql`;
  writeFileSync(new URL(nom, dossier), sql);
  console.log(`Migration écrite : ${nom} (${Math.round(corps.length / 1024)} Ko)`);
}
