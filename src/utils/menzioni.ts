// --- PERSONE TAGGATE NEGLI EVENTI ---
//
// Scrivendo si usa "@Marco"; si salva `@[Marco](idNodo)`. L'id tiene il legame
// se la persona cambia nome, il nome salvato resta leggibile se la persona
// viene eliminata dal genogramma. Questo file fa le conversioni nei due sensi.
import { extractYear } from './dates';

type Persona = { id: string; name: string; birthDate?: string };

const NUOVO = 'nuovo:';     // segnaposto per chi non è ancora nel genogramma
const TOKEN = /@\[([^\]\n]*)\]\(([^)\n]*)\)/g;
const PAROLA = /[\p{L}\p{M}\p{N}_]/u;

const norma = (s: string) => s
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'");

// Parentesi quadre e a capo spezzerebbero il token: nel nome non possono stare.
const pulisci = (nome: string) => (nome || '').replace(/[[\]]/g, ' ').replace(/\s+/g, ' ').trim();

const token = (nome: string, id: string) => `@[${pulisci(nome)}](${id})`;

/** Un'etichetta unica per persona, quella che si scrive dopo la "@". */
export const etichettePersone = (p: Persona[]): Map<string, string> => {
    const conNome = p.map((x) => ({ ...x, nome: pulisci(x.name) })).filter((x) => x.nome);
    const gruppi = new Map<string, typeof conNome>();
    for (const x of conNome) {
        const k = norma(x.nome);
        gruppi.set(k, [...(gruppi.get(k) ?? []), x]);
    }
    // I nomi scritti alla lettera sono già presi: un "Marco (2)" vero non va duplicato.
    const usate = new Set(gruppi.keys());
    const out = new Map<string, string>();
    for (const [k, gruppo] of gruppi) {
        if (gruppo.length === 1) { out.set(gruppo[0].id, gruppo[0].nome); continue; }
        const anni = gruppo.map((x) => extractYear(x.birthDate ?? ''));
        // Nessun omonimo tiene il nome nudo: "@Marco" si legherebbe in silenzio a
        // uno dei due, invece di chiedere quale.
        let n = 1;
        gruppo.forEach((x, i) => {
            const conAnno = `${x.nome} (${anni[i]})`;
            if (anni[i] && anni.indexOf(anni[i]) === anni.lastIndexOf(anni[i]) && !usate.has(norma(conAnno))) {
                usate.add(norma(conAnno));
                out.set(x.id, conAnno);
            } else {
                while (usate.has(`${k} (${n})`)) n++;
                usate.add(`${k} (${n})`);
                out.set(x.id, `${x.nome} (${n})`);
            }
        });
    }
    // Stesso ordine delle persone in ingresso.
    return new Map(conNome.map((x) => [x.id, out.get(x.id)!]));
};

export const daTokenATesto = (text: string, p: Persona[]): string => {
    const etichette = etichettePersone(p);
    return text.replace(TOKEN, (_t, nome: string, id: string) => {
        const e = etichette.get(id);
        return e ? `@${e}` : nome;
    });
};

export interface EsitoMenzioni { text: string; nuove: string[]; ambigue: string[] }

/** Se in `testo` da `pos` c'è `etichetta` (senza badare a maiuscole e accenti), dove finisce. */
const fineEtichetta = (testo: string, pos: number, etichetta: string): number => {
    const cercata = norma(etichetta);
    let letto = '';
    let i = pos;
    while (i < testo.length && letto.length < cercata.length) {
        const c = String.fromCodePoint(testo.codePointAt(i)!);
        i += c.length;
        if (/[\s_]/.test(c)) { if (!letto.endsWith(' ')) letto += ' '; }
        else letto += norma(c);
        if (!cercata.startsWith(letto)) return -1;
    }
    if (letto !== cercata) return -1;
    while (i < testo.length && /[\u0300-\u036f]/.test(testo[i])) i++;
    // "Marco" non deve prendere "Marcone", né "Anna" prendere "Anna-Rita".
    const dopo = testo.slice(i, i + 2);
    if (PAROLA.test(dopo.charAt(0)) || /^-\p{L}/u.test(dopo)) return -1;
    return i;
};

export const daTestoAToken = (testo: string, p: Persona[]): EsitoMenzioni => {
    // Dalla più lunga: "Anna Maria" prima di "Anna".
    const etichette = [...etichettePersone(p)].sort((a, b) => b[1].length - a[1].length);
    const nomi = new Map(p.map((x) => [x.id, pulisci(x.name)]));
    const nuove = new Map<string, string>();      // chiave normalizzata → nome scritto la prima volta
    const ambigue = new Map<string, string>();
    let out = '';
    let copiato = 0;

    const sostituisci = (da: number, a: number, con: string) => {
        out += testo.slice(copiato, da) + con;
        copiato = a;
    };

    const gia = new RegExp(TOKEN.source, 'y');
    for (let i = 0; i < testo.length; i++) {
        if (testo[i] !== '@') continue;
        // Preceduta da una lettera è un indirizzo e-mail, non un tag.
        if (i > 0 && PAROLA.test(testo[i - 1])) continue;
        gia.lastIndex = i;
        if (gia.test(testo)) { i = gia.lastIndex - 1; continue; }

        let trovata = false;
        for (const [id, etichetta] of etichette) {
            const fine = fineEtichetta(testo, i + 1, etichetta);
            if (fine < 0) continue;
            sostituisci(i, fine, token(nomi.get(id)!, id));
            i = fine - 1;
            trovata = true;
            break;
        }
        if (trovata) continue;

        const m = /^\p{L}[\p{L}\p{M}\p{N}_'’-]*/u.exec(testo.slice(i + 1));
        if (!m) continue;
        const parola = m[0].replace(/['’]s$/i, '').replace(/['’_-]+$/, '');
        const nome = parola.replace(/_+/g, ' ');
        const k = norma(nome);
        const quante = k.split(' ').length;
        const candidati = etichette.filter(([id]) => norma(nomi.get(id)!).split(' ').slice(0, quante).join(' ') === k);
        const fine = i + 1 + parola.length;
        if (candidati.length === 1) {
            const [id] = candidati[0];
            sostituisci(i, fine, token(nomi.get(id)!, id));
        } else if (candidati.length > 1) {
            if (!ambigue.has(k)) ambigue.set(k, nome);
        } else {
            if (!nuove.has(k)) nuove.set(k, nome.charAt(0).toLocaleUpperCase('it') + nome.slice(1));
            const scelto = nuove.get(k)!;
            sostituisci(i, fine, token(scelto, NUOVO + scelto));
        }
        i = fine - 1;
    }
    return { text: out + testo.slice(copiato), nuove: [...nuove.values()], ambigue: [...ambigue.values()] };
};

/** Sostituisce i segnaposto con gli id delle persone appena create. */
export const risolviNuove = (text: string, ids: Map<string, string>): string =>
    text.replace(TOKEN, (t, nome: string, id: string) => {
        if (!id.startsWith(NUOVO)) return t;
        const vero = ids.get(id.slice(NUOVO.length));
        return vero ? token(nome, vero) : t;
    });

export type Pezzo =
    | { tipo: 'testo'; testo: string }
    | { tipo: 'persona'; id: string; nome: string; presente: boolean };

export const spezzaMenzioni = (text: string, p: Persona[]): Pezzo[] => {
    const persone = new Map(p.map((x) => [x.id, x]));
    const out: Pezzo[] = [];
    let ultimo = 0;
    for (const m of text.matchAll(TOKEN)) {
        if (m.index > ultimo) out.push({ tipo: 'testo', testo: text.slice(ultimo, m.index) });
        const [tutto, salvato, id] = m;
        const persona = persone.get(id);
        out.push({ tipo: 'persona', id, nome: pulisci(persona?.name ?? '') || salvato, presente: !!persona });
        ultimo = m.index + tutto.length;
    }
    if (ultimo < text.length) out.push({ tipo: 'testo', testo: text.slice(ultimo) });
    return out;
};

export const idMenzionati = (text: string): string[] =>
    [...new Set([...text.matchAll(TOKEN)].map((m) => m[2]).filter((id) => id && !id.startsWith(NUOVO)))];

/** La "@..." che si sta scrivendo prima del cursore, per proporre i nomi. */
export const menzioneAttiva = (testo: string, cursore: number): { inizio: number; query: string } | null => {
    const prima = testo.slice(0, cursore);
    const inizio = prima.lastIndexOf('@');
    if (inizio < 0 || (inizio > 0 && PAROLA.test(prima[inizio - 1]))) return null;
    const query = prima.slice(inizio + 1);
    // Un token già fatto, uno spazio subito o la punteggiatura chiudono il tag.
    if (/^[\s[]|[\n,.;:!?\]]/.test(query)) return null;
    if (query.split(' ').length > 3) return null;
    return { inizio, query };
};

export const cercaPersone = (query: string, p: Persona[]): Persona[] => {
    const etichette = etichettePersone(p);
    const q = norma(query).replace(/[\s_]+/g, ' ').trim();
    const trovate: { persona: Persona; grado: number }[] = [];
    for (const persona of p) {
        const e = etichette.get(persona.id);
        if (!e) continue;
        const n = norma(e);
        const grado = n.startsWith(q) ? 0 : ` ${n}`.includes(` ${q}`) ? 1 : n.includes(q) ? 2 : -1;
        if (grado >= 0) trovate.push({ persona, grado });
    }
    return trovate.sort((a, b) => a.grado - b.grado).slice(0, 6).map((x) => x.persona);
};
