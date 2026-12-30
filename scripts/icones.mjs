/** Fabrique les icônes à partir du monogramme (Chromium de Playwright). Sur Android, l'icône est découpée en rond : elle a son propre dessin, un médaillon. */
import { writeFileSync } from 'node:fs'; import { chromium } from '@playwright/test'; import { monogrammeSvg } from '../src/ui/monogramme.ts';
const FOND = '<defs><radialGradient id="v" cx=".3" cy=".12" r="1.05"><stop offset="0" stop-color="#226049"/><stop offset=".5" stop-color="#123b2e"/><stop offset="1" stop-color="#0a261d"/></radialGradient></defs>';
const mono = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">${monogrammeSvg('#E6C886', '#F9EFD2', 1.7)}</g>`;
const dessin = (rayon, filet, m) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${FOND}<rect width="512" height="512" rx="${rayon}" fill="url(#v)"/><g fill="none" stroke="#D3AC5F">${filet}</g>${m}</svg>`;
const carre = '<rect x="26" y="26" width="460" height="460" rx="88" stroke-width="7"/><rect x="40" y="40" width="432" height="432" rx="75" stroke-width="2.6"/>';
const icone = dessin(112, carre, mono(28, 34, 2.24)); writeFileSync('public/icones/icone.svg', icone);
const plein = dessin(0, '', mono(20, 26, 2.34)); const rond = dessin(0, '<circle cx="256" cy="256" r="198" stroke-width="6"/><circle cx="256" cy="256" r="186" stroke-width="2.4"/>', mono(88, 82, 1.66));
const b = await chromium.launch(); const p = await b.newPage();
for (const [nom, t, s] of [['192', 192, icone], ['512', 512, icone], ['apple', 180, plein], ['masque', 512, rond]]) {
  await p.setViewportSize({ width: t, height: t }); await p.setContent(`<style>body{margin:0}svg{display:block;width:${t}px;height:${t}px}</style>${s}`); await p.screenshot({ path: `public/icones/${nom}.png`, omitBackground: true });
}
await b.close();
