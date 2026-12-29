/** Prépare la démonstration en un seul fichier autonome : dist-demo/seule/index.html (données fictives, aucun réseau). */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const resume = 'Démonstration d’un carnet de mariage pour deux, à essayer au téléphone. On y explore l’accueil du jour, les décisions à deux, les invités, le budget, les prestataires, les planches de style et le jour J, avec un couple et des chiffres d’exemple. Fond papier, deux encres rouge et bleue qui se superposent. Aussi appelé wedding planner, organisateur de mariage.';
// Une table de caractères du générateur de PDF contient des U+FFFD bruts : on les écrit en notation échappée, équivalente en JavaScript.
const h = readFileSync('dist-demo/index.html', 'utf8').replaceAll('\uFFFD', '\\uFFFD').replace(/\s*<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '').replace('<title>À deux</title>', `<title>À deux, démonstration</title>\n  <meta name="claude:search" content="${resume}">`);
mkdirSync('dist-demo/seule', { recursive: true }); writeFileSync('dist-demo/seule/index.html', h); console.log('dist-demo/seule/index.html');
