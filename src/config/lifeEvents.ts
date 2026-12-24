// --- CATEGORIE DEGLI EVENTI DI VITA ---
//
// Icona e colore di un evento si indovinano dal testo, per non chiedere nulla
// al terapeuta durante il colloquio. Meglio nessuna icona che una sbagliata:
// le parole sono poche, intere e riconoscibili. Qui niente React: `icona` è il
// nome dell'icona di lucide-react, la sceglie chi disegna.

export interface CategoriaEvento {
    id: string; label: string; color: string; icona: string;
    parole: RegExp;     // si applica a testo minuscolo, senza accenti né apostrofi
}

// Parole intere: "morto" non deve accendersi in "ammortizzatore", né "casa" in "casalinga".
const parole = (...alternative: string[]) => new RegExp(`\\b(?:${alternative.join('|')})\\b`);

export const CATEGORIE_EVENTO: CategoriaEvento[] = [
    {
        id: 'nascita', label: 'Nascita', color: '#16a34a', icona: 'Baby',
        parole: parole('nasce(?! (?:una?|l) ?(?:relazione|amicizia|amore|storia))', 'nascono', 'nascita', 'nat[oaie]',
            'gravidanza', 'incinta', 'partorisce', 'partorito', 'il parto'),
    },
    {
        id: 'lutto', label: 'Lutto', color: '#475569', icona: 'Flower2',
        parole: parole('lutto', 'muore', 'muoiono', 'morte', 'mort[oaie]', 'mori', 'decesso', 'decede', 'decedut[oaie]',
            'funerale', 'aborto', '(?<!(?:tentato|tenta il|tentativo di) )suicidio', 'scomparsa di', 'viene a mancare',
            'vedov[oa]', '(?:perde|perdono|perdita) (?:il |la |del |della |un |una )?(?:figli[oa]|padre|madre|mamma|papa|marito|moglie|fratello|sorella|nonn[oa]|bambin[oa])'),
    },
    {
        id: 'unione', label: 'Unione', color: '#ec4899', icona: 'Heart',
        parole: parole('matrimonio', 'nozze', 'si sposa(?:no)?', 'sposa', 'sposano', 'sposat[oaie]', 'fidanzament[oi]',
            'si fidanza(?:no)?', 'fidanzat[oaie]', 'convivenza', 'convive', 'convivono', '(?:va|vanno) a convivere'),
    },
    {
        id: 'separazione', label: 'Separazione', color: '#dc2626', icona: 'HeartCrack',
        parole: parole('separazione', 'si separa(?:no)?', 'separat[oaie]', 'divorzi[oa]?', 'divorziano', 'divorziat[oaie]',
            'si lascia(?:no)?', 'si sono lasciat[ie]', '(?:fine|fallimento) (?:del |della )(?:matrimonio|relazione|fidanzamento|convivenza|storia)'),
    },
    {
        id: 'casa', label: 'Casa', color: '#d97706', icona: 'Home',
        parole: parole('trasloco', 'trasloca(?:no)?', 'traslocat[oaie]', 'casa(?! di (?:cura|riposo))',
            'si trasferisc(?:e|ono)', 'trasferimento', '(?:va|vanno) a vivere'),
    },
    {
        id: 'scuola', label: 'Scuola', color: '#2563eb', icona: 'GraduationCap',
        parole: parole('scuola', 'asilo', 'elementari', 'medie', 'superiori', 'liceo', 'universita', 'laurea', 'si laurea',
            'laureat[oaie]', 'diploma', 'si diploma', 'diplomat[oaie]', 'maturita', 'bocciat[oaie]', 'bocciatura'),
    },
    {
        id: 'lavoro', label: 'Lavoro', color: '#0d9488', icona: 'Briefcase',
        parole: parole('lavoro', 'lavora', 'lavorano', 'lavorare', 'assunt[oaie]', 'licenziat[oaie]', 'licenziamento',
            'si licenzia', 'pensione', 'pensionamento', 'disoccupat[oaie]', 'disoccupazione', 'cassa integrazione', 'carriera', 'promozione'),
    },
    {
        id: 'salute', label: 'Salute', color: '#dc2626', icona: 'Stethoscope',
        parole: parole('malattia', 'si ammala', 'ammalat[oaie]', 'ricovero', 'ricoverat[oaie]', 'diagnosi', 'intervento',
            'operazione', 'operat[oaie]', 'tumore', 'cancro', 'infarto', 'ictus', 'arresto cardiaco', 'ospedale',
            'depressione', 'chemioterapia', 'terapia intensiva'),
    },
    {
        id: 'trauma', label: 'Crisi, trauma', color: '#7c3aed', icona: 'Zap',
        parole: parole('incidente', 'violenz[ae]', 'violentat[oaie]', 'abus[oi]', 'abusat[oaie]', 'crisi(?! (?:economica|finanziaria))',
            'trauma', 'aggression[ei]', 'aggredit[oaie]', 'maltrattament[oi]', 'terremoto', 'alluvione',
            '(?:tentato|tenta il|tentativo di) suicidio'),
    },
    {
        id: 'dipendenza', label: 'Dipendenza', color: '#92400e', icona: 'Wine',
        parole: parole('dipendenza', 'tossicodipendenza', 'tossicodipendente', 'alcol', 'alcool', 'alcolismo', 'alcolista',
            'alcolizzat[oaie]', 'droga', 'droghe', 'eroina', 'cocaina', 'ludopatia', 'gioco d azzardo', 'sert'),
    },
    {
        id: 'migrazione', label: 'Migrazione', color: '#0891b2', icona: 'Plane',
        parole: parole('emigra', 'emigrano', 'emigrat[oaie]', 'emigrazione', 'immigra', 'immigrat[oaie]', 'immigrazione',
            'migrazione', 'espatrio', 'all estero'),
    },
    {
        id: 'terapia', label: 'Terapia', color: '#8b5cf6', icona: 'MessageCircle',
        parole: parole('psicolog[oa]', 'psicoterapia', 'psicoterapeuta', 'psicoanalisi', 'psichiatra', 'psichiatria',
            'terapia(?! intensiva)', 'terapeuta', 'consultorio', 'comunita'),
    },
    {
        id: 'legale', label: 'Legale', color: '#64748b', icona: 'Scale',
        parole: parole('tribunale', 'affido', 'affidamento', 'affidat[oaie]', 'arresto(?! cardiaco)', 'arrestat[oaie]',
            'carcere', 'prigione', 'denuncia', 'denunciat[oaie]', 'processo', 'sentenza', 'avvocato'),
    },
    {
        id: 'denaro', label: 'Denaro', color: '#ca8a04', icona: 'Coins',
        parole: parole('eredita', 'debit[oi]', 'fallimento', 'bancarotta', 'soldi', 'mutuo',
            '(?:crisi|problemi|difficolta) (?:economic|finanziari)(?:a|he|i)', 'vincita'),
    },
    {
        id: 'traguardo', label: 'Traguardo', color: '#eab308', icona: 'Star',
        parole: parole('traguardo', 'premio', 'vince', 'patente'),
    },
    {
        id: 'relazione', label: 'Relazione', color: '#2563eb', icona: 'Users',
        parole: parole('conosce', 'conoscono', 'incontra', 'incontrano', 'litiga', 'litigano', 'litigio', 'amicizia',
            'amic[oa]', 'relazione', 'conflitto', 'riconciliazione'),
    },
];

// Quando più categorie corrispondono vince la prima di questo elenco: la
// perdita e la rottura pesano più dell'evento che nominano ("fine del
// matrimonio", "muore il figlio appena nato").
const PRIORITA = [
    'lutto', 'separazione', 'dipendenza', 'trauma', 'nascita', 'unione', 'legale', 'salute',
    'terapia', 'migrazione', 'scuola', 'lavoro', 'denaro', 'casa', 'relazione', 'traguardo',
];

export const categoriaDaTesto = (text: string): string | undefined => {
    const t = (text || '')
        .replace(/@\[[^\]\n]*\]\([^)\n]*\)|(?<![\p{L}\p{N}_])@[\p{L}\p{M}\p{N}_'’-]+/gu, ' ')     // i nomi non contano
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/['’]/g, ' ')
        .replace(/\s+/g, ' ');
    return PRIORITA.find((id) => CATEGORIE_EVENTO.find((c) => c.id === id)!.parole.test(t));
};

export const PALETTE_EVENTI: string[] = [
    '#dc2626', '#d97706', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#ec4899', '#475569',
];
