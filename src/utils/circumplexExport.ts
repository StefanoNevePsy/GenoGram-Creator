// --- ESPORTAZIONE DEI DIAGRAMMI CIRCONFLESSI (PNG / SVG) ---
//
// SCELTA: un renderer a stringhe, non renderToStaticMarkup dei componenti React.
// CircumplexChart è interattivo (useId, tabIndex, gestori, stile inline) e il
// markup statico lo porterebbe nel file; soprattutto qui servono cose che il
// componente non ha (titolo, didascalia, grafico di confronto con molti punti,
// sfondo opaco). Si condivide invece la geometria pura di utils/circumplex.ts
// (puntoNelGrafico, livelli, tipoSistema), così il disegno non può divergere.
// In più il builder resta una funzione pura: si prova in node, senza DOM.
//
// Le tinte delle zone usano tinta(): var(--geno-*, fallback). Un file esportato
// non ha le variabili CSS del tema, quindi la parte DOM (preparaSvg) le copia
// sulla radice con copiaTemaInSvg, esattamente come le altre esportazioni.

import type { NodeGroup } from '../types';
import type { CircumplexColori } from '../components/circumplex';
import {
    VALORI_INIZIALI, clamp100, descriviCircumplex, livelloCoesione, livelloFlessibilita,
    puntoNelGrafico, tipoSistema,
} from './circumplex';
import type { CircumplexValues } from './circumplex';
import { tinta, copiaTemaInSvg } from './tema';
import { embedFonts } from './exportStyle';

export interface OpzioniCircumplexExport {
    /** Font-family della radice (quello del testo sul canvas); assente = sans-serif. */
    fontFamily?: string;
    /** Sostituisce le etichette dei gruppi con "Gruppo 1", "Gruppo 2"… (le etichette sono testo libero e possono contenere un cognome). */
    anonimo?: boolean;
    /** Solo per il singolo: posizione (1-based) del gruppo tra tutti i circonflessi, usata dal nome anonimo. */
    indice?: number;
}

const NS = 'http://www.w3.org/2000/svg';
const VERDE = tinta('#16a34a');
const ARANCIO = tinta('#d97706');
const ROSSO = tinta('#dc2626');

// Piccola palette distinguibile (daltonici inclusi, Okabe-Ito) per i punti del confronto.
const PALETTE = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#D55E00', '#56B4E9', '#8c6d1f', '#7a3ea1'];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const taglia = (s: string, max: number) => (s.length > max ? s.slice(0, Math.max(1, max - 1)).trimEnd() + '…' : s);
const n1 = (v: number) => String(Math.round(v * 10) / 10);

const valori = (g: NodeGroup): CircumplexValues & { date?: string } => g.circumplex ?? VALORI_INIZIALI;
const nomeGruppo = (g: NodeGroup, i: number, anonimo?: boolean) => anonimo ? `Gruppo ${i}` : (g.label.trim() || `Gruppo ${i}`);
const coloreTipo = (k: string) => k === 'bilanciato' ? VERDE : k === 'medio' ? ARANCIO : ROSSO;
const dataIt = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('/') : d;

const LIV_COES = ['Disimp.', 'Separata', 'Connessa', 'Invisch.'];
const LIV_FLESS = ['Rigida', 'Strutt.', 'Flessib.', 'Caotica'];

interface Punto { v: CircumplexValues; colore?: string }

/** Il grafico (stessa grafica della sidebar) in un <g> posizionato in x,y; `punti` ne ha uno solo nel singolo, N nel confronto. */
const grafico = (id: string, x: number, y: number, size: number, colori: CircumplexColori, punti: Punto[], etichette?: string[]) => {
    const k = Math.max(1, Math.min(1.5, size / 220));
    const pad = 28 * k, inner = size - 2 * pad, cell = inner / 4, c = size / 2, r = inner / 2;
    let s = `<g transform="translate(${n1(x)} ${n1(y)})">`;
    s += `<defs><clipPath id="${id}"><circle cx="${n1(c)}" cy="${n1(c)}" r="${n1(r)}"/></clipPath></defs>`;
    s += `<g clip-path="url(#${id})">`;
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
        const estremi = Number(col === 0 || col === 3) + Number(3 - row === 0 || 3 - row === 3);
        const [fill, op] = estremi === 0 ? [VERDE, 0.18] : estremi === 1 ? [ARANCIO, 0.14] : [ROSSO, 0.16];
        s += `<rect x="${n1(pad + col * cell)}" y="${n1(pad + row * cell)}" width="${n1(cell)}" height="${n1(cell)}" style="fill:${fill}" fill-opacity="${op}"/>`;
    }
    s += `<g stroke="${colori.bordo}" stroke-width="0.8" fill="none">`;
    for (const i of [1, 2, 3]) {
        s += `<line x1="${n1(pad + i * cell)}" y1="${n1(pad)}" x2="${n1(pad + i * cell)}" y2="${n1(pad + inner)}"/>`;
        s += `<line x1="${n1(pad)}" y1="${n1(pad + i * cell)}" x2="${n1(pad + inner)}" y2="${n1(pad + i * cell)}"/>`;
    }
    s += `</g></g>`;
    s += `<circle cx="${n1(c)}" cy="${n1(c)}" r="${n1(r)}" fill="none" stroke="${colori.tenue}" stroke-width="1.2"/>`;

    const pts = punti.map(p => puntoNelGrafico(p.v, size, pad));
    if (punti.length === 1) {
        s += `<g stroke="${colori.tenue}" stroke-width="0.9" stroke-dasharray="2 3" opacity="0.6">` +
            `<line x1="${n1(pad)}" y1="${n1(pts[0].y)}" x2="${n1(pad + inner)}" y2="${n1(pts[0].y)}"/>` +
            `<line x1="${n1(pts[0].x)}" y1="${n1(pad)}" x2="${n1(pts[0].x)}" y2="${n1(pad + inner)}"/></g>`;
    }
    s += `<g font-size="${n1(9 * k)}" fill="${colori.tenue}" text-anchor="middle">`;
    LIV_COES.forEach((t, i) => { s += `<text x="${n1(pad + (i + 0.5) * cell)}" y="${n1(size - pad + 11 * k)}">${t}</text>`; });
    LIV_FLESS.forEach((t, i) => {
        const cy = pad + (3 - i + 0.5) * cell, cx = pad - 6 * k;
        s += `<text x="${n1(cx)}" y="${n1(cy)}" transform="rotate(-90 ${n1(cx)} ${n1(cy)})">${t}</text>`;
    });
    s += `</g><g font-size="${n1(10 * k)}" fill="${colori.testo}" text-anchor="middle">` +
        `<text x="${n1(c)}" y="${n1(size - 4)}">Coesione →</text>` +
        `<text x="${n1(9 * k)}" y="${n1(c)}" transform="rotate(-90 ${n1(9 * k)} ${n1(c)})">Flessibilità →</text></g>`;

    // punti: anello di testo + riempimento con filo di sfondo, come l'icona "forte" sul canvas
    const rd = punti.length === 1 ? 5 * k : 6;
    pts.forEach((p, i) => {
        const col = punti[i].colore || colori.accento;
        s += `<circle cx="${n1(p.x)}" cy="${n1(p.y)}" r="${n1(rd + 1.6)}" fill="none" stroke="${colori.testo}" stroke-width="0.8" data-punto="1"/>` +
            `<circle cx="${n1(p.x)}" cy="${n1(p.y)}" r="${n1(rd)}" fill="${col}" stroke="${colori.sfondo}" stroke-width="1.6"/>`;
    });

    // etichette accanto ai punti, con riquadro di sfondo, senza sovrapposizioni (collocazione golosa)
    if (etichette) {
        const FS = 11, H = 16;
        const occupati: { x0: number; y0: number; x1: number; y1: number }[] =
            pts.map(p => ({ x0: p.x - rd - 3, y0: p.y - rd - 3, x1: p.x + rd + 3, y1: p.y + rd + 3 }));
        const tocca = (a: typeof occupati[0], b: typeof occupati[0]) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
        pts.forEach((p, i) => {
            const t = taglia(etichette[i], 22);
            const w = t.length * 6.3 + 10;
            const cand = [
                [p.x + rd + 5, p.y - H / 2], [p.x - rd - 5 - w, p.y - H / 2],
                [p.x - w / 2, p.y - rd - 5 - H], [p.x - w / 2, p.y + rd + 5],
                [p.x + rd + 5, p.y - H / 2 - 18], [p.x + rd + 5, p.y - H / 2 + 18],
                [p.x - rd - 5 - w, p.y - H / 2 - 18], [p.x - rd - 5 - w, p.y - H / 2 + 18],
                [p.x - w / 2, p.y - rd - 5 - 2 * H - 4], [p.x - w / 2, p.y + rd + 5 + H + 4],
            ].map(([x0, y0]) => ({ x0: Math.max(2, Math.min(size - w - 2, x0)), y0: Math.max(2, Math.min(size - H - 2, y0)) }));
            const box = (c0: { x0: number; y0: number }) => ({ x0: c0.x0, y0: c0.y0, x1: c0.x0 + w, y1: c0.y0 + H });
            const scelto = cand.find(c0 => !occupati.some(o => tocca(box(c0), o))) || cand[0];
            occupati.push(box(scelto));
            const col = punti[i].colore || colori.accento;
            s += `<rect x="${n1(scelto.x0)}" y="${n1(scelto.y0)}" width="${n1(w)}" height="${H}" rx="3" fill="${colori.sfondo}" fill-opacity="0.92" stroke="${col}" stroke-width="1"/>` +
                `<text x="${n1(scelto.x0 + w / 2)}" y="${n1(scelto.y0 + H / 2 + FS * 0.35)}" font-size="${FS}" text-anchor="middle" fill="${colori.testo}">${esc(t)}</text>`;
        });
    }
    return s + '</g>';
};

const radice = (w: number, h: number, colori: CircumplexColori, opts: OpzioniCircumplexExport | undefined, corpo: string) =>
    `<svg xmlns="${NS}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="font-family:${esc(opts?.fontFamily || 'sans-serif')}">` +
    // sfondo opaco del tema: il PNG non resta mai trasparente
    `<rect x="0" y="0" width="${w}" height="${h}" fill="${colori.sfondo}"/>${corpo}</svg>`;

const testo = (x: number, y: number, size: number, fill: string, t: string, extra = '') =>
    `<text x="${n1(x)}" y="${n1(y)}" font-size="${size}" fill="${fill}" text-anchor="middle" ${extra}>${esc(t)}</text>`;

/** Un singolo diagramma: titolo, grafico, didascalia (livelli e data). ~420×470. */
export const svgCircumplexSingolo = (g: NodeGroup, colori: CircumplexColori, opts?: OpzioniCircumplexExport): string => {
    const W = 420, H = 470, cv = valori(g);
    const titolo = nomeGruppo(g, opts?.indice ?? 1, opts?.anonimo);
    const [righe1, righe2] = descriviCircumplex(cv).split(' — ');
    let s = testo(W / 2, 32, 18, colori.testo, taglia(titolo, 34), 'font-weight="700"');
    s += grafico('circ-s', 40, 50, 340, colori, [{ v: cv }]);
    s += testo(W / 2, 414, 12, colori.testo, righe1);
    s += testo(W / 2, 433, 12, colori.testo, righe2, 'font-weight="700"');
    if (cv.date) s += testo(W / 2, 452, 11, colori.tenue, `Valutazione del ${dataIt(cv.date)}`);
    return radice(W, H, colori, opts, s);
};

/** Tutti i diagrammi in griglia (2–3 colonne) e, da due gruppi in su, il grafico di confronto sotto. */
export const svgCircumplexTutti = (groups: NodeGroup[], colori: CircumplexColori, opts?: OpzioniCircumplexExport): string => {
    const n = groups.length;
    const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3;
    const CW = 420, CH = 430, TOP = 56;
    const W = cols * CW;
    const righe = Math.ceil(n / cols);
    const nomi = groups.map((g, i) => nomeGruppo(g, i + 1, opts?.anonimo));
    let s = testo(W / 2, 34, 20, colori.testo, 'Circonflessi di Olson', 'font-weight="700"');
    groups.forEach((g, i) => {
        const x0 = (i % cols) * CW, y0 = TOP + Math.floor(i / cols) * CH, cv = valori(g), tipo = tipoSistema(cv);
        s += testo(x0 + CW / 2, y0 + 24, 16, colori.testo, taglia(nomi[i], 34), 'font-weight="700"');
        s += grafico('circ-' + i, x0 + 60, y0 + 38, 300, colori, [{ v: cv }]);
        s += `<text x="${x0 + CW / 2}" y="${y0 + 358}" font-size="13" font-weight="700" text-anchor="middle" style="fill:${coloreTipo(tipo.key)}">${esc(tipo.label)}</text>`;
        s += testo(x0 + CW / 2, y0 + 377, 11.5, colori.testo,
            `${livelloCoesione(cv.cohesion).label} (${clamp100(cv.cohesion)}) · ${livelloFlessibilita(cv.flexibility).label} (${clamp100(cv.flexibility)})`);
        if (cv.date) s += testo(x0 + CW / 2, y0 + 395, 10.5, colori.tenue, `Valutazione del ${dataIt(cv.date)}`);
    });
    let H = TOP + righe * CH;
    if (n >= 2) {
        const size = Math.min(560, W - 40), y0 = H + 4;
        s += `<line x1="40" y1="${H - 6}" x2="${W - 40}" y2="${H - 6}" stroke="${colori.bordo}" stroke-width="1"/>`;
        s += testo(W / 2, y0 + 26, 17, colori.testo, 'Confronto', 'font-weight="700"');
        const punti = groups.map((g, i) => ({ v: valori(g), colore: PALETTE[i % PALETTE.length] }));
        s += grafico('circ-confronto', (W - size) / 2, y0 + 38, size, colori, punti, nomi);
        // legenda: copre anche i casi in cui un'etichetta accanto al punto finisce tagliata
        const lc = W >= 840 ? 2 : 1, lw = (W - 80) / lc;
        let ly = y0 + 38 + size + 22;
        groups.forEach((g, i) => {
            const cv = valori(g), x = 40 + (i % lc) * lw, y = ly + Math.floor(i / lc) * 20;
            s += `<circle cx="${n1(x + 6)}" cy="${n1(y - 4)}" r="5.5" fill="${PALETTE[i % PALETTE.length]}" stroke="${colori.testo}" stroke-width="0.8"/>` +
                `<text x="${n1(x + 18)}" y="${n1(y)}" font-size="11.5" fill="${colori.testo}">${esc(taglia(nomi[i], 30))}` +
                `<tspan fill="${colori.tenue}"> — coesione ${clamp100(cv.cohesion)}, flessibilità ${clamp100(cv.flexibility)}</tspan></text>`;
        });
        H = ly + Math.ceil(n / lc) * 20 + 14;
    }
    return radice(W, H, colori, opts, s);
};

// --- PARTE DOM ---

/** Font del testo sul canvas del tema attivo (i circonflessi devono avere lo stesso carattere del genogramma). */
export const fontTestoCanvas = (): string => {
    try {
        const t = document.querySelector('svg text');
        const f = t ? getComputedStyle(t).fontFamily : '';
        return f || 'sans-serif';
    } catch { return 'sans-serif'; }
};

/**
 * Dal testo SVG all'SVG pronto da salvare: variabili del tema copiate sulla
 * radice (le tinte usano var(--geno-*)) e font incorporati come dati, perché
 * un SVG disegnato come immagine non può caricare file esterni.
 */
const preparaSvg = async (svg: string, origineTema: Element | null, scala = 1): Promise<{ testo: string; w: number; h: number }> => {
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const el = document.importNode(doc.documentElement, true) as unknown as SVGSVGElement;
    const w = parseFloat(el.getAttribute('width') || '0'), h = parseFloat(el.getAttribute('height') || '0');
    el.setAttribute('width', String(w * scala));
    el.setAttribute('height', String(h * scala));
    copiaTemaInSvg(el, origineTema);
    await embedFonts(el);
    return { testo: new XMLSerializer().serializeToString(el), w: w * scala, h: h * scala };
};

const scaricaBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
};

export const scaricaSvg = async (svg: string, fileName: string, origineTema: Element | null = null) => {
    const { testo: t } = await preparaSvg(svg, origineTema);
    scaricaBlob(new Blob([t], { type: 'image/svg+xml;charset=utf-8' }), fileName);
};

export const scaricaPng = async (svg: string, fileName: string, scale: number, origineTema: Element | null = null) => {
    const { testo: t, w, h } = await preparaSvg(svg, origineTema, scale);
    const url = URL.createObjectURL(new Blob([t], { type: 'image/svg+xml;charset=utf-8' }));
    try {
        const img = new Image();
        img.src = url;
        // i font incorporati devono essere decodificati prima del disegno
        try { await img.decode(); } catch { await new Promise<void>(res => { img.onload = () => res(); img.onerror = () => res(); }); }
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(w); canvas.height = Math.round(h);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/png', 1.0));
        if (!blob) return;
        // iPad/mobile: Web Share se disponibile, come nell'esportazione del genogramma
        if (navigator.canShare && navigator.share) {
            try {
                const file = new File([blob], fileName, { type: 'image/png' });
                if (navigator.canShare({ files: [file] })) {
                    await navigator.share({ files: [file], title: 'Circonflesso di Olson' });
                    return;
                }
            } catch (err) { console.warn('Share fallito, provo download classico', err); }
        }
        scaricaBlob(blob, fileName);
    } finally { URL.revokeObjectURL(url); }
};

/** Nome file sicuro dall'etichetta; con export anonimo si usa solo il numero d'ordine (l'etichetta può contenere un cognome). */
export const nomeFileCircumplex = (label: string, indice: number, anonimo: boolean): string => {
    if (anonimo) return `circonflesso-${indice}`;
    const slug = label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return `circonflesso-${slug || indice}`;
};
