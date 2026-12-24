// --- CICLO DI VITA: pannello agganciato a destra ---
// Si compila DURANTE il colloquio, mentre si ascolta: conta prima di tutto che
// si possa scrivere senza guardare i comandi (data, Invio, fatto, Invio) e che
// niente di scritto vada perso. Non è una modale: il genogramma resta usabile.

import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { CornerDownLeft, ListOrdered, Printer, Search, Trash2, X } from 'lucide-react';
import type { GenNode, LifeCycle, LifeEvent, NodeGroup } from '../types';
import type { AppTheme } from '../config/themes';
import { CATEGORIE_EVENTO } from '../config/lifeEvents';
import { leggiDataVita, ordinaEventi, separaDataETesto } from '../utils/lifeDates';
import { daTestoAToken, daTokenATesto, idMenzionati, risolviNuove, spezzaMenzioni } from '../utils/menzioni';
import {
    annoNascitaDi, aspettoEvento, chiaveSoggetto, conEventi, etaAllEvento, senzaEvento, soggettoDi,
    titoloCiclo, titoloPredefinito, trovaCiclo,
} from '../utils/lifeCycles';
import type { SoggettoCiclo } from '../utils/lifeCycles';
import { generateId } from '../utils/genogram';
import { BOZZA_VUOTA, BottoneAspetto, CampiEvento, Marcatore } from './lifeCycleCampi';
import type { Bozza } from './lifeCycleCampi';

interface Props {
    cycles: LifeCycle[];
    onChange: Dispatch<SetStateAction<LifeCycle[]>>;
    /** null = non si è ancora scelto di chi */
    soggetto: SoggettoCiclo | null;
    onSoggetto: (s: SoggettoCiclo) => void;
    onClose: () => void;
    nodes: GenNode[];
    groups: NodeGroup[];
    theme: AppTheme;
    onSelectPerson: (id: string) => void;
    /** crea le persone citate che ancora non ci sono, tutte in un solo passo */
    onCreatePeople: (names: string[]) => string[];
    onPrint: (cycle: LifeCycle) => void;
}

const DURATA_ANNULLA = 7000;

const STILE = `
.lc { --lc-tenue: color-mix(in srgb, var(--theme-text) 72%, var(--theme-bg-panel)); --lc-linea: color-mix(in srgb, var(--theme-text) 16%, var(--theme-bg-panel)); touch-action: auto; }
.lc * { touch-action: manipulation; }
.lc-tenue { color: var(--lc-tenue); }
.lc input[type=checkbox] { accent-color: var(--theme-accent); }
/* scurito verso il testo: l'arancio del tema chiaro da solo si legge a fatica */
.lc-attenzione { color: color-mix(in srgb, var(--geno-arancio, #b45309) 55%, var(--theme-text)); font-weight: 600; }
.lc-scuro .lc-attenzione { color: var(--geno-arancio, #fbbf24); }
.lc-campo { font-size: 16px; line-height: 1.4; height: 2.75rem; padding: 0 0.7rem; border-radius: 0.6rem; border: 1px solid var(--lc-linea);
  background: var(--theme-bg-main); color: var(--theme-text); }
.lc-campo::placeholder { color: color-mix(in srgb, var(--theme-text) 55%, var(--theme-bg-main)); font-weight: 400; }
.lc-campo:focus { outline: 2px solid var(--theme-accent); outline-offset: -1px; }
.lc-tondo { width: 2.75rem; height: 2.75rem; display: flex; align-items: center; justify-content: center; border-radius: 999px; }
.lc-tondo:hover, .lc-icona:hover { background: color-mix(in srgb, var(--theme-text) 9%, transparent); }
.lc-icona { width: 2.25rem; height: 2.25rem; display: inline-flex; align-items: center; justify-content: center; border-radius: 0.5rem; flex: none; }
.lc-icona:disabled { opacity: 0.35; }
.lc-marcatore { width: 1.9rem; height: 1.9rem; display: flex; align-items: center; justify-content: center; border-radius: 999px; border: 1.5px solid; }
.lc-popover { background: var(--theme-bg-panel); color: var(--theme-text); border: 1px solid var(--lc-linea); border-radius: 0.75rem; box-shadow: 0 12px 32px rgba(0,0,0,0.28); }
.lc-voce:hover, .lc-voce[aria-selected="true"], .lc-voce[aria-pressed="true"] { background: color-mix(in srgb, var(--theme-accent) 16%, transparent); }
.lc-riga { display: grid; grid-template-columns: 6rem 2.75rem minmax(0, 1fr) 2.25rem; column-gap: 0.35rem; position: relative; border-radius: 0.6rem; }
.lc-binario { position: relative; }
.lc-riga > .lc-binario::before, .lc-decennio > .lc-binario::before { content: ''; position: absolute; top: 0; bottom: 0; left: 50%; width: 1px; background: var(--lc-linea); }
.lc-binario > * { position: relative; }
.lc-modificabile { cursor: text; }
.lc-modificabile:hover { background: color-mix(in srgb, var(--theme-text) 5%, transparent); }
.lc-data { font-size: 0.9rem; font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; line-height: 1.35; overflow-wrap: anywhere; border-radius: 0.35rem; display: flex; flex-direction: column; align-items: flex-end; }
.lc-elimina { opacity: 0; }
.lc-riga:hover .lc-elimina, .lc-riga:focus-within .lc-elimina { opacity: 1; }
.lc-persona { display: inline-block; padding: 0 0.45rem; border-radius: 999px; font-weight: 650; line-height: 1.6;
  background: color-mix(in srgb, var(--theme-accent) 13%, transparent); border: 1px solid color-mix(in srgb, var(--theme-accent) 40%, transparent); }
button.lc-persona:hover { background: color-mix(in srgb, var(--theme-accent) 26%, transparent); }
.lc-assente { border-style: dashed; font-weight: 500; }
.lc-filtro { min-height: 1.6rem; padding: 0 0.5rem; border-radius: 999px; border: 1px solid var(--lc-linea); font-size: 0.7rem; white-space: nowrap; flex: none; }
.lc-filtri { display: flex; flex-wrap: wrap; gap: 0.3rem; min-width: 0; max-width: 100%; }
.lc-citati { min-height: 1.75rem; }
.lc-filtro[aria-pressed="true"] { background: var(--theme-text); color: var(--theme-bg-panel); border-color: var(--theme-text); }
.lc-solo-tocco { display: none; }
.lc-colori { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); }
@media (pointer: coarse) {
  .lc-elimina { opacity: 1; }
  .lc-solo-tocco { display: inline-flex; }
  .lc-colori { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .lc-filtri { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
  .lc-citati { min-height: 2.25rem; }
  /* index.css porta a 44px ogni pulsante di un <aside>: nel testo e nella griglia
     sformerebbe il pannello, qui bastano 36px */
  .lc button.lc-filtro, .lc button.lc-persona, .lc button.lc-data, .lc .lc-popover button { min-width: 2.25rem; min-height: 2.25rem; }
  .lc button.lc-persona { padding: 0 0.6rem; }
  .lc button.lc-data { justify-content: flex-start; }
}
.lc-lampo { animation: lc-lampo 1.6s ease-out; }
@keyframes lc-lampo { 0%, 35% { background: color-mix(in srgb, var(--theme-accent) 24%, transparent); } 100% { background: transparent; } }
@media (prefers-reduced-motion: reduce) { .lc-lampo { animation: none; background: color-mix(in srgb, var(--theme-accent) 14%, transparent); } }
`;

const menoMovimento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const LifeCyclePanel = (props: Props) => {
    const { theme, soggetto, onClose } = props;
    const radice = useRef<HTMLElement>(null);
    const c = theme.colors;
    return (
        // Le scorciatoie globali (M, F, N, Canc…) non devono arrivare al canvas mentre
        // il fuoco è qui: su un pulsante del pannello creerebbero o cancellerebbero persone.
        <aside ref={radice} tabIndex={-1} aria-label="Ciclo di vita"
            className={`lc ${theme.type === 'dark' ? 'lc-scuro' : ''} fixed inset-0 z-[65] sm:absolute sm:left-auto sm:z-[55] sm:w-[min(640px,100%)] flex flex-col sm:border-l shadow-2xl print:hidden outline-none`}
            style={{ backgroundColor: c.bgPanel, borderColor: c.border, color: c.text }}
            onKeyDown={e => {
                e.stopPropagation();
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') e.preventDefault();   // il salvataggio è già automatico
                if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose(); }
            }}>
            <style>{STILE}</style>
            {soggetto ? <Contenuto key={chiaveSoggetto(soggetto)} {...props} soggetto={soggetto} /> : <Scelta {...props} />}
        </aside>
    );
};

const Intestazione = ({ children, onClose }: { children: ReactNode, onClose: () => void }) => (
    <div className="flex items-center gap-1 px-3 pt-2">
        <ListOrdered size={20} className="shrink-0" style={{ color: 'var(--theme-accent)' }} aria-hidden="true" />
        {children}
        <button type="button" className="lc-icona" onClick={onClose} aria-label="Chiudi ciclo di vita" title="Chiudi (Esc)"><X size={20} /></button>
    </div>
);

const conteggio = (n: number) => n === 1 ? '1 evento' : `${n} eventi`;

// --- DI CHI? (dalla barra strumenti senza nulla di selezionato) ---
const Scelta = ({ cycles, nodes, groups, onSoggetto, onClose }: Props) => {
    const [cerca, setCerca] = useState('');
    const lista = useRef<HTMLDivElement>(null);
    const campo = useRef<HTMLInputElement>(null);
    useEffect(() => { campo.current?.focus(); }, []);
    const q = cerca.trim().toLowerCase();
    const voci = (titolo: string, elementi: { chiave: string, nome: string, nota?: string, s: SoggettoCiclo }[]) => {
        const trovati = elementi.filter(e => e.nome.toLowerCase().includes(q));
        return trovati.length > 0 && (
            <div role="group" aria-label={titolo} className="mb-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wide lc-tenue px-2 mb-1">{titolo}</h3>
                {trovati.map(e => (
                    <button key={e.chiave} type="button" data-scelta className="lc-voce w-full flex items-center justify-between gap-2 text-left px-2 min-h-[2.5rem] rounded-lg"
                        onClick={() => onSoggetto(e.s)}>
                        <span className="truncate text-sm font-semibold">{e.nome}</span>
                        {e.nota && <span className="text-xs lc-tenue shrink-0">{e.nota}</span>}
                    </button>
                ))}
            </div>
        );
    };
    const tasti = (e: React.KeyboardEvent) => {
        const bottoni = Array.from(lista.current?.querySelectorAll<HTMLButtonElement>('button[data-scelta]') || []);
        if (e.key === 'Enter' && e.target === campo.current) { e.preventDefault(); bottoni[0]?.click(); return; }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const i = bottoni.indexOf(document.activeElement as HTMLButtonElement);
        const prossimo = e.key === 'ArrowDown' ? bottoni[Math.min(i + 1, bottoni.length - 1)] : bottoni[i - 1] || campo.current;
        prossimo?.focus();
    };
    return (
        <div className="flex flex-col min-h-0 flex-1" onKeyDown={tasti}>
            <Intestazione onClose={onClose}><h2 className="flex-1 font-bold text-lg px-1">Ciclo di vita di chi?</h2></Intestazione>
            <div className="p-3 relative">
                <Search size={16} className="absolute left-6 top-1/2 -translate-y-1/2 lc-tenue" aria-hidden="true" />
                <input ref={campo} value={cerca} onChange={e => setCerca(e.target.value)} className="lc-campo w-full" style={{ paddingLeft: '2.4rem' }}
                    placeholder="Cerca una persona o un gruppo" aria-label="Cerca una persona o un gruppo" autoComplete="off" />
            </div>
            <div ref={lista} className="flex-1 overflow-y-auto custom-scrollbar px-3 pb-3">
                {voci('Cicli di vita già iniziati', cycles.map(k => ({ chiave: k.id, nome: titoloCiclo(k, nodes, groups), nota: conteggio(k.events.length), s: soggettoDi(k) })))}
                {voci('Gruppi', groups.filter(g => !trovaCiclo(cycles, { memberIds: g.memberIds, groupId: g.id })).map(g => ({ chiave: g.id, nome: titoloPredefinito({ memberIds: g.memberIds, groupId: g.id }, nodes, groups), s: { memberIds: g.memberIds, groupId: g.id } })))}
                {voci('Persone', [...nodes].sort((a, b) => a.name.localeCompare(b.name, 'it')).map(n => ({ chiave: n.id, nome: n.name || 'Senza nome', s: { memberIds: [n.id] } })))}
                {nodes.length === 0 && <p className="text-sm lc-tenue px-2">Aggiungi prima una persona al genogramma.</p>}
            </div>
        </div>
    );
};

// --- UN CICLO DI VITA ---
type Voce = { date: string, ev: LifeEvent, tipo: 'mio' | 'eliminato' | 'citato', ciclo?: LifeCycle };
type Eliminato = { ev: LifeEvent, cicloId: string, posizione: number };
type Esito = { eventi: LifeEvent[] } | { ambigue: string[] };

const Contenuto = (props: Props & { soggetto: SoggettoCiclo }) => {
    const { cycles, onChange, soggetto, onSoggetto, onClose, nodes, groups, theme, onSelectPerson, onCreatePeople, onPrint } = props;
    const darkMode = theme.type === 'dark';
    const ciclo = trovaCiclo(cycles, soggetto);
    const annoNascita = annoNascitaDi(soggetto, nodes);
    const predefinito = titoloPredefinito(soggetto, nodes, groups);

    const [bozzaTitolo, setBozzaTitolo] = useState<string | null>(null);
    const titoloRef = useRef<string | null>(null);        // serve anche mentre il pannello si chiude
    titoloRef.current = bozzaTitolo;
    const [inModifica, setInModifica] = useState<string | null>(null);
    const [eliminati, setEliminati] = useState<Eliminato[]>([]);
    const [filtro, setFiltro] = useState<string | null>(null);
    const [conCitati, setConCitati] = useState(true);
    const [lampo, setLampo] = useState<string | null>(null);
    const [annuncio, setAnnuncio] = useState('');
    const lista = useRef<HTMLDivElement>(null);
    const composer = useRef<ComposerHandle>(null);
    const timer = useRef<ReturnType<typeof setTimeout>[]>([]);
    useEffect(() => () => timer.current.forEach(clearTimeout), []);

    useEffect(() => {
        if (!lampo) return;
        lista.current?.querySelector(`[data-evento="${lampo}"]`)?.scrollIntoView({ block: 'nearest', behavior: menoMovimento() ? 'auto' : 'smooth' });
        const t = setTimeout(() => setLampo(null), 1600);
        return () => clearTimeout(t);
    }, [lampo]);

    // Trasforma ciò che è scritto in eventi: collega le "@", crea chi manca
    // (una volta sola per tutte le righe) e normalizza la data.
    const prepara = (bozze: Bozza[], rigido: boolean): Esito => {
        const letti = bozze.map(b => ({ b, r: daTestoAToken(b.text.trim(), nodes) }));
        // con due omonimi si chiede, invece di indovinare
        const ambigue = letti.flatMap(x => x.r.ambigue);
        if (rigido && ambigue.length) return { ambigue };
        const nomi = new Map<string, string>();
        letti.forEach(x => x.r.nuove.forEach(n => { if (!nomi.has(n.toLowerCase())) nomi.set(n.toLowerCase(), n); }));
        const creati = nomi.size ? onCreatePeople([...nomi.values()]) : [];
        const idPer = new Map([...nomi.keys()].map((k, i) => [k, creati[i]]));
        return {
            eventi: letti.map(({ b, r }) => ({
                id: generateId(),
                date: b.date.trim() ? leggiDataVita(b.date, { annoNascita }).label : '',
                text: risolviNuove(r.text, new Map(r.nuove.map(n => [n, idPer.get(n.toLowerCase())!]))),
                ...(b.icon !== undefined ? { icon: b.icon } : {}),
                ...(b.color ? { color: b.color } : {}),
            })),
        };
    };

    const aggiungi = (eventi: LifeEvent[]) => {
        const nuovo = { id: generateId(), titolo: titoloRef.current?.trim() === predefinito ? undefined : titoloRef.current ?? undefined };
        onChange(prev => conEventi(prev, soggetto, eventi, nuovo));
        setFiltro(null);
        setLampo(eventi[eventi.length - 1].id);
        setAnnuncio(eventi.length > 1 ? `${eventi.length} eventi importati` : `Aggiunto: ${eventi[0].date || 'senza data'}`);
        return conEventi(cycles, soggetto, eventi, nuovo);
    };

    const cambiaTitolo = (v: string) => {
        setBozzaTitolo(v);
        if (ciclo) onChange(prev => prev.map(k => k.id === ciclo.id ? { ...k, title: v.trim() && v.trim() !== predefinito ? v : undefined } : k));
    };

    const stampa = () => {
        const aggiornati = composer.current?.salvaBozza() ?? cycles;
        const k = trovaCiclo(aggiornati, soggetto);
        if (k) onPrint(k);
    };

    // --- eliminazione con ripensamento, invece di una conferma che ferma il colloquio ---
    const elimina = (ev: LifeEvent) => {
        if (!ciclo) return;
        const voce = { ev, cicloId: ciclo.id, posizione: ciclo.events.findIndex(x => x.id === ev.id) };
        onChange(prev => senzaEvento(prev, ciclo.id, ev.id));
        setEliminati(prev => [...prev, voce]);
        setAnnuncio('Evento eliminato');
        timer.current.push(setTimeout(() => {
            if (lista.current?.querySelector(`[data-evento="${ev.id}"]`)?.contains(document.activeElement)) composer.current?.focus();
            setEliminati(prev => prev.filter(x => x !== voce));
        }, DURATA_ANNULLA));
    };
    const ripristina = (v: Eliminato) => {
        onChange(prev => conEventi(prev, soggetto, [v.ev], { id: v.cicloId, titolo: ciclo?.title }, v.posizione));
        setEliminati(prev => prev.filter(x => x !== v));
        setLampo(v.ev.id);
        setAnnuncio('Evento ripristinato');
        requestAnimationFrame(() => lista.current?.querySelector<HTMLButtonElement>(`[data-evento="${v.ev.id}"] button.lc-data`)?.focus());
    };

    const tornaAllaRiga = (id: string) => requestAnimationFrame(() => lista.current?.querySelector<HTMLButtonElement>(`[data-evento="${id}"] button.lc-data`)?.focus());

    // --- cosa c'è nell'elenco ---
    const persona = !soggetto.groupId && soggetto.memberIds.length === 1 ? soggetto.memberIds[0] : null;
    const citati: Voce[] = persona
        ? cycles.filter(k => k !== ciclo).flatMap(k => k.events.filter(e => idMenzionati(e.text).includes(persona)).map(e => ({ date: e.date, ev: e, tipo: 'citato' as const, ciclo: k })))
        : [];
    const miei: Voce[] = (ciclo?.events || []).map(e => ({ date: e.date, ev: e, tipo: 'mio' }));
    [...eliminati].sort((a, b) => a.posizione - b.posizione).forEach(v => miei.splice(v.posizione, 0, { date: v.ev.date, ev: v.ev, tipo: 'eliminato' }));
    const tutte = [...miei, ...(conCitati ? citati : [])];
    const categorie = CATEGORIE_EVENTO.filter(cat => tutte.some(v => aspettoEvento(v.ev).categoria?.id === cat.id));
    const filtroAttivo = categorie.length > 1 && categorie.some(cat => cat.id === filtro) ? filtro : null;
    const visibili = ordinaEventi(tutte.filter(v => !filtroAttivo || v.ev.id === inModifica || aspettoEvento(v.ev).categoria?.id === filtroAttivo));

    const testo = (t: string) => spezzaMenzioni(t, nodes).map((p, i) => p.tipo === 'testo'
        ? <span key={i}>{p.testo}</span>
        : p.presente
            ? <button key={i} type="button" className="lc-persona" title="Mostra nel genogramma" onClick={e => { e.stopPropagation(); onSelectPerson(p.id); }}>{p.nome}</button>
            : <span key={i} className="lc-persona lc-assente" title="Non più nel genogramma">{p.nome}</span>);

    let decennioPrima: number | null | undefined;
    const righe = visibili.flatMap(v => {
        const d = leggiDataVita(v.date);
        const decennio = d.year === undefined ? null : Math.floor(d.year / 10) * 10;
        const separatore = decennio !== decennioPrima && (decennio === null || decennioPrima !== undefined);
        decennioPrima = decennio;
        const out: ReactNode[] = [];
        if (separatore) out.push(
            <li key={`sep-${decennio}`} className="lc-riga lc-decennio items-center" aria-label={decennio === null ? 'Senza data' : `Anni dal ${decennio}`}>
                <span className="text-[11px] font-bold uppercase tracking-wider text-right lc-tenue py-1.5">{decennio === null ? 'Senza data' : decennio}</span>
                <span className="lc-binario self-stretch" />
                <span className="col-span-2 h-px" style={{ background: 'var(--lc-linea)' }} />
            </li>);
        const eta = etaAllEvento(d.year, annoNascita);
        const etichetta = `${v.date || 'senza data'}, ${daTokenATesto(v.ev.text, nodes)}`;

        if (v.tipo === 'eliminato') {
            const voce = eliminati.find(x => x.ev.id === v.ev.id)!;
            out.push(
                <li key={v.ev.id} data-evento={v.ev.id} className="lc-riga items-center">
                    <span className="lc-data lc-tenue">{v.date}</span>
                    <span className="lc-binario self-stretch" />
                    <span className="col-span-2 flex items-center gap-2 text-sm lc-tenue py-1">
                        Eliminato ·
                        <button type="button" autoFocus className="font-bold underline h-9 px-2 rounded" style={{ color: 'var(--theme-text)' }} onClick={() => ripristina(voce)}>Annulla</button>
                    </span>
                </li>);
        } else if (v.tipo === 'mio' && v.ev.id === inModifica) {
            out.push(
                <li key={v.ev.id} data-evento={v.ev.id} className="py-2 px-1 rounded-xl my-1" style={{ background: 'color-mix(in srgb, var(--theme-accent) 8%, transparent)' }}>
                    <Modifica evento={v.ev} nodes={nodes} darkMode={darkMode} annoNascita={annoNascita} prepara={prepara}
                        onSalva={(patch, daTastiera) => {
                            const id = v.ev.id;
                            onChange(prev => prev.map(k => ({ ...k, events: k.events.map(e => e.id === id ? { ...e, ...patch } : e) })));
                            if (daTastiera) { setInModifica(null); setLampo(id); setAnnuncio('Evento modificato'); tornaAllaRiga(id); }
                        }}
                        onAnnulla={() => { setInModifica(null); tornaAllaRiga(v.ev.id); }} />
                </li>);
        } else {
            const citato = v.tipo === 'citato';
            const apri = () => { if (citato) onSoggetto(soggettoDi(v.ciclo!)); else setInModifica(v.ev.id); };
            out.push(
                <li key={v.ev.id} data-evento={v.ev.id}
                    className={`lc-riga items-start py-1 ${citato ? 'cursor-pointer' : 'lc-modificabile'} ${lampo === v.ev.id ? 'lc-lampo' : ''}`}
                    onClick={e => { if (!(e.target as HTMLElement).closest('button, [role="dialog"]') && !window.getSelection()?.toString()) apri(); }}>
                    <span className="flex flex-col items-end pt-1.5 min-w-0">
                        <button type="button" className={`lc-data ${citato || !d.ok ? 'lc-tenue' : ''} ${v.date && !d.ok ? 'italic' : ''}`}
                            aria-label={citato ? `Apri il ciclo di vita in cui è citata: ${etichetta}` : `Modifica: ${etichetta}`} onClick={apri}>
                            <span className="lc-quando">{v.date || '—'}</span>
                            {eta && <span className="text-[11px] font-normal not-italic lc-tenue">{eta}</span>}
                        </button>
                    </span>
                    <span className="lc-binario self-stretch flex justify-center items-start">
                        {citato ? <span className="lc-tondo opacity-60"><Marcatore evento={v.ev} darkMode={darkMode} /></span>
                            : <span className="-mt-1"><BottoneAspetto evento={v.ev} darkMode={darkMode} allinea="sinistra" etichetta="Icona"
                                onScegli={p => onChange(prev => prev.map(k => ({ ...k, events: k.events.map(e => e.id === v.ev.id ? { ...e, icon: p.icon, color: p.color } : e) })))} /></span>}
                    </span>
                    <div className={`text-[15px] leading-relaxed pt-1 break-words ${citato ? 'lc-tenue col-span-2' : ''}`}>
                        {testo(v.ev.text)}
                        {citato && <span className="block text-xs italic">dal ciclo di vita di {titoloCiclo(v.ciclo!, nodes, groups)}</span>}
                    </div>
                    {!citato && <button type="button" className="lc-icona lc-elimina" aria-label={`Elimina: ${etichetta}`} title="Elimina" onClick={() => elimina(v.ev)}><Trash2 size={16} /></button>}
                </li>);
        }
        return out;
    });

    const altri = cycles.filter(k => k !== ciclo);
    const scegliSoggetto = (valore: string) => {
        const [tipo, id] = [valore.slice(0, 1), valore.slice(2)];
        const k = tipo === 'c' ? cycles.find(x => x.id === id) : undefined;
        const g = tipo === 'g' ? groups.find(x => x.id === id) : undefined;
        if (k) onSoggetto(soggettoDi(k));
        else if (g) onSoggetto({ memberIds: g.memberIds, groupId: g.id });
        else if (tipo === 'p') onSoggetto({ memberIds: [id] });
    };
    const valoreScelta = ciclo ? `c:${ciclo.id}` : soggetto.groupId ? `g:${soggetto.groupId}` : persona ? `p:${persona}` : 's:';

    return (
        <div className="flex flex-col min-h-0 flex-1" onKeyDown={e => {
            if (e.key === 'Escape' && !e.defaultPrevented && inModifica) { e.preventDefault(); setInModifica(null); }
        }}>
            <div className="shrink-0 border-b" style={{ borderColor: 'var(--lc-linea)' }}>
                <Intestazione onClose={onClose}>
                    <h2 className="flex-1 min-w-0">
                        <input value={bozzaTitolo ?? ciclo?.title ?? predefinito} aria-label="Titolo del ciclo di vita"
                            className="w-full bg-transparent font-bold text-xl px-1.5 py-1 rounded truncate"
                            onChange={e => cambiaTitolo(e.target.value)}
                            onBlur={() => { if (ciclo || !bozzaTitolo?.trim()) setBozzaTitolo(null); }}
                            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); composer.current?.focus(); } }} />
                    </h2>
                    <button type="button" className="lc-icona" onClick={stampa} disabled={!ciclo?.events.length} aria-label="Stampa questo ciclo di vita" title="Stampa"><Printer size={18} /></button>
                </Intestazione>
                <div className="flex items-center gap-2 px-3 pb-1">
                    <select value={valoreScelta} onChange={e => scegliSoggetto(e.target.value)} aria-label="Cambia persona o gruppo"
                        className="h-9 min-w-0 max-w-[75%] text-base rounded-lg border px-2" style={{ borderColor: 'var(--lc-linea)', background: 'var(--theme-bg-panel)', color: 'var(--theme-text)' }}>
                        {valoreScelta === 's:' && <option value="s:">{predefinito}</option>}
                        {(ciclo || altri.length > 0) && <optgroup label="Cicli di vita">
                            {cycles.map(k => <option key={k.id} value={`c:${k.id}`}>{titoloCiclo(k, nodes, groups)}</option>)}
                        </optgroup>}
                        <optgroup label="Persone">
                            {nodes.filter(n => !trovaCiclo(cycles, { memberIds: [n.id] })).map(n => <option key={n.id} value={`p:${n.id}`}>{n.name || 'Senza nome'}</option>)}
                        </optgroup>
                        {groups.length > 0 && <optgroup label="Gruppi">
                            {groups.filter(g => !trovaCiclo(cycles, { memberIds: g.memberIds, groupId: g.id })).map(g => <option key={g.id} value={`g:${g.id}`}>{g.label || 'Gruppo senza nome'}</option>)}
                        </optgroup>}
                    </select>
                    <span className="text-xs lc-tenue ml-auto">{conteggio(ciclo?.events.length || 0)}</span>
                </div>
                <div className="px-3 pt-1 pb-1.5">
                    <Composer ref={composer} nodes={nodes} darkMode={darkMode} annoNascita={annoNascita} prepara={prepara} aggiungi={aggiungi} />
                </div>
                {(categorie.length > 1 || citati.length > 0) && (
                    <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2">
                        {categorie.length > 1 && (
                            <div role="group" aria-label="Filtra per categoria" className="lc-filtri">
                                <button type="button" className="lc-filtro" aria-pressed={!filtroAttivo} onClick={() => setFiltro(null)}>Tutti</button>
                                {categorie.map(cat => <button key={cat.id} type="button" className="lc-filtro" aria-pressed={filtroAttivo === cat.id}
                                    onClick={() => setFiltro(filtroAttivo === cat.id ? null : cat.id)}>{cat.label}</button>)}
                            </div>
                        )}
                        {citati.length > 0 && (
                            <label className="lc-citati flex items-center gap-2 text-xs lc-tenue cursor-pointer w-full">
                                <input type="checkbox" className="w-4 h-4" checked={conCitati} onChange={e => setConCitati(e.target.checked)} />
                                Mostra anche gli eventi in cui è citata
                            </label>
                        )}
                    </div>
                )}
            </div>

            <div ref={lista} className="flex-1 overflow-y-auto custom-scrollbar px-2 sm:px-3 py-2">
                {righe.length > 0 ? <ol aria-label="Eventi in ordine cronologico">{righe}</ol> : (
                    <div className="text-sm lc-tenue max-w-md mx-auto mt-6 px-3 space-y-3 leading-relaxed">
                        <p className="font-bold text-base" style={{ color: 'var(--theme-text)' }}>Scrivi la data, premi Invio, scrivi l'evento, premi Invio.</p>
                        <p>La data va bene come viene: <b>1985</b>, <b>85</b>, <b>marzo 85</b>, <b>12/03/1985</b>, <b>estate 1990</b>, <b>anni 80</b>, <b>85-90</b>, <b>5 anni fa</b>{annoNascita ? <>, <b>12 anni</b></> : null}. Si può anche lasciare vuota.</p>
                        <p>Con <b>@</b> citi una persona del genogramma, o ne aggiungi una nuova.</p>
                        <p>Se incolli più righe, ognuna diventa un evento.</p>
                    </div>
                )}
            </div>
            <div aria-live="polite" role="status" className="sr-only">{annuncio}</div>
        </div>
    );
};

// --- IL RIGO PER SCRIVERE ---
interface ComposerHandle { focus: () => void; salvaBozza: () => LifeCycle[] | null }
interface ComposerProps {
    nodes: GenNode[]; darkMode: boolean; annoNascita?: number;
    prepara: (b: Bozza[], rigido: boolean) => Esito;
    aggiungi: (e: LifeEvent[]) => LifeCycle[];
}

/** Porta il cursore sulla "@" ambigua: lì il popup si riapre con le scelte. */
const mostraAmbigua = (input: HTMLInputElement | null, testo: string, nome: string) => {
    const m = new RegExp(`@${nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ _]+')}`, 'i').exec(testo);
    if (!input || !m) return;
    const fine = m.index + m[0].length;
    input.blur(); input.focus(); input.setSelectionRange(fine, fine);
};
const avvisoAmbiguo = (nome: string) => `Ci sono più persone che si chiamano «${nome}»: scegli quale.`;

const Composer = forwardRef<ComposerHandle, ComposerProps>(({ nodes, darkMode, annoNascita, prepara, aggiungi }, ref) => {
    const [bozza, setBozza] = useState<Bozza>(BOZZA_VUOTA);
    const [avviso, setAvviso] = useState('');
    const dataRef = useRef<HTMLInputElement>(null);
    const testoRef = useRef<HTMLInputElement>(null);
    const corrente = useRef(bozza);
    corrente.current = bozza;

    useEffect(() => { dataRef.current?.focus(); }, []);

    const svuota = () => { corrente.current = BOZZA_VUOTA; setBozza(BOZZA_VUOTA); setAvviso(''); };
    const salva = (rigido: boolean): LifeCycle[] | null => {
        const b = corrente.current;
        if (!b.text.trim()) return null;
        const esito = prepara([b], rigido);
        if ('ambigue' in esito) {
            setAvviso(avvisoAmbiguo(esito.ambigue[0]));
            mostraAmbigua(testoRef.current, b.text, esito.ambigue[0]);
            return null;
        }
        const out = aggiungi(esito.eventi);
        svuota();
        return out;
    };

    // Chiudendo il pannello o passando a un'altra persona, ciò che è scritto si salva
    const salvaRef = useRef(salva);
    salvaRef.current = salva;
    useLayoutEffect(() => () => { salvaRef.current(false); }, []);

    useImperativeHandle(ref, () => ({ focus: () => dataRef.current?.focus(), salvaBozza: () => salvaRef.current(false) }), []);

    const importa = (righe: string[]) => {
        const bozze = righe.map(r => separaDataETesto(r, { annoNascita })).filter(x => x.text.trim());
        if (!bozze.length) return;
        const esito = prepara(bozze, false);
        if ('eventi' in esito) aggiungi(esito.eventi);
        dataRef.current?.focus();
    };

    return (
        <CampiEvento bozza={bozza} persone={nodes} darkMode={darkMode} annoNascita={annoNascita} avviso={avviso}
            dataRef={dataRef} testoRef={testoRef} onIncolla={importa}
            onCambia={p => { corrente.current = { ...corrente.current, ...p }; setBozza(corrente.current); if (p.text !== undefined) setAvviso(''); }}
            onInvia={() => { if (salva(true)) dataRef.current?.focus(); }}
            azioni={bozza.text.trim() ? (
                <button type="button" className="lc-solo-tocco items-center gap-1 h-9 px-3 rounded-lg text-sm font-bold shrink-0"
                    style={{ background: 'var(--theme-accent)', color: 'var(--theme-bg-panel)' }}
                    onClick={() => { if (salva(true)) dataRef.current?.focus(); }}><CornerDownLeft size={15} /> Aggiungi</button>
            ) : <span className="text-[11px] lc-tenue shrink-0"><b>@</b> per citare una persona</span>} />
    );
});

// --- MODIFICA IN RIGA ---
const Modifica = ({ evento, nodes, darkMode, annoNascita, prepara, onSalva, onAnnulla }: {
    evento: LifeEvent, nodes: GenNode[], darkMode: boolean, annoNascita?: number,
    prepara: (b: Bozza[], rigido: boolean) => Esito,
    onSalva: (patch: Partial<LifeEvent>, daTastiera: boolean) => void, onAnnulla: () => void,
}) => {
    const [iniziale] = useState(() => daTokenATesto(evento.text, nodes));
    const [bozza, setBozza] = useState<Bozza>({ date: evento.date, text: iniziale, icon: evento.icon, color: evento.color });
    const [avviso, setAvviso] = useState('');
    const dataRef = useRef<HTMLInputElement>(null);
    const testoRef = useRef<HTMLInputElement>(null);
    const finita = useRef(false);

    useEffect(() => {
        const t = testoRef.current;
        t?.focus(); t?.setSelectionRange(t.value.length, t.value.length);
        t?.scrollIntoView({ block: 'nearest' });
    }, []);

    const salva = (daTastiera: boolean) => {
        if (!bozza.text.trim()) { if (daTastiera) setAvviso('Il testo è vuoto: scrivi qualcosa, oppure premi Esc per annullare.'); return; }
        if (!daTastiera && bozza.text === iniziale && bozza.date === evento.date && bozza.icon === evento.icon && bozza.color === evento.color) return;
        // testo non toccato: si tiene l'originale, così non si perdono i legami
        // con persone nel frattempo eliminate
        const intatto = bozza.text === iniziale;
        const esito = prepara([intatto ? { ...bozza, text: evento.text } : bozza], daTastiera);
        if ('ambigue' in esito) {
            setAvviso(avvisoAmbiguo(esito.ambigue[0]));
            mostraAmbigua(testoRef.current, bozza.text, esito.ambigue[0]);
            return;
        }
        const { date, text } = esito.eventi[0];
        finita.current = daTastiera;
        onSalva({ date, text, icon: bozza.icon, color: bozza.color }, daTastiera);
    };

    // chiusa senza Invio né Esc (cambio persona, chiusura del pannello): si salva
    const salvaRef = useRef(salva);
    salvaRef.current = salva;
    const annullata = useRef(false);
    useLayoutEffect(() => () => {
        if (!finita.current && !annullata.current) salvaRef.current(false);
    }, []);

    const annulla = () => { annullata.current = true; onAnnulla(); };

    return (
        // Esc annulla (se il popup o la scelta dell'icona non l'hanno già preso per sé)
        <div onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); annulla(); } }}>
            <CampiEvento bozza={bozza} persone={nodes} darkMode={darkMode} annoNascita={annoNascita} avviso={avviso}
                dataRef={dataRef} testoRef={testoRef}
                onCambia={p => { setBozza(b => ({ ...b, ...p })); setAvviso(''); }}
                onInvia={() => salva(true)}
                azioni={
                    <span className="flex gap-1 shrink-0">
                        <button type="button" className="h-9 px-3 rounded-lg text-sm lc-voce" onClick={annulla}>Annulla</button>
                        <button type="button" className="h-9 px-3 rounded-lg text-sm font-bold" style={{ background: 'var(--theme-accent)', color: 'var(--theme-bg-panel)' }}
                            onClick={() => salva(true)}>Salva</button>
                    </span>
                } />
        </div>
    );
};
