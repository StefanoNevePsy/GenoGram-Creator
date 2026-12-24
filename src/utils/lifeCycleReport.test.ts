import { describe, expect, it } from 'vitest';
import type { LifeCycle } from '../types';
import { cicloInHtml, documentoCicloHtml, sezioneCicliHtml } from './lifeCycleReport';
import { conEventi, senzaEvento, trovaCiclo } from './lifeCycles';

const persone = [{ id: 'a', name: 'Anna Rossi', birthDate: '1975' }, { id: 'b', name: 'Bruno', birthDate: '' }];
const gruppi = [{ id: 'g', label: 'Famiglia Rossi', memberIds: ['a', 'b'] }];
const ciclo: LifeCycle = {
    id: 'c', memberIds: ['a'], title: 'La storia di Anna',
    events: [
        { id: '2', date: '', text: 'senza data <img src=x onerror=alert(1)>' },
        { id: '1', date: '1987', text: 'Litiga con @[Bruno](b) & con @[Carla](zz)', color: '"><script>' },
    ],
};

describe('cicloInHtml', () => {
    it('ordina, mette l\'età e i nomi delle persone taggate', () => {
        const h = cicloInHtml(ciclo, { persone, gruppi });
        expect(h.indexOf('1987')).toBeLessThan(h.indexOf('Senza data'));
        expect(h).toContain('12 anni');
        expect(h).toContain('Litiga con Bruno &amp; con Carla');
        expect(h).toContain('La storia di Anna');
    });
    it('fa l\'escape di tutto il testo scritto a mano e rifiuta colori strani', () => {
        const h = documentoCicloHtml({ ...ciclo, title: '<b>x</b>' }, { persone, gruppi });
        expect(h).not.toContain('<img');
        expect(h).not.toContain('<script');
        expect(h).not.toContain('<b>x');
        expect(h).toContain('&lt;img');
    });
    it('in forma anonima non stampa nomi, nemmeno di persone eliminate o nel titolo', () => {
        const pseudo = new Map([['a', 'A.'], ['b', 'B.']]);
        const h = sezioneCicliHtml([ciclo, { ...ciclo, id: 'd', memberIds: ['a', 'b'], groupId: 'g', title: undefined }], { persone, gruppi, pseudo });
        for (const nome of ['Anna', 'Rossi', 'Bruno', 'Carla']) expect(h).not.toContain(nome);
        expect(h).toContain('<h3>A.</h3>');
        expect(h).toContain('<h3>A. e B.</h3>');
        expect(h).toContain('persona eliminata');
    });
    it('salta i cicli senza eventi', () => {
        expect(sezioneCicliHtml([{ ...ciclo, events: [] }], { persone, gruppi })).toBe('');
    });
});

describe('record dei cicli', () => {
    const e = { id: 'e1', date: '1990', text: 'x' };
    it('nasce col primo evento, accumula senza perdere e sparisce se resta vuoto', () => {
        const s = { memberIds: ['b', 'a'] };
        let cicli = conEventi([], s, [], { id: 'n' });
        expect(cicli).toEqual([]);
        cicli = conEventi(cicli, s, [e], { id: 'n' });
        cicli = conEventi(cicli, { memberIds: ['a', 'b'] }, [{ ...e, id: 'e2' }], { id: 'altro' });
        expect(cicli).toHaveLength(1);
        expect(trovaCiclo(cicli, s)!.events.map(x => x.id)).toEqual(['e1', 'e2']);
        expect(trovaCiclo(cicli, { memberIds: ['a'] })).toBeUndefined();
        expect(senzaEvento(senzaEvento(cicli, 'n', 'e1'), 'n', 'e2')).toEqual([]);
    });
});
