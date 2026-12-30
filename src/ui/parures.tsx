/** Les parures du carnet : le monogramme, la guirlande de sapin, les bougies, le cachet de cire. Tout est dessiné ici, sans image à charger. */
import type { ReactNode } from 'react';
import { cx, useLarge } from './base.tsx';
import { COURONNE, L, PERLES, R } from './monogramme.ts';

export function Monogramme({ taille = 48, titre, className }: { taille?: number; titre?: string; className?: string }) {
  return <svg className={cx('monogramme', className)} width={taille} height={taille} viewBox="0 0 200 200" role={titre ? 'img' : undefined} aria-label={titre} aria-hidden={titre ? undefined : true}>
    <g className="mono-couronne"><path d={COURONNE} /><path d="M69.5 54.5h61" fill="none" strokeWidth="3.4" />{PERLES.map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.6" />)}</g>
    <path className="mono-r" d={R} /><path className="mono-l" d={L} />
  </svg>;
}

const suite = (g: number) => () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
const n1 = (x: number) => x.toFixed(1);
/** Une guirlande posée à plat : des rameaux de sapin qui se recouvrent, du plus sombre au plus clair, puis les baies et l'or. */
export function tresser(l: number, h: number, graine: number) {
  const r = suite(graine); const tons = ['', '', '', '']; const tiges = ['', '', '', ''];
  const rameau = (x: number, y: number, a: number, t: number, k: number) => {
    const ux = Math.cos(a); const uy = Math.sin(a); const pli = (r() - 0.5) * 0.5; const n = Math.round(t / 2.5); let px = x; let py = y; let d = '';
    for (let i = 1; i <= n; i++) {
      const s = i / n; const b = a + pli * s; px += (Math.cos(b) * t) / n; py += (Math.sin(b) * t) / n; const long = (9.5 - 5.2 * s) * (0.85 + r() * 0.3);
      for (const c of [-1, 1]) { const q = b + c * (0.92 - 0.42 * s); d += `M${n1(px)} ${n1(py)}l${n1(Math.cos(q) * long)} ${n1(Math.sin(q) * long)}`; }
    }
    d += `M${n1(px)} ${n1(py)}l${n1(ux * 4.5)} ${n1(uy * 4.5)}`; tons[k] += d; tiges[k] += `M${n1(x)} ${n1(y)}L${n1(px)} ${n1(py)}`;
  };
  const axe = (x: number) => h * 0.66 + Math.sin(x / 47) * 2.6 + Math.sin(x / 19 + 1) * 1.6;
  for (let k = 0; k < 4; k++) { const pas = [11, 12, 14, 30][k]; for (let x = -20; x < l + 20; x += pas * (0.7 + r() * 0.6)) { const sens = r() < 0.5 ? 0 : Math.PI; const haut = r() < (k < 2 ? 0.62 : 0.5) ? -1 : 1; const a = sens + (sens ? -1 : 1) * haut * (0.12 + r() * (k < 2 ? 0.95 : 0.62)); rameau(x, axe(x) + (r() - 0.5) * 7, a, 24 + r() * 17 - k * 2, k); } }
  const baies: [number, number, number][] = []; const boules: [number, number, number][] = []; const lueurs: [number, number, number][] = [];
  for (let x = 14; x < l; x += 46 + r() * 34) { const y = axe(x) + (r() - 0.5) * 10; const m = 2 + Math.floor(r() * 3); for (let i = 0; i < m; i++) baies.push([x + (r() - 0.5) * 13, y + (r() - 0.5) * 10, 2.9 + r() * 1.1]); }
  for (let x = 40 + r() * 20; x < l; x += 96 + r() * 60) boules.push([x, axe(x) + 2 + r() * 5, 5.6 + r() * 2.2]);
  for (let x = 6; x < l; x += 21 + r() * 20) lueurs.push([x, axe(x) + (r() - 0.62) * 19, r()]);
  return { tons, tiges, baies, boules, lueurs };
}
/** Tressée une fois, gardée ensuite. Au téléphone, la largeur de l'écran suffit. */
const tressees = new Map<string, ReturnType<typeof tresser>>();
export function Guirlande({ className }: { className?: string }) {
  const large = useLarge(); const largeur = large ? 1500 : 620; const hauteur = 64; const id = 'sapin'; const cle = String(largeur); const g = tressees.get(cle) ?? tresser(largeur, hauteur, 24); tressees.set(cle, g);
  return <svg className={cx('guirlande', className)} width={largeur} height={hauteur} viewBox={`0 0 ${largeur} ${hauteur}`} aria-hidden>
    <defs><radialGradient id={`${id}o`} cx=".36" cy=".3" r=".8"><stop offset="0" stopColor="#FFF3CF" /><stop offset=".35" stopColor="#DDB45F" /><stop offset="1" stopColor="#7E5418" /></radialGradient><radialGradient id={`${id}b`} cx=".36" cy=".3" r=".8"><stop offset="0" stopColor="#F2808C" /><stop offset=".3" stopColor="#C22843" /><stop offset="1" stopColor="#6E0F24" /></radialGradient></defs>
    {g.tons.map((d, k) => <g key={k} className={`ton-${k}`} fill="none" strokeLinecap="round"><path d={g.tiges[k]} strokeWidth="1.3" className="tige" /><path d={d} strokeWidth={k === 0 ? 1.7 : 1.35} /></g>)}
    {g.boules.map(([x, y, r]) => <circle key={x} cx={n1(x)} cy={n1(y)} r={n1(r)} fill={`url(#${id}o)`} />)}
    {g.baies.map(([x, y, r], i) => <circle key={i} cx={n1(x)} cy={n1(y)} r={n1(r)} fill={`url(#${id}b)`} />)}
    {[0, 1, 2].map((k) => <g key={k} className={`lueurs l${k}`}>{g.lueurs.filter((x) => Math.floor(x[2] * 3) === k).map(([x, y]) => <g key={x}><circle cx={n1(x)} cy={n1(y)} r="4.6" fill="#FFD98A" fillOpacity=".2" /><circle cx={n1(x)} cy={n1(y)} r="1.35" fill="#FFF1C4" /></g>)}</g>)}
  </svg>;
}

/** Des bougies de cire ivoire, dans leurs bobèches dorées. x : axe, h : hauteur, e : épaisseur. */
type Cire = { x: number; h: number; e: number };
const CIRES: Record<'gauche' | 'droite', Cire[]> = { gauche: [{ x: 27, h: 104, e: 13 }, { x: 62, h: 62, e: 11.5 }, { x: 97, h: 34, e: 12.5 }], droite: [{ x: 34, h: 44, e: 12 }, { x: 70, h: 76, e: 12.5 }, { x: 105, h: 116, e: 13 }] };
export function Bougies({ cote }: { cote: 'gauche' | 'droite' }) {
  const largeur = 132; const hauteur = 176; const cires = CIRES[cote];
  const id = `c${cote}`; const pied = hauteur - 22;
  return <svg className={cx('bougies', cote)} width={largeur} height={hauteur} viewBox={`0 0 ${largeur} ${hauteur}`} aria-hidden>
    <defs>
      <linearGradient id={`${id}c`}><stop offset="0" stopColor="#CDB98C" /><stop offset=".3" stopColor="#FFF9E8" /><stop offset=".62" stopColor="#F1E2BD" /><stop offset="1" stopColor="#B79B66" /></linearGradient>
      <linearGradient id={`${id}m`}><stop offset="0" stopColor="#7E5418" /><stop offset=".3" stopColor="#F6DE9F" /><stop offset=".55" stopColor="#C99A45" /><stop offset="1" stopColor="#6F4711" /></linearGradient>
      <linearGradient id={`${id}f`} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#F08A2C" stopOpacity=".55" /><stop offset=".3" stopColor="#FFC861" /><stop offset=".7" stopColor="#FFF0BE" /><stop offset="1" stopColor="#FFFBEB" /></linearGradient>
      <radialGradient id={`${id}h`}><stop offset="0" stopColor="#FFD98A" stopOpacity=".5" /><stop offset=".38" stopColor="#FFC861" stopOpacity=".17" /><stop offset="1" stopColor="#FFC861" stopOpacity="0" /></radialGradient>
    </defs>
    {cires.map(({ x, h, e }, i) => { const t = pied - h; const d = e / 2; return <g key={x}>
      <circle className={`halo f${i % 3}`} cx={x} cy={t - 14} r={46} fill={`url(#${id}h)`} />
      <path d={`M${x - d} ${t + 2.4}Q${x - d * 0.4} ${t + 0.4} ${x} ${t + 1.8}T${x + d} ${t + 1.6}V${pied}H${x - d}Z`} fill={`url(#${id}c)`} />
      <path d={`M${x - d} ${t + 2.4}q.4 ${9 + i * 3} 2 ${11 + i * 3}t2-7z`} fill="#FFF9E8" /><path d={`M${x} ${t + 2}V${t - 4.6}`} stroke="#3A2A1A" strokeWidth="1.2" strokeLinecap="round" />
      <g className={`flamme f${i % 3}`} style={{ transformOrigin: `${x}px ${t - 3}px` }}><path d={`M${x} ${t - 26}C${x + 1.5} ${t - 19} ${x + 5.4} ${t - 13.5} ${x + 4.6} ${t - 8}C${x + 4} ${t - 3.6} ${x - 4} ${t - 3.6} ${x - 4.6} ${t - 8}C${x - 5.2} ${t - 13} ${x - 1.5} ${t - 18} ${x} ${t - 26}Z`} fill={`url(#${id}f)`} /></g>
      <path d={`M${x - d - 5} ${pied - 1}h${e + 10}l-2.6 5.4h${-(e + 4.8)}zM${x - 2.6} ${pied + 4}h5.2v18h-5.2z`} fill={`url(#${id}m)`} /></g>; })}
  </svg>;
}

/** Le seuil du carnet : la couverture de velours, le monogramme, puis un feuillet. */
export const Seuil = ({ children, className }: { children: ReactNode; className?: string }) => <main className={cx('seuil', className)}><Monogramme taille={168} titre="À deux" /><div className="feuillet"><Guirlande />{children}</div></main>;

/** Le cachet de cire du bouton « + » : un bord irrégulier, un cercle frappé, un signe doré. */
const BORD = (() => { const r = suite(7); const p = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; const t = 29.4 + (r() - 0.5) * 4.6; return [34 + Math.cos(a) * t, 34 + Math.sin(a) * t] as const; }); const m = (a: readonly [number, number], b: readonly [number, number]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let d = ''; p.forEach((q, i) => { const s = m(q, p[(i + 1) % p.length]); d += i ? `Q${n1(q[0])} ${n1(q[1])} ${n1(s[0])} ${n1(s[1])}` : `M${n1(s[0])} ${n1(s[1])}`; }); const s = m(p[0], p[1]); return `${d}Q${n1(p[0][0])} ${n1(p[0][1])} ${n1(s[0])} ${n1(s[1])}Z`; })();
export const Cachet = () => <svg className="cachet" width="68" height="68" viewBox="0 0 68 68" aria-hidden>
  <defs><radialGradient id="cire" cx=".34" cy=".26" r=".9"><stop offset="0" stopColor="#C8405A" /><stop offset=".42" stopColor="#92182F" /><stop offset="1" stopColor="#5C0B1D" /></radialGradient></defs>
  <path d={BORD} fill="url(#cire)" /><circle cx="34" cy="34" r="22.4" fill="#84142A" /><circle cx="34" cy="34" r="22.4" fill="none" stroke="#5A0A1C" strokeWidth="1.6" /><path d="M13.6 42.5A22 22 0 0 0 54.4 42.5" fill="none" stroke="#D9687C" strokeOpacity=".6" strokeWidth="1.1" />
  <circle cx="34" cy="34" r="18.6" fill="none" stroke="#E6C886" strokeOpacity=".55" strokeWidth=".8" strokeDasharray=".1 3.1" strokeLinecap="round" /><path d="M34 24.5v19M24.5 34h19" stroke="#F6E2B0" strokeWidth="2.7" strokeLinecap="round" />
</svg>;
