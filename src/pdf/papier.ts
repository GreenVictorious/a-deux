/** Une feuille A4 qui reprend le carnet : un double filet d'or en marge, des lignes, le monogramme. Tout est fabriqué sur l'appareil. */
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import texteUrl from './polices/texte.ttf?url';
import grasUrl from './polices/gras.ttf?url';
import titreUrl from './polices/titre.ttf?url';
import { COURONNE, L as LL, PERLES, R as RR } from '../ui/monogramme.ts';

export const couleur = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
export const ENCRE = couleur('#13291f'); export const GRIS = couleur('#53635a'); export const LIGNE = couleur('#d3dace'); const OR = couleur('#b98b3b');
const L = 595.28; const H = 841.89; const MARGE = 104; const DROITE = 48; const BAS = 58;
type Style = { taille?: number; police?: 'texte' | 'gras' | 'titre'; encre?: RGB };
let polices: Promise<ArrayBuffer[]> | null = null;
const charger = () => (polices ??= Promise.all([texteUrl, grasUrl, titreUrl].map((u) => fetch(u).then((r) => r.arrayBuffer()))).catch((x) => { polices = null; throw x; }));

export class Papier {
  page!: PDFPage; y = 0; readonly x = MARGE + 18; readonly largeur = L - MARGE - 18 - DROITE;
  private constructor(readonly doc: PDFDocument, readonly p: { texte: PDFFont; gras: PDFFont; titre: PDFFont }, readonly pied: string) { this.nouvelle(); }
  static async ouvrir(titre: string) {
    const doc = await PDFDocument.create(); doc.registerFontkit(fontkit); doc.setTitle(titre); doc.setLanguage('fr-FR'); doc.setCreator('À deux');
    const [t, g, b] = await charger(); const [texte, gras, ti] = await Promise.all([t, g, b].map((x) => doc.embedFont(x, { subset: true })));
    return new Papier(doc, { texte, gras, titre: ti }, titre);
  }
  nouvelle() {
    this.page = this.doc.addPage([L, H]); this.y = H - 58;
    for (const x of [MARGE - 1.4, MARGE + 1.4]) this.page.drawLine({ start: { x, y: 0 }, end: { x, y: H }, thickness: 0.5, color: OR, opacity: 0.8 });
    const k = 0.31; const o = { x: 21, y: H - 26, scale: k }; for (const d of [COURONNE, RR]) this.page.drawSvgPath(d, { ...o, color: OR }); this.page.drawSvgPath(LL, { ...o, color: couleur('#8a6424') }); for (const [x, y] of PERLES) this.page.drawCircle({ x: o.x + x * k, y: o.y - y * k, size: 3.6 * k, color: OR }); this.page.drawRectangle({ x: o.x + 69 * k, y: o.y - 56 * k, width: 62 * k, height: 3 * k, color: OR });
  }
  place(h: number) { if (this.y - h < BAS) this.nouvelle(); }
  /** Les caractères absents de la police (émojis…) sont retirés plutôt que de faire échouer la feuille. */
  net(f: PDFFont, s: string) { const ok = new Set(f.getCharacterSet()); return [...s.replace(/[\u202f\u00a0\u2009]/g, ' ').replace(/\u2212/g, '-')].filter((c) => c === '\n' || ok.has(c.codePointAt(0)!)).join(''); }
  couper(s: string, l: number, o: Style = {}): string[] {
    const f = this.p[o.police ?? 'texte']; const t = o.taille ?? 10.5; const r: string[] = [];
    for (const para of this.net(f, s).split('\n')) { let c = ''; for (const m of para.split(' ')) { const e = c ? `${c} ${m}` : m; if (f.widthOfTextAtSize(e, t) > l && c) { r.push(c); c = m; } else c = e; } r.push(c); }
    return r;
  }
  ecrire(s: string, o: Style & { x?: number; largeur?: number; interligne?: number; apres?: number } = {}) {
    const t = o.taille ?? 10.5; const i = (o.interligne ?? 1.42) * t;
    for (const l of this.couper(s, o.largeur ?? this.largeur, o)) { this.place(i); this.y -= i; this.page.drawText(l, { x: o.x ?? this.x, y: this.y + i * 0.26, size: t, font: this.p[o.police ?? 'texte'], color: o.encre ?? ENCRE }); }
    this.y -= o.apres ?? 0;
  }
  titre(s: string, sous?: string) { this.y += 12; this.ecrire(s, { police: 'titre', taille: 33, interligne: 1.12, apres: 5 }); if (sous) this.ecrire(sous, { encre: GRIS, taille: 11 }); this.y -= 16; }
  section(s: string) { this.place(74); this.y -= 14; this.ecrire(s, { police: 'titre', taille: 18, interligne: 1.3, apres: 5 }); this.regle(); }
  regle() { this.page.drawLine({ start: { x: 0, y: this.y }, end: { x: L, y: this.y }, thickness: 0.5, color: LIGNE }); }
  /** Une ligne du cahier : ce qui est dans la marge, le texte, et à droite un chiffre. */
  ligne(o: { marge?: string; titre: string; detail?: string; droite?: string; case?: boolean }) {
    const fd = this.p.gras; const ld = o.droite ? fd.widthOfTextAtSize(this.net(fd, o.droite), 10.5) + 12 : 0; const lt = this.largeur - ld;
    const a = this.couper(o.titre, lt, { police: 'gras' }); const b = o.detail ? this.couper(o.detail, lt, { taille: 9.5 }) : []; const h = a.length * 14.5 + b.length * 13 + 12;
    this.place(h); const haut = this.y; let y = haut - 6;
    for (const l of a) { y -= 14.5; this.page.drawText(l, { x: this.x, y: y + 3.6, size: 10.5, font: fd, color: ENCRE }); }
    for (const l of b) { y -= 13; this.page.drawText(l, { x: this.x, y: y + 3.6, size: 9.5, font: this.p.texte, color: GRIS }); }
    if (o.marge) { const m = this.net(fd, o.marge); const t = 10; this.page.drawText(m, { x: MARGE - 14 - fd.widthOfTextAtSize(m, t), y: haut - 17, size: t, font: fd, color: ENCRE }); }
    if (o.case) this.page.drawRectangle({ x: MARGE - 27, y: haut - 19, width: 10, height: 10, borderColor: GRIS, borderWidth: 0.8 });
    if (o.droite) { const m = this.net(fd, o.droite); this.page.drawText(m, { x: L - DROITE - fd.widthOfTextAtSize(m, 10.5), y: haut - 16.9, size: 10.5, font: fd, color: ENCRE }); }
    this.y = haut - h; this.regle();
  }
  async image(b: Uint8Array | ArrayBuffer, mime: string): Promise<PDFImage | null> { try { return mime === 'image/png' ? await this.doc.embedPng(b) : await this.doc.embedJpg(b); } catch { return null; } }
  async finir(): Promise<Blob> {
    const l = this.doc.getPages(); const f = this.p.texte; const quand = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' }).format(new Date());
    l.forEach((p, i) => { const t = this.net(f, `${this.pied}, au ${quand}`); p.drawText(t, { x: this.x, y: 30, size: 8, font: f, color: GRIS }); const n = `${i + 1} / ${l.length}`; p.drawText(n, { x: L - DROITE - f.widthOfTextAtSize(n, 8), y: 30, size: 8, font: f, color: GRIS }); });
    return new Blob([await this.doc.save() as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
  }
}
