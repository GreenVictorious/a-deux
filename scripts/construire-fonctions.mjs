/** Regroupe chaque fonction serveur et ses dépendances dans un seul fichier, prêt à déployer sans autre téléchargement. */
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';

for (const nom of ['mcp', 'api']) {
  mkdirSync(`supabase/functions/${nom}`, { recursive: true });
  await build({
    entryPoints: [`serveur/${nom}.ts`],
    outfile: `supabase/functions/${nom}/index.js`,
    bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
    mainFields: ['module', 'main'], conditions: ['deno', 'worker', 'browser', 'import'],
    external: ['node:*'],
    banner: { js: `// Fichier généré par « npm run fonctions » à partir de serveur/${nom}.ts.` },
    logLevel: 'warning',
  });
}
console.log('Fonctions construites : mcp, api');
