/** Fabrique les icônes PNG à partir du dessin SVG (Chromium de Playwright). */
import { readFileSync } from 'node:fs'; import { chromium } from '@playwright/test';
const svg = readFileSync('public/icones/icone.svg', 'utf8'); const b = await chromium.launch(); const p = await b.newPage();
for (const [nom, t, plein] of [['192', 192, false], ['512', 512, false], ['apple', 180, true], ['masque', 512, true]]) {
  let s = plein ? svg.replace(' rx="112"', '') : svg; if (nom === 'masque') s = s.replace('<g style="isolation:isolate">', '<g style="isolation:isolate" transform="translate(46 46) scale(.82)">').replace('M96 0V512', 'M112 0V512');
  await p.setViewportSize({ width: t, height: t }); await p.setContent(`<style>body{margin:0}svg{display:block;width:${t}px;height:${t}px}</style>${s}`); await p.screenshot({ path: `public/icones/${nom}.png`, omitBackground: true });
}
await b.close();
