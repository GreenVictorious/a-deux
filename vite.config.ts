import react from '@vitejs/plugin-react';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const base = process.env.BASE_APP ?? '/';
/** Page de consentement OAuth (même app, autre adresse), et liste des fichiers à garder hors ligne. */
const miseEnLigne = (): Plugin => { let d = resolve('dist'); return {
  name: 'mise-en-ligne', apply: 'build', configResolved(c) { d = resolve(c.root, c.build.outDir); },
  closeBundle() {
    mkdirSync(join(d, 'oauth/consent'), { recursive: true }); copyFileSync(join(d, 'index.html'), join(d, 'oauth/consent/index.html')); copyFileSync(join(d, 'index.html'), join(d, '404.html'));
    const tous = readdirSync(d, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(d.length + 1).replaceAll('\\', '/'));
    const garder = tous.filter((f) => /^(assets\/.*\.(js|css|woff2|ttf)|icones\/.*|manifest\.webmanifest)$/.test(f) && !/(vietnamese|cyrillic|greek)/.test(f));
    const version = Date.now().toString(36);
    writeFileSync(join(d, 'sw.js'), readFileSync('public/sw.js', 'utf8').replace('/*FICHIERS*/[]', JSON.stringify(['', ...garder])).replace('/*VERSION*/', version));
  },
}; };
/** Typographie française : une espace insécable devant ? ! : ; » et après «, sans alourdir les sources. */
const typographie = (): Plugin => ({
  name: 'typographie', enforce: 'post',
  transform(code, id) {
    if (!/\/src\/(pages|ui|domaine|donnees)\/|\/src\/App/.test(id) || !/ [?!:;»]|« /.test(code)) return null;
    const coupes: [number, number][] = []; type N = { type?: string; start: number; end: number; value?: unknown };
    const visiter = (n: unknown): void => {
      if (Array.isArray(n)) return n.forEach(visiter); if (!n || typeof n !== 'object') return; const x = n as N & Record<string, unknown>;
      if ((x.type === 'Literal' && typeof x.value === 'string') || x.type === 'TemplateElement') { coupes.push([x.start, x.end]); return; }
      for (const [k, v] of Object.entries(x)) if (k !== 'type' && v && typeof v === 'object') visiter(v);
    };
    visiter(this.parse(code)); let r = code; const nb = '\u00a0'; // les remplacements gardent la longueur : les positions restent justes
    for (const [a, b] of coupes) { const t = r.slice(a, b); const u = t.replace(/(?<!") (?=[?!:;»])/g, nb).replace(/« /g, `«${nb}`); if (u !== t) r = r.slice(0, a) + u + r.slice(b); }
    return r === code ? null : { code: r, map: null };
  },
});
export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? './' : base,
  define: { __VERSION__: JSON.stringify(new Date().toISOString().slice(0, 10)) },
  plugins: [react(), typographie(), ...(mode === 'demo' ? [viteSingleFile()] : [miseEnLigne()])],
  build: { outDir: mode === 'demo' ? 'dist-demo' : 'dist', target: 'es2022', chunkSizeWarningLimit: 1200 },
  server: { host: '127.0.0.1', port: 4173, strictPort: true }, preview: { host: '127.0.0.1', port: 4173, strictPort: true },
}));
