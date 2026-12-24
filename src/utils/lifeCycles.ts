// --- CICLI DI VITA: di chi sono, come si chiamano, come si modificano ---
// Funzioni pure, condivise da pannello, sidebar e report: così "quale record
// appartiene a questa persona" ha una sola risposta in tutta l'app.

import type { GenNode, LifeCycle, LifeEvent, NodeGroup } from '../types';
import { CATEGORIE_EVENTO, categoriaDaTesto } from '../config/lifeEvents';
import { extractYear } from './dates';

/** Di chi è il ciclo aperto: un gruppo (groupId) oppure una o più persone. */
export interface SoggettoCiclo { memberIds: string[]; groupId?: string }

type Persone = Pick<GenNode, 'id' | 'name' | 'birthDate'>[];
type Gruppi = Pick<NodeGroup, 'id' | 'label' | 'memberIds'>[];

const stessiMembri = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));

export const soggettoDi = (c: LifeCycle): SoggettoCiclo => ({ memberIds: c.memberIds, groupId: c.groupId });

export const trovaCiclo = (cicli: LifeCycle[], s: SoggettoCiclo): LifeCycle | undefined =>
    s.groupId
        ? cicli.find(c => c.groupId === s.groupId)
        : cicli.find(c => !c.groupId && stessiMembri(c.memberIds, s.memberIds));

export const chiaveSoggetto = (s: SoggettoCiclo) => s.groupId ? `g:${s.groupId}` : `p:${[...s.memberIds].sort().join(',')}`;

/** Per un gruppo i membri sono quelli di oggi; se il gruppo non c'è più, quelli salvati. */
export const membriDi = (s: SoggettoCiclo, gruppi: Gruppi): string[] =>
    (s.groupId && gruppi.find(g => g.id === s.groupId)?.memberIds) || s.memberIds;

const elenco = (nomi: string[]) => nomi.length < 2 ? nomi.join('') : `${nomi.slice(0, -1).join(', ')} e ${nomi[nomi.length - 1]}`;

/**
 * Titolo da mostrare quando non ne è stato scritto uno. Con `pseudo` (export
 * anonimo) non si usa mai l'etichetta del gruppo, che spesso è un cognome, né
 * il nome di chi non è più nel genogramma.
 */
export const titoloPredefinito = (s: SoggettoCiclo, persone: Persone, gruppi: Gruppi, pseudo?: Map<string, string>): string => {
    const gruppo = s.groupId ? gruppi.find(g => g.id === s.groupId) : undefined;
    if (!pseudo && gruppo?.label.trim()) return gruppo.label.trim();
    const nomi = membriDi(s, gruppi).map(id => {
        const p = persone.find(x => x.id === id);
        if (!p) return 'persona eliminata';
        return (pseudo ? pseudo.get(id) : p.name)?.trim() || 'Senza nome';
    });
    const t = elenco(nomi) || 'Ciclo di vita';
    return t.charAt(0).toUpperCase() + t.slice(1);
};

export const titoloCiclo = (c: LifeCycle, persone: Persone, gruppi: Gruppi, pseudo?: Map<string, string>): string =>
    // un titolo scritto a mano può contenere nomi: nell'export anonimo si ignora
    (!pseudo && c.title?.trim()) || titoloPredefinito(soggettoDi(c), persone, gruppi, pseudo);

/** Anno di nascita, solo per il ciclo di una singola persona (serve a età e "a 12 anni"). */
export const annoNascitaDi = (s: SoggettoCiclo, persone: Persone): number | undefined => {
    if (s.groupId || s.memberIds.length !== 1) return undefined;
    const testo = persone.find(p => p.id === s.memberIds[0])?.birthDate || '';
    // solo un anno scritto: un'età digitata al posto della data cambia col tempo
    return /\d{4}/.test(testo) ? extractYear(testo) : undefined;
};

export const etaAllEvento = (anno: number | undefined, nascita: number | undefined): string => {
    if (anno === undefined || nascita === undefined || anno < nascita) return '';
    const n = anno - nascita;
    return n === 1 ? '1 anno' : `${n} anni`;
};

/** Categoria e colore effettivi: la scelta a mano vince su ciò che si indovina dal testo. */
export const aspettoEvento = (e: Pick<LifeEvent, 'text' | 'icon' | 'color'>) => {
    const id = e.icon === undefined ? categoriaDaTesto(e.text) : e.icon;
    const categoria = CATEGORIE_EVENTO.find(c => c.id === id);
    return { categoria, color: e.color || categoria?.color || '#64748b' };
};

export interface NuovoCiclo { id: string; titolo?: string }

/**
 * Aggiunge (o rimette) eventi nel ciclo del soggetto. Il record nasce solo qui,
 * col primo evento: aprire il pannello non lascia cicli vuoti nel genogramma.
 * Da usare dentro un updater di setState: salvataggi ravvicinati non si perdono.
 */
export const conEventi = (
    cicli: LifeCycle[], s: SoggettoCiclo, eventi: LifeEvent[], nuovo: NuovoCiclo, posizione?: number,
): LifeCycle[] => {
    if (!eventi.length) return cicli;
    const c = trovaCiclo(cicli, s);
    if (!c) {
        const titolo = nuovo.titolo?.trim();
        return [...cicli, { id: nuovo.id, memberIds: [...s.memberIds], ...(s.groupId ? { groupId: s.groupId } : {}), ...(titolo ? { title: titolo } : {}), events: eventi }];
    }
    const events = [...c.events];
    events.splice(posizione ?? events.length, 0, ...eventi);
    // per i gruppi si aggiorna la copia dei membri: serve se il gruppo viene eliminato
    return cicli.map(x => x === c ? { ...c, memberIds: [...s.memberIds], events } : x);
};

export const senzaEvento = (cicli: LifeCycle[], cicloId: string, eventoId: string): LifeCycle[] =>
    cicli.flatMap(c => {
        if (c.id !== cicloId) return [c];
        const events = c.events.filter(e => e.id !== eventoId);
        // un ciclo rimasto senza eventi e senza titolo non ha più nulla da conservare
        return events.length || c.title ? [{ ...c, events }] : [];
    });
