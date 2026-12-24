// --- DATE DEL CICLO DI VITA ---
//
// Durante il colloquio la data si scrive come viene detta: "85", "marzo 85",
// "estate del '90", "verso i 12 anni". Il terapeuta non può fermarsi a
// correggere un formato: qui si riconosce quello che ha scritto e lo si
// riporta a una forma unica (l'etichetta), che è anche ciò che si salva.
// Per questo l'etichetta deve essere IDEMPOTENTE: rileggendola si deve
// ottenere la stessa etichetta e la stessa posizione nell'elenco.
//
// Ciò che non si riconosce (o è impossibile, come il 30/02) non si "aggiusta":
// resta com'è stato scritto e finisce in fondo, così l'errore si vede.

export interface DataVita {
    ok: boolean;
    label: string;
    sort: number;       // anno*10000 + mese*100 + giorno; mese/giorno 0 se ignoti
    fine?: number;      // solo per gli intervalli chiusi: fine, sulla stessa scala di `sort`
    year?: number;      // anno di inizio
}

interface Opzioni { annoNascita?: number; today?: Date }

const ANNO_MIN = 1700;
const ANNI_FUTURI = 30;     // si possono annotare progetti ("pensione nel 2040")

const MESI = [
    'gen(?:naio)?', 'feb(?:braio)?', 'mar(?:zo)?', 'apr(?:ile)?', 'mag(?:gio)?', 'giu(?:gno)?',
    'lug(?:lio)?', 'ago(?:sto)?', 'set(?:t(?:embre)?)?', 'ott(?:obre)?', 'nov(?:embre)?', 'dic(?:embre)?',
].map((m) => new RegExp(`^${m}$`));

// Mese convenzionale di stagioni e periodi: serve solo a ordinarli tra le date dell'anno.
const PERIODI: [RegExp, string, number][] = [
    [/^prim(?:avera)?$/, 'Primavera', 3],
    [/^est(?:ate)?$/, 'Estate', 6],
    [/^aut(?:unno)?$/, 'Autunno', 9],
    [/^inv(?:erno)?$/, 'Inverno', 12],
    [/^inizio$/, 'Inizio', 1],
    [/^meta$/, 'Metà', 6],
    [/^fine$/, 'Fine', 12],
];

const due = (n: number) => String(n).padStart(2, '0');
const chiave = (a: number, m = 0, g = 0) => a * 10000 + m * 100 + g;

/** Minuscole, senza accenti, un solo tipo di apostrofo e di trattino, spazi compressi. */
const normalizza = (s: string) => s
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[‐‑‒–—―]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

interface Contesto { oggi: Date; annoNascita?: number }

const annoValido = (a: number, c: Contesto) => a >= ANNO_MIN && a <= c.oggi.getFullYear() + ANNI_FUTURI;

// Un anno a due cifre in un'anamnesi guarda al passato: "30" è il 1930, non il 2030.
const secolo = (yy: number, c: Contesto) => (yy > c.oggi.getFullYear() % 100 ? 1900 : 2000) + yy;

/** "1985", "85" o "'85" → 1985; null se non è un anno. */
const leggiAnno = (s: string, c: Contesto): number | null => {
    const m = /^(?:(\d{4})|'? ?(\d{2}))$/.exec(s);
    if (!m) return null;
    const a = m[1] ? Number(m[1]) : secolo(Number(m[2]), c);
    return annoValido(a, c) ? a : null;
};

const voce = (label: string, a: number, mese = 0, giorno = 0): DataVita =>
    ({ ok: true, label, sort: chiave(a, mese, giorno), year: a });

const soloAnno = (a: number, c: Contesto) => (annoValido(a, c) ? voce(String(a), a) : null);

const meseAnno = (mese: number, a: number | null) =>
    a !== null && mese >= 1 && mese <= 12 ? voce(`${due(mese)}/${a}`, a, mese) : null;

const giornoIntero = (g: number, mese: number, a: number | null) => {
    if (a === null || mese < 1 || mese > 12 || g < 1) return null;
    // Il giorno 0 del mese successivo è l'ultimo del mese: copre anche i bisestili.
    if (g > new Date(a, mese, 0).getDate()) return null;
    return voce(`${due(g)}/${due(mese)}/${a}`, a, mese, g);
};

const meseDaNome = (s: string) => MESI.findIndex((re) => re.test(s)) + 1;

/** Date scritte solo con cifre e separatori. */
const numerica = (s: string, c: Contesto): DataVita | null => {
    let m = /^(\d{4}) ?[-/. ] ?(\d{1,2}) ?[-/. ] ?(\d{1,2})$/.exec(s);       // ISO
    if (m) return giornoIntero(Number(m[3]), Number(m[2]), leggiAnno(m[1], c));
    m = /^(\d{1,2}) ?[-/. ] ?(\d{1,2}) ?[-/. ] ?('?\d{2}|\d{4})$/.exec(s);
    if (m) return giornoIntero(Number(m[1]), Number(m[2]), leggiAnno(m[3], c));
    m = /^(\d{1,2}) ?[-/. ] ?('?\d{2}|\d{4})$/.exec(s);                        // mese e anno
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return meseAnno(Number(m[1]), leggiAnno(m[2], c));
    m = /^(\d{4}) ?[-/.] ?(\d{1,2})$/.exec(s);                                 // anno e mese
    if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return meseAnno(Number(m[2]), leggiAnno(m[1], c));
    if (/^\d{8}$/.test(s)) {
        return giornoIntero(Number(s.slice(0, 2)), Number(s.slice(2, 4)), leggiAnno(s.slice(4), c));
    }
    if (/^\d{6}$/.test(s)) {
        // Prima GGMMAA; se non è una data possibile, MMAAAA.
        return giornoIntero(Number(s.slice(0, 2)), Number(s.slice(2, 4)), leggiAnno(s.slice(4), c))
            ?? meseAnno(Number(s.slice(0, 2)), leggiAnno(s.slice(2), c));
    }
    return null;
};

/** Una data puntuale (anno, mese, giorno, stagione, decennio). */
const singola = (s: string, c: Contesto): DataVita | null => {
    const anno = leggiAnno(s, c);
    if (anno !== null) return voce(String(anno), anno);

    let m = /^anni ?'? ?(\d{2}|\d{4})$/.exec(s);
    if (m) {
        const n = Number(m[1]);
        const decennio = m[1].length === 4 ? n : secolo(n, c);
        if (decennio % 10 !== 0 || !annoValido(decennio, c)) return null;
        // La forma breve si usa solo se rileggendola si torna allo stesso decennio.
        const breve = decennio >= 1900 && decennio < 2000 && secolo(decennio % 100, c) === decennio;
        return voce(breve ? `Anni '${due(decennio % 100)}` : `Anni ${decennio}`, decennio);
    }

    m = /^(?:(\d{1,2})(?:°|º)? )?([a-z]+)\.? (?:del )?('? ?\d{2}|\d{4})$/.exec(s);
    if (m) {
        const a = leggiAnno(m[3], c);
        const mese = meseDaNome(m[2]);
        if (mese) return m[1] ? giornoIntero(Number(m[1]), mese, a) : meseAnno(mese, a);
        const periodo = m[1] ? undefined : PERIODI.find(([re]) => re.test(m![2]));
        return periodo && a !== null ? voce(`${periodo[1]} ${a}`, a, periodo[2]) : null;
    }
    return numerica(s, c);
};

/** Date dette rispetto a oggi, o all'età della persona. */
const relativa = (s: string, c: Contesto): DataVita | null => {
    const anno = c.oggi.getFullYear();
    if (s === 'oggi' || s === 'ieri') {
        const d = new Date(anno, c.oggi.getMonth(), c.oggi.getDate() - (s === 'ieri' ? 1 : 0));
        return giornoIntero(d.getDate(), d.getMonth() + 1, d.getFullYear());
    }
    if (/^quest' ?anno$/.test(s)) return soloAnno(anno, c);
    if (/^(?:l' ?anno scorso|anno scorso|lo scorso anno)$/.test(s)) return soloAnno(anno - 1, c);
    let m = /^(\d{1,3}|un) ann[oi] fa$/.exec(s);
    if (m) return soloAnno(anno - (m[1] === 'un' ? 1 : Number(m[1])), c);
    // L'età ha senso solo se si sa quando è nata la persona.
    m = /^(?:(?:a |all'eta di )?(\d{1,3}) anni|(\d{1,3})a|(?:all')?eta:? (?:di )?(\d{1,3})(?: anni)?)$/.exec(s);
    if (m && c.annoNascita) {
        const eta = Number(m[1] ?? m[2] ?? m[3]);
        return eta <= 130 ? soloAnno(c.annoNascita + eta, c) : null;
    }
    return null;
};

/** Intervalli tra due anni, chiusi ("85-90") o aperti ("dal 1985"). */
const intervallo = (s: string, c: Contesto): DataVita | null => {
    const aperto = /^dal ('? ?\d{2}|\d{4})$/.exec(s);
    if (aperto) {
        const a = leggiAnno(aperto[1], c);
        return a === null ? null : voce(`dal ${a}`, a);
    }
    const m = /^(?:dal )?('? ?\d{2}|\d{4})(?: ?[-/] ?| al )('? ?\d{2}|\d{4})$/.exec(s);
    if (!m) return null;
    const da = leggiAnno(m[1], c);
    let a = leggiAnno(m[2], c);
    if (da === null || a === null) return null;
    if (m[2].length < 4) {
        // La fine a due cifre segue il secolo dell'inizio: "1985-90", "1898-02".
        const yy = a % 100;
        const stesso = da - (da % 100) + yy;
        if (stesso >= da) a = stesso;
        else if ((da % 100) - yy > 50) a = stesso + 100;
        else return null;
    }
    if (a < da || !annoValido(a, c)) return null;
    return { ...voce(`${da}–${a}`, da), fine: chiave(a) };
};

const riconosci = (s: string, c: Contesto): DataVita | null => {
    // "3-85" è mese e anno, "85-90" un intervallo: la lettura puntuale ha la precedenza.
    const esatta = relativa(s, c) ?? singola(s, c) ?? intervallo(s, c);
    if (esatta) return esatta;

    const prima = /^(?:~|circa |ca\.? |verso (?:il |l')?|intorno al(?:l')? ?)(.+)$/.exec(s.replace(/^~ /, '~'));
    const dopo = /^(.+?)(?: ?\?| circa| ca\.?)$/.exec(s);
    const nucleo = (prima ?? dopo)?.[1].trim();
    if (!nucleo) return null;
    const dentro = riconosci(nucleo, c);
    if (!dentro) return null;
    return { ...dentro, label: dentro.label.startsWith('~') ? dentro.label : `~${dentro.label}` };
};

export const leggiDataVita = (input: string, opts: Opzioni = {}): DataVita => {
    const originale = (input || '').trim();
    const c: Contesto = { oggi: opts.today ?? new Date(), annoNascita: opts.annoNascita };
    const trovata = originale ? riconosci(normalizza(originale), c) : null;
    return trovata ?? { ok: false, label: originale, sort: Infinity };
};

/** Copia in ordine cronologico; a parità (e per le date ignote) resta l'ordine di partenza. */
export const ordinaEventi = <T extends { date: string }>(eventi: T[]): T[] =>
    eventi
        .map((evento) => ({ evento, sort: leggiDataVita(evento.date).sort }))
        // Confronto e non sottrazione: Infinity - Infinity non è un numero.
        .sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0))
        .map((x) => x.evento);

// Numeri divisi da spazi (anche attorno a un trattino): in una riga incollata
// il secondo numero è quasi sempre parte del testo ("1985 - 3 figli").
const NUMERI_STACCATI = /\d(?: +[-–—/.,]? *| *[-–—/.,] +)'?\d/;
const ANNI_STACCATI = /^\D*\d{4} *[-–—/] *\d{4}\D*$/;

/** Divide una riga di un elenco incollato in data e testo. */
export const separaDataETesto = (riga: string, opts: Opzioni = {}): { date: string; text: string } => {
    const pulita = (riga || '')
        .replace(/^\s*(?:(?:[-–—*•·◦▪‣>]+|\d{1,2}\))\s*)?/, '')
        .trimEnd();
    // Dalla porzione più lunga alla più corta, tagliando solo dove c'è un separatore.
    for (let i = Math.min(pulita.length, 40); i > 0; i--) {
        if (i < pulita.length && !/[\s:\-–—,;]/.test(pulita[i])) continue;
        const testa = pulita.slice(0, i).trim();
        if (NUMERI_STACCATI.test(testa) && !ANNI_STACCATI.test(testa)) continue;
        const data = leggiDataVita(testa, opts);
        if (!data.ok) continue;
        const coda = pulita.slice(i).replace(/^[\s:\-–—,;]+/, '');
        // "12 figli" o "12 anni di matrimonio" non cominciano con l'anno 2012.
        if (/^\d{1,2}$/.test(testa) && /^(?:\d|(?:ann[oi]|mes[ei]|giorni|settiman[ae]|figli[oe]?)(?![a-z]))/i.test(coda)) continue;
        return { date: data.label, text: coda };
    }
    return { date: '', text: pulita };
};
