// --- CICLO DI VITA: i campi di un evento ---
// Data, testo (con il popup della "@") e scelta di icona e colore. Sono gli
// stessi per l'evento nuovo e per la modifica in riga: chi scrive deve trovare
// gli stessi tasti nei due posti.

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import {
    Baby, Briefcase, Coins, Flower2, GraduationCap, Heart, HeartCrack, Home, MessageCircle,
    Plane, Scale, Star, Stethoscope, UserPlus, Users, Wine, Zap, Ban, Circle,
} from 'lucide-react';
import type { GenNode } from '../types';
import { CATEGORIE_EVENTO, PALETTE_EVENTI } from '../config/lifeEvents';
import { leggiDataVita } from '../utils/lifeDates';
import { cercaPersone, etichettePersone, menzioneAttiva } from '../utils/menzioni';
import { aspettoEvento, etaAllEvento } from '../utils/lifeCycles';
import { tinta } from '../utils/tema';
import { PersonSymbol } from './canvas';

const ICONE: Record<string, typeof Star> = {
    Baby, Briefcase, Coins, Flower2, GraduationCap, Heart, HeartCrack, Home, MessageCircle,
    Plane, Scale, Star, Stethoscope, Users, Wine, Zap,
};

export interface Bozza { date: string; text: string; icon?: string; color?: string }
export const BOZZA_VUOTA: Bozza = { date: '', text: '' };

/** Sui temi scuri i colori pieni si leggono male: si schiariscono (PsyDiary ha già i suoi). */
export const coloreEvento = (hex: string, darkMode: boolean) =>
    tinta(hex, darkMode ? `color-mix(in srgb, ${hex} 60%, white)` : hex);

export const Marcatore = ({ evento, darkMode }: { evento: Pick<Bozza, 'text' | 'icon' | 'color'>, darkMode: boolean }) => {
    const { categoria, color } = aspettoEvento(evento);
    const c = coloreEvento(color, darkMode);
    const Icona = categoria && ICONE[categoria.icona];
    return (
        <span aria-hidden="true" className="lc-marcatore" style={{ borderColor: c, color: c, background: `color-mix(in srgb, ${c} 14%, var(--theme-bg-panel))` }}>
            {Icona ? <Icona size={15} strokeWidth={2.25} /> : <span className="block w-2 h-2 rounded-full" style={{ background: c }} />}
        </span>
    );
};

// --- SCELTA DI ICONA E COLORE ---
export const BottoneAspetto = ({ evento, darkMode, allinea, etichetta, onScegli }: {
    evento: Pick<Bozza, 'text' | 'icon' | 'color'>, darkMode: boolean, allinea: 'sinistra' | 'destra', etichetta: string,
    onScegli: (patch: Pick<Bozza, 'icon' | 'color'>) => void,
}) => {
    const [aperto, setAperto] = useState(false);
    const radice = useRef<HTMLDivElement>(null);
    const bottone = useRef<HTMLButtonElement>(null);
    const griglia = useRef<HTMLDivElement>(null);
    const { categoria } = aspettoEvento(evento);

    useEffect(() => {
        if (!aperto) return;
        griglia.current?.scrollIntoView({ block: 'nearest' });
        (griglia.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
            || griglia.current?.querySelector('button'))?.focus({ preventScroll: true });
        const fuori = (e: PointerEvent) => { if (!radice.current?.contains(e.target as Node)) setAperto(false); };
        document.addEventListener('pointerdown', fuori, true);
        return () => document.removeEventListener('pointerdown', fuori, true);
    }, [aperto]);

    const scegli = (patch: Pick<Bozza, 'icon' | 'color'>) => {
        setAperto(false);
        bottone.current?.focus();
        onScegli(patch);   // dopo: chi chiama può portare il fuoco altrove (il testo)
    };
    const tasti = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setAperto(false); bottone.current?.focus(); return; }
        const passo = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 } as Record<string, number>)[e.key];
        if (!passo) return;
        e.preventDefault();
        const tutti = Array.from(griglia.current?.querySelectorAll('button') || []);
        const i = tutti.indexOf(document.activeElement as HTMLButtonElement);
        tutti[Math.max(0, Math.min(tutti.length - 1, i + passo))]?.focus();
    };

    return (
        <div ref={radice} className="relative shrink-0" onBlur={e => { if (e.relatedTarget && !radice.current?.contains(e.relatedTarget as Node)) setAperto(false); }}>
            <button ref={bottone} type="button" className="lc-tondo" aria-haspopup="dialog" aria-expanded={aperto}
                aria-label={`${etichetta}: ${categoria?.label || 'nessuna icona'}`} title={`${categoria?.label || 'Nessuna icona'} · cambia icona e colore`}
                onClick={() => setAperto(v => !v)}>
                <Marcatore evento={evento} darkMode={darkMode} />
            </button>
            {aperto && (
                <div ref={griglia} role="dialog" aria-label="Icona e colore dell'evento" onKeyDown={tasti}
                    className={`lc-popover absolute top-full mt-1 z-30 w-72 p-2 ${allinea === 'destra' ? 'right-0' : 'left-0'}`}>
                    <div className="grid grid-cols-4 gap-1">
                        {CATEGORIE_EVENTO.map(cat => {
                            const Icona = ICONE[cat.icona] || Circle;
                            return (
                                <button key={cat.id} type="button" aria-pressed={categoria?.id === cat.id}
                                    className="lc-voce flex flex-col items-center gap-0.5 rounded-lg py-1.5 min-h-[3rem]"
                                    onClick={() => scegli({ icon: cat.id, color: undefined })}>
                                    <Icona size={18} style={{ color: coloreEvento(cat.color, darkMode) }} />
                                    <span className="text-[10px] leading-tight">{cat.label}</span>
                                </button>
                            );
                        })}
                    </div>
                    <div className="lc-colori mt-2 pt-2 border-t theme-border">
                        {PALETTE_EVENTI.map((hex, i) => (
                            <button key={hex} type="button" aria-label={`Colore ${i + 1}`} aria-pressed={evento.color === hex}
                                className="lc-voce h-9 rounded flex items-center justify-center"
                                onClick={() => scegli({ icon: evento.icon, color: evento.color === hex ? undefined : hex })}>
                                <span className="block w-5 h-5 rounded-full" style={{ background: coloreEvento(hex, darkMode) }} />
                            </button>
                        ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1 mt-1 text-xs">
                        <button type="button" className="lc-voce rounded-lg h-9" onClick={() => scegli({ icon: undefined, color: undefined })}>Automatica</button>
                        <button type="button" className="lc-voce rounded-lg h-9 flex items-center justify-center gap-1" aria-pressed={evento.icon === ''}
                            onClick={() => scegli({ icon: '', color: undefined })}><Ban size={14} /> Nessuna icona</button>
                    </div>
                </div>
            )}
        </div>
    );
};

// --- TESTO DELL'EVENTO CON LA "@" ---
const norma = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

type Opzione = { tipo: 'persona', nodo: GenNode, etichetta: string } | { tipo: 'nuova', etichetta: string };

/** Che cosa proporre per la "@..." che si sta scrivendo. */
const opzioniPer = (query: string, persone: GenNode[]): Opzione[] => {
    const etichette = etichettePersone(persone);
    const tutte = new Set([...etichette.values()].map(norma));
    const esatta = tutte.has(norma(query));
    const parole = query.trim().split(/\s+/);
    // "@Marco " o "@Marco va…": il nome è finito, si sta scrivendo la frase
    if (esatta && /\s$/.test(query)) return [];
    if (parole.length > 1 && tutte.has(norma(parole[0])) && /^\p{Ll}/u.test(parole[parole.length - 1])) return [];
    const out: Opzione[] = cercaPersone(query, persone).flatMap(p => {
        const nodo = persone.find(n => n.id === p.id);
        return nodo ? [{ tipo: 'persona' as const, nodo, etichetta: etichette.get(p.id)! }] : [];
    });
    // Un nome nuovo di più parole si riconosce dalle maiuscole: "Anna va" è una frase
    const nome = query.trim();
    const eUnNome = /^\p{L}[\p{L}\p{M}\p{N}_'’ -]*$/u.test(nome)
        && (parole.length === 1 || (parole.every(w => /^\p{Lu}/u.test(w)) && !tutte.has(norma(parole[0]))));
    // con due omonimi "aggiungi" riporterebbe alla stessa domanda
    const omonimi = persone.some(n => norma(n.name) === norma(nome));
    if (!esatta && !omonimi && !/\s$/.test(query) && eUnNome) out.push({ tipo: 'nuova', etichetta: nome });
    return out;
};

export interface CampiProps {
    bozza: Bozza;
    onCambia: (patch: Partial<Bozza>) => void;
    onInvia: () => void;
    /** solo per l'evento nuovo: più righe incollate diventano più eventi */
    onIncolla?: (righe: string[]) => void;
    dataRef: RefObject<HTMLInputElement>;
    testoRef: RefObject<HTMLInputElement>;
    persone: GenNode[];
    darkMode: boolean;
    annoNascita?: number;
    avviso?: string;            // es. "due persone con questo nome"
    azioni?: ReactNode;         // pulsanti accanto all'interpretazione della data
}

export const CampiEvento = ({ bozza, onCambia, onInvia, onIncolla, dataRef, testoRef, persone, darkMode, annoNascita, avviso, azioni }: CampiProps) => {
    const id = useId();
    const [cursore, setCursore] = useState(0);
    const [scelta, setScelta] = useState(0);
    const [mosso, setMosso] = useState(false);
    const [chiusa, setChiusa] = useState<number | null>(null);
    const [attivo, setAttivo] = useState(false);
    const nuovoCursore = useRef<number | null>(null);
    const lista = useRef<HTMLUListElement>(null);

    const menzione = attivo ? menzioneAttiva(bozza.text, cursore) : null;
    const opzioni = menzione ? opzioniPer(menzione.query, persone) : [];
    const aperto = !!menzione && opzioni.length > 0 && chiusa !== menzione.inizio;
    const indice = Math.min(scelta, opzioni.length - 1);

    // nuova ricerca, si riparte dalla prima voce
    useEffect(() => { setScelta(0); setMosso(false); }, [menzione?.inizio, menzione?.query]);
    useEffect(() => { if (!bozza.text.includes('@')) setChiusa(null); }, [bozza.text]);
    useEffect(() => { if (aperto) lista.current?.scrollIntoView({ block: 'nearest' }); }, [aperto, opzioni.length]);

    useLayoutEffect(() => {
        if (nuovoCursore.current === null) return;
        testoRef.current?.setSelectionRange(nuovoCursore.current, nuovoCursore.current);
        setCursore(nuovoCursore.current);
        nuovoCursore.current = null;
    });

    const inserisci = (o: Opzione) => {
        if (!menzione) return;
        const tag = `@${o.tipo === 'nuova' ? o.etichetta.replace(/\s+/g, '_') : o.etichetta} `;
        const prima = bozza.text.slice(0, menzione.inizio), dopo = bozza.text.slice(cursore).replace(/^ /, '');
        nuovoCursore.current = prima.length + tag.length;
        onCambia({ text: prima + tag + dopo });
        setChiusa(menzione.inizio);
        testoRef.current?.focus();
    };

    const tastiTesto = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.nativeEvent.isComposing) return;
        if (aperto) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault(); setMosso(true);
                setScelta((indice + (e.key === 'ArrowDown' ? 1 : opzioni.length - 1)) % opzioni.length);
                return;
            }
            if (e.key === 'Escape') { e.preventDefault(); setChiusa(menzione!.inizio); return; }
            // con la sola "@" Invio salva ancora l'evento: nessuno ha chiesto di scegliere
            // E nemmeno quando il nome è già completo (o è nuovo, di una parola): al
            // salvataggio si collega o si crea da sé. Fermarsi qui a confermarlo
            // costringeva a un secondo Invio, e a chi scrive veloce mescolava
            // date ed eventi. Invio completa solo un nome lasciato a metà.
            const scritto = norma(menzione!.query.replace(/_/g, ' '));
            const completo = !mosso && (opzioni.some(o => o.tipo === 'persona' && norma(o.etichetta) === scritto)
                || (opzioni[0].tipo === 'nuova' && !/\s/.test(opzioni[0].etichetta)));
            if (!(e.key === 'Enter' && completo) && (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) && (menzione!.query !== '' || mosso)) {
                e.preventDefault(); inserisci(opzioni[indice]); return;
            }
        }
        if (e.key === 'Enter') { e.preventDefault(); onInvia(); return; }
        if (e.key === 'Backspace' && bozza.text === '') {
            e.preventDefault();
            const d = dataRef.current;
            d?.focus(); d?.setSelectionRange(d.value.length, d.value.length);
        }
    };

    const incolla = (e: React.ClipboardEvent) => {
        if (!onIncolla) return;
        const righe = e.clipboardData.getData('text').split(/\r?\n|\r/).filter(r => r.trim());
        if (righe.length < 2) return;
        e.preventDefault();
        onIncolla(righe);
    };

    const data = bozza.date.trim() ? leggiDataVita(bozza.date, { annoNascita }) : null;
    const eta = data?.ok ? etaAllEvento(data.year, annoNascita) : '';
    const segui = (el: HTMLInputElement) => setCursore(el.selectionStart ?? el.value.length);

    return (
        <div>
            <div className="flex items-start gap-1.5">
                <input ref={dataRef} value={bozza.date} aria-label="Data dell'evento" aria-describedby={`${id}-data`}
                    placeholder="Anno" autoComplete="off" enterKeyHint="next"
                    className="lc-campo w-[6.75rem] sm:w-32 shrink-0 text-right font-bold tabular-nums"
                    onChange={e => onCambia({ date: e.target.value })} onPaste={incolla}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); testoRef.current?.focus(); } }} />
                <div className="relative flex-1 min-w-0">
                    <input ref={testoRef} value={bozza.text} aria-label="Evento" placeholder="Che cosa è successo?"
                        role="combobox" aria-expanded={aperto} aria-controls={`${id}-lista`} aria-autocomplete="list"
                        aria-activedescendant={aperto ? `${id}-op-${indice}` : undefined}
                        autoComplete="off" autoCapitalize="sentences" enterKeyHint="done" className="lc-campo w-full"
                        onChange={e => { onCambia({ text: e.target.value }); segui(e.target); }}
                        onSelect={e => segui(e.currentTarget)} onPaste={incolla} onKeyDown={tastiTesto}
                        onFocus={e => { setAttivo(true); setChiusa(null); segui(e.currentTarget); }} onBlur={() => setAttivo(false)} />
                    {aperto && (
                        <ul ref={lista} id={`${id}-lista`} role="listbox" aria-label="Persone"
                            className="lc-popover absolute left-0 right-0 top-full mt-1 z-30 p-1">
                            {opzioni.map((o, i) => (
                                <li key={o.tipo === 'nuova' ? 'nuova' : o.nodo.id} id={`${id}-op-${i}`} role="option" aria-selected={i === indice}
                                    className="lc-voce flex items-center gap-2 px-2 min-h-[2.5rem] rounded-lg cursor-pointer text-sm"
                                    onMouseDown={e => e.preventDefault()} onClick={() => inserisci(o)}>
                                    {o.tipo === 'nuova' ? (
                                        <><UserPlus size={18} className="shrink-0 mx-1" /><span className="truncate">Aggiungi «<b>{o.etichetta}</b>» al genogramma</span></>
                                    ) : (
                                        <><svg width={28} height={28} viewBox="-2 -2 44 44" className="shrink-0" aria-hidden="true"><PersonSymbol node={o.nodo} darkMode={darkMode} /></svg>
                                            <span className="truncate font-semibold">{o.etichetta}</span></>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                <BottoneAspetto evento={bozza} darkMode={darkMode} allinea="destra" etichetta="Icona dell'evento"
                    onScegli={p => { onCambia(p); testoRef.current?.focus(); }} />
            </div>
            <div className="flex items-center justify-between gap-2 mt-1 min-h-[1.25rem]">
                <p id={`${id}-data`} className="text-xs lc-tenue pl-1">
                    {data && (data.ok
                        ? <><span aria-hidden="true">→ </span><b className="tabular-nums">{data.label}</b>{eta && ` · ${eta}`}</>
                        : <span className="lc-attenzione">Data non riconosciuta: la salvo com'è scritta</span>)}
                </p>
                {azioni}
            </div>
            {avviso && <p role="alert" className="text-xs lc-attenzione pl-1 mt-0.5">{avviso}</p>}
        </div>
    );
};
