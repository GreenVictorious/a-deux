/** La même invitation, le même menu, la même table, dessinés dans chaque style : seule la main change. */
import '@fontsource/spectral/latin-400.css'; import '@fontsource/spectral/latin-400-italic.css'; import '@fontsource/spectral/latin-600.css'; import '@fontsource/corinthia/latin-400.css'; import '@fontsource/bowlby-one/latin-400.css';
import type { ReactNode } from 'react';
import type { Donnees } from '../domaine/schema.ts';
import { cx } from './base.tsx';
import { tresser } from './parures.tsx';

type P = Donnees<'planche'>;
const lum = (h: string) => { const c = [1, 3, 5].map((i) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const contraste = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const satur = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return Math.max(...c) - Math.min(...c); };
/** Rôles tirés de la palette : le plus clair fait le papier, le plus sombre fait l'encre, les plus vives font les fleurs. */
export function roles(p: P) {
  const pal = (p.palette ?? []).filter((c) => /^#[0-9a-f]{6}$/i.test(c)); const l = pal.length ? pal : ['#2A2530', '#B9B4BF', '#FBFAF8']; const tri = [...l].sort((a, b) => lum(b) - lum(a)); const papier = lum(tri[0]) > 0.45 ? tri[0] : '#FBFAF6'; const sombre = [...tri].reverse().find((c) => contraste(c, papier) >= 4.5) ?? '#2A2530';
  const vifs = l.filter((c) => c !== papier && c !== sombre).sort((a, b) => satur(b) - satur(a)); const a = vifs[0] ?? sombre; const b = vifs[1] ?? a; const c = vifs[2] ?? b; return { papier, encre: sombre, a, b, c, tous: [a, b, c] };
}
const POLICE: Record<string, { f: string; w?: number; s?: 'italic'; k: number; h: number; e?: string }> = {
  royale: { f: 'Imperial Script', k: 1.5, h: 0.94 }, plume: { f: 'Corinthia', k: 1.72, h: 0.86 }, romain: { f: 'Spectral', k: 1, h: 1.04, e: '-.01em' }, affiche: { f: 'Bowlby One', k: 0.86, h: 1 }, moderne: { f: 'Instrument Sans Variable', w: 480, k: 0.92, h: 1.06, e: '-.03em' }, italique: { f: 'Spectral', s: 'italic', k: 1.06, h: 1.02, e: '-.015em' },
};
export const lettre = (p: P, taille: number): React.CSSProperties => { const t = POLICE[p.typo ?? 'romain']; return { fontFamily: `'${t.f}', serif`, fontWeight: t.w ?? 400, fontStyle: t.s, fontSize: `calc(${taille}cqw * ${t.k})`, lineHeight: t.h, letterSpacing: t.e ?? 'normal' }; };
const hasard = (g: number) => () => { g = (g * 16807) % 2147483647; return g / 2147483647; };

/** Un rameau : une tige courbe, des feuilles alternées. */
function Rameau({ x, y, l, a, tige, feuille, n = 9 }: { x: number; y: number; l: number; a: number; tige: string; feuille: string; n?: number }) {
  return <g transform={`translate(${x} ${y}) rotate(${a})`}><path d={`M0 0 Q ${l * 0.5} ${-l * 0.1} ${l} 0`} fill="none" stroke={tige} strokeWidth="1" />{Array.from({ length: n }, (_, i) => { const t = (i + 0.8) / n; const c = i % 2 ? 1 : -1; const s = 9.5 * (1.15 - t * 0.55); return <path key={i} transform={`translate(${l * t} ${-l * 0.2 * t * (1 - t)}) rotate(${c * 38})`} d={`M0 0 C ${s * 0.4} ${-s * 0.42} ${s} ${-s * 0.34} ${s * 1.35} 0 C ${s} ${s * 0.34} ${s * 0.4} ${s * 0.42} 0 0Z`} fill={feuille} />; })}</g>;
}
/** Papiers découpés : demi-disques, bandes, gouttes. */
function Decoupes({ l, h, c, n, graine, libre }: { l: number; h: number; c: string[]; n: number; graine: number; libre: (x: number, y: number) => boolean }) {
  const r = hasard(graine); const f: ReactNode[] = []; let g = 0;
  while (f.length < n && g++ < n * 14) { const x = r() * l; const y = r() * h; if (!libre(x, y)) continue; const t = 9 + r() * 17; const k = Math.floor(r() * 4); const col = c[Math.floor(r() * c.length)]; const a = Math.round(r() * 360); f.push(<g key={f.length} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a})`} fill={col}>{k === 0 ? <path d={`M${-t} 0 A ${t} ${t} 0 0 1 ${t} 0Z`} /> : k === 1 ? <circle r={t * 0.62} /> : k === 2 ? <rect x={-t} y={-t * 0.24} width={t * 2} height={t * 0.48} rx="1.5" /> : <path d={`M0 ${-t} C ${t * 0.9} ${-t * 0.2} ${t * 0.7} ${t * 0.8} 0 ${t * 0.8} C ${-t * 0.7} ${t * 0.8} ${-t * 0.9} ${-t * 0.2} 0 ${-t}Z`} />}</g>); }
  return <>{f}</>;
}
/** Une bande de sapin et de baies, tressée comme la guirlande de l'accueil, dans les couleurs de la planche. */
const bandes = new Map<number, ReturnType<typeof tresser>>();
function Sapin({ l, y, k = 1, retourne, baie, or }: { l: number; y: number; k?: number; retourne?: boolean; baie: string; or: string }) {
  const n = Math.round(l / k); const g = bandes.get(n) ?? tresser(n, 44, 11); bandes.set(n, g);
  return <g transform={`translate(0 ${y}) scale(${k} ${retourne ? -k : k})`}>{g.tons.map((d, i) => <path key={i} d={d} fill="none" strokeLinecap="round" strokeWidth="1.5" stroke={['#0f3a2b', '#1f5a43', '#347457', '#6a9f80'][i]} />)}{g.boules.map(([x, yy, r]) => <circle key={x} cx={x} cy={yy} r={r} fill={or} />)}{g.baies.map(([x, yy, r], i) => <circle key={i} cx={x} cy={yy} r={r} fill={baie} />)}</g>;
}
/** Les baies prennent la couleur la plus rouge, les boules la plus vive des autres. */
const parure = (r: ReturnType<typeof roles>) => { const rouge = (h: string) => parseInt(h.slice(1, 3), 16) - parseInt(h.slice(3, 5), 16); const baie = [...r.tous].sort((x, y) => rouge(y) - rouge(x))[0]; return { baie, or: r.tous.find((c) => c !== baie) ?? baie }; };
function Ornement({ p, l, h }: { p: P; l: number; h: number }) {
  const r = roles(p); const m = p.motif ?? 'filet';
  if (m === 'sapin') { const { baie, or } = parure(r); return <g><g fill="none" stroke={or}><rect x="12" y="12" width={l - 24} height={h - 24} strokeWidth="1.8" /><rect x="17" y="17" width={l - 34} height={h - 34} strokeWidth=".6" /></g><Sapin l={l} y={27} k={0.92} retourne baie={baie} or={or} />{h > 260 && <Sapin l={l} y={h - 27} k={0.92} baie={baie} or={or} />}</g>; }
  if (m === 'filet') return <g fill="none" stroke={r.a}><rect x="13" y="13" width={l - 26} height={h - 26} strokeWidth="2.2" /><rect x="18.5" y="18.5" width={l - 37} height={h - 37} strokeWidth=".7" /></g>;
  if (m === 'arche') return <g fill="none" stroke={r.a}><path d={`M18 ${h - 18} V ${l / 2} A ${l / 2 - 18} ${l / 2 - 18} 0 0 1 ${l - 18} ${l / 2} V ${h - 18}Z`} strokeWidth="1.6" fill={r.b} fillOpacity=".16" /><path d={`M26 ${h - 26} V ${l / 2} A ${l / 2 - 26} ${l / 2 - 26} 0 0 1 ${l - 26} ${l / 2} V ${h - 26}Z`} strokeWidth=".6" /></g>;
  if (m === 'branche') return <g><Rameau x={-8} y={h * 0.27} l={l * 0.52} a={-52} tige={r.encre} feuille={r.a} n={11} /><Rameau x={l + 6} y={h * 0.74} l={l * 0.56} a={128} tige={r.encre} feuille={r.a} n={12} /><Rameau x={l * 0.72} y={h + 8} l={l * 0.38} a={-68} tige={r.encre} feuille={r.b} n={7} /></g>;
  if (m === 'confetti') return <Decoupes l={l} h={h} c={r.tous} n={26} graine={71} libre={(x, y) => y < h * 0.24 || y > h * 0.8 || x < l * 0.1 || x > l * 0.92} />;
  return <rect x={l * 0.09} y={h * 0.77} width={l * 0.13} height="1.4" fill={r.a} />;
}
export type Textes = { un: string; deux: string; date: string; lieu: string };
const Carte = ({ p, h, genre, children }: { p: P; h: number; genre: string; children: ReactNode }) => { const r = roles(p); return <div className={cx('carte-style', genre, `motif-${p.motif ?? 'filet'}`)} style={{ background: r.papier, color: r.encre, aspectRatio: `300 / ${h}` }}><svg viewBox={`0 0 300 ${h}`} aria-hidden><Ornement p={p} l={300} h={h} /></svg><div>{children}</div></div>; };
export const Invitation = ({ p, t }: { p: P; t: Textes }) => <Carte p={p} h={420} genre="invitation"><p className="petit">Nous nous marions</p><p style={lettre(p, 15.5)}>{t.un}<br /><span className="et">et</span> {t.deux}</p><p className="petit">{t.date}<br />{t.lieu}</p></Carte>;
export const CarteMenu = ({ p, plats }: { p: P; plats: string[] }) => <Carte p={p} h={480} genre="carte-menu"><p style={lettre(p, 13)}>Menu</p><div className="plats petit">{plats.map((x) => <p key={x}>{x}</p>)}</div></Carte>;
/** Une portion de table vue de haut : nappe, assiettes, serviettes, fleurs, lumières. */
export function TableDressee({ p }: { p: P }) {
  const r = roles(p); const m = p.motif ?? 'filet'; const g = hasard(29); const nappe = m === 'confetti' ? r.b : r.papier; const bois = m === 'aucun' ? '#D9D8D3' : r.encre; const serviette = m === 'confetti' ? r.papier : r.a;
  const fleur = (x: number, y: number, t: number, c: string) => <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${Math.round(g() * 60)})`} fill={c}>{[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} rx={t * 0.36} ry={t * 0.62} cy={-t * 0.5} transform={`rotate(${a})`} />)}<circle r={t * 0.27} fill={r.papier} /></g>;
  const couvert = (x: number, haut: boolean) => <g key={`${x}${haut}`} transform={`translate(${x} ${haut ? 78 : 262}) scale(1 ${haut ? 1 : -1})`}><circle r="34" fill="#fff" stroke={r.encre} strokeOpacity=".16" /><circle r="24" fill="none" stroke={m === 'filet' ? r.a : r.encre} strokeOpacity={m === 'filet' ? 0.9 : 0.14} strokeWidth={m === 'filet' ? 1.6 : 1} />{m === 'arche' ? <path d="M-11 20 V-6 A 11 11 0 0 1 11 -6 V 20Z" fill={serviette} /> : m === 'aucun' ? <rect x="-7" y="-26" width="14" height="52" fill={serviette} /> : <rect x="-12" y="-17" width="24" height="34" rx="1" fill={serviette} transform={m === 'confetti' ? 'rotate(-12)' : undefined} />}<g stroke={r.encre} strokeOpacity=".55" strokeWidth="2" strokeLinecap="round"><path d="M-44 -20 V20M44 -20 V20M50 -14 V18" /></g><circle cx="33" cy="40" r="8.5" fill="#fff" fillOpacity=".5" stroke={r.encre} strokeOpacity=".3" /></g>;
  return <svg className="table-dressee" viewBox="0 0 520 340" role="img" aria-label="Une table dressée dans ce style"><rect width="520" height="340" fill={bois} fillOpacity={m === 'aucun' ? 1 : 0.86} /><rect y="22" width="520" height="296" fill={nappe} />{m === 'confetti' && Array.from({ length: 14 }, (_, i) => <rect key={i} x={i * 40} y="22" width="18" height="296" fill={r.papier} fillOpacity=".55" />)}{(m === 'filet' || m === 'sapin') && <g stroke={r.a} fill="none"><path d="M0 30 H520M0 310 H520" strokeWidth="2" /><path d="M0 35 H520M0 305 H520" strokeWidth=".7" /></g>}{m !== 'aucun' && <rect y="146" width="520" height="48" fill={r.c} fillOpacity=".3" />}
    {[76, 198, 320, 442].flatMap((x) => [couvert(x, true), couvert(x, false)])}
    {m === 'sapin' ? <Sapin l={520} y={132} k={1.5} {...parure(r)} /> : m === 'branche' || m === 'arche' ? <><Rameau x={0} y={174} l={280} a={-1} tige={r.encre} feuille={r.a} n={24} /><Rameau x={520} y={168} l={280} a={179} tige={r.encre} feuille={r.b} n={24} /></> : m === 'aucun' ? <Rameau x={130} y={176} l={250} a={-3} tige={r.encre} feuille={r.a} n={13} /> : Array.from({ length: 13 }, (_, i) => fleur(22 + i * 40 + g() * 14, 157 + g() * 28, 13 + g() * 9, r.tous[i % 3]))}
    {(m === 'aucun' ? [90, 430] : [60, 168, 262, 356, 470]).map((x, i) => <g key={x}><circle cx={x} cy={i % 2 ? 152 : 190} r="17" fill="#FFD98A" fillOpacity=".3" /><circle cx={x} cy={i % 2 ? 152 : 190} r="6" fill={m === 'confetti' ? r.a : '#fff'} stroke={r.encre} strokeOpacity=".35" /><circle cx={x} cy={i % 2 ? 152 : 190} r="1.8" fill="#E9A23B" /></g>)}</svg>;
}
/** La couverture d'une planche sans photo : sa palette, son ornement, ses lettres. */
export function Affiche({ p, petit }: { p: P; petit?: boolean }) {
  const r = roles(p); return <div className={cx('affiche', petit && 'reduite', `motif-${p.motif ?? 'filet'}`)} style={{ background: r.papier, color: r.encre }}><svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" aria-hidden>{p.motif === 'aucun' ? <><rect x="214" width="86" height="200" fill={r.b} /><rect x="250" width="50" height="200" fill={r.a} /></> : <Ornement p={p} l={300} h={200} />}</svg><p style={lettre(p, petit ? 12 : 10.5)}>{p.nom}</p></div>;
}
