import { describe, it, expect } from 'vitest';
import {
    etichettePersone, daTokenATesto, daTestoAToken, risolviNuove, spezzaMenzioni,
    idMenzionati, menzioneAttiva, cercaPersone,
} from './menzioni';

const p = [
    { id: 'a', name: 'Marco', birthDate: '1950' },
    { id: 'b', name: 'marco', birthDate: '12/3/1980' },
    { id: 'c', name: '  Anna   Maria ' },
    { id: 'd', name: 'Niccolò Rossi' },
    { id: 'e', name: 'Luca Bianchi' },
    { id: 'f', name: 'Luca Verdi' },
    { id: 'g', name: '' },
    { id: 'h', name: 'Sara' },
];

describe('etichettePersone', () => {
    it('distingue gli omonimi con l’anno e tralascia i senza nome', () => {
        const e = etichettePersone(p);
        expect(e.get('a')).toBe('Marco (1950)');
        expect(e.get('b')).toBe('marco (1980)');
        expect(e.get('c')).toBe('Anna Maria');
        expect(e.has('g')).toBe(false);
    });
    it('usa il numero quando l’anno non basta, senza urtare i nomi veri', () => {
        const e = etichettePersone([
            { id: '1', name: 'Ada' }, { id: '2', name: 'Àda' }, { id: '3', name: 'Ada (2)' }, { id: '4', name: 'ada' },
        ]);
        expect([...e.values()]).toEqual(['Ada (1)', 'Àda (3)', 'Ada (2)', 'ada (4)']);
    });
});

describe('omonimi indistinguibili', () => {
    it('chiede quale, invece di collegare il primo', () => {
        const due = [{ id: '1', name: 'Marco' }, { id: '2', name: 'Marco' }];
        expect(daTestoAToken('litiga con @Marco', due)).toEqual({ text: 'litiga con @Marco', nuove: [], ambigue: ['Marco'] });
        expect(daTestoAToken('litiga con @Marco (2)', due).text).toBe('litiga con @[Marco](2)');
    });
});

describe('testo ↔ token', () => {
    it('andata e ritorno', () => {
        const t = 'con @[marco](b), @[Anna Maria](c) e @[Sara](h).';
        const scritto = daTokenATesto(t, p);
        expect(scritto).toBe('con @marco (1980), @Anna Maria e @Sara.');
        expect(daTestoAToken(scritto, p)).toEqual({ text: t, nuove: [], ambigue: [] });
        expect(daTestoAToken(t, p).text).toBe(t);
    });
    it('il nome segue la persona; l’eliminata resta leggibile', () => {
        expect(daTokenATesto('@[Vecchio](h) e @[Zio Pino](zz)', p)).toBe('@Sara e Zio Pino');
    });
    it('il nome con parentesi quadre sopravvive al token', () => {
        const q = [{ id: 'x', name: 'Ugo [il\nnonno]' }];
        const { text } = daTestoAToken('@Ugo il nonno', q);
        expect(text).toBe('@[Ugo il nonno](x)');
        expect(idMenzionati(text)).toEqual(['x']);
    });
    it('ignora accenti, maiuscole e "_" e non prende le e-mail', () => {
        expect(daTestoAToken('@niccolo rossi, @Anna_Maria @', p).text)
            .toBe('@[Niccolò Rossi](d), @[Anna Maria](c) @');
        expect(daTestoAToken('mario@sara.it', p).text).toBe('mario@sara.it');
    });
    it('nome proprio unico, ambiguo, nuovo', () => {
        expect(daTestoAToken("@Niccolò's.", p).text).toBe("@[Niccolò Rossi](d)'s.");
        expect(daTestoAToken('@Luca e @Marco', p)).toEqual({ text: '@Luca e @Marco', nuove: [], ambigue: ['Luca', 'Marco'] });
        const r = daTestoAToken("@Sarah, @sarah @pia_rosa @Gino's.", p);
        expect(r.nuove).toEqual(['Sarah', 'Pia rosa', 'Gino']);
        expect(r.text).toBe("@[Sarah](nuovo:Sarah), @[Sarah](nuovo:Sarah) @[Pia rosa](nuovo:Pia rosa) @[Gino](nuovo:Gino)'s.");
        expect(idMenzionati(r.text)).toEqual([]);
        const fatto = risolviNuove(r.text, new Map([['Sarah', 'n1'], ['Pia rosa', 'n2']]));
        expect(fatto).toContain('@[Sarah](n1), @[Sarah](n1) @[Pia rosa](n2) @[Gino](nuovo:Gino)');
    });
    it('"@Marco" non prende "@Marcone"', () => {
        expect(daTestoAToken('@Marcone', [{ id: 'm', name: 'Marco' }]).nuove).toEqual(['Marcone']);
    });
});

describe('spezzaMenzioni e idMenzionati', () => {
    it('mostra il nome attuale', () => {
        expect(spezzaMenzioni('a @[x](h) b @[Pino](zz)', p)).toEqual([
            { tipo: 'testo', testo: 'a ' },
            { tipo: 'persona', id: 'h', nome: 'Sara', presente: true },
            { tipo: 'testo', testo: ' b ' },
            { tipo: 'persona', id: 'zz', nome: 'Pino', presente: false },
        ]);
        expect(idMenzionati('@[x](h) @[y](h) @[z](a)')).toEqual(['h', 'a']);
    });
});

describe('menzioneAttiva', () => {
    const m = (s: string) => menzioneAttiva(s, s.length);
    it('trova la "@" in scrittura', () => {
        expect(m('ciao @Ann')).toEqual({ inizio: 5, query: 'Ann' });
        expect(m('@')).toEqual({ inizio: 0, query: '' });
        expect(m('@Anna Maria Ro')?.query).toBe('Anna Maria Ro');
        expect(menzioneAttiva('@Sa resto', 3)?.query).toBe('Sa');
    });
    it.each(['a@b', 'ciao', '@a b c d', '@ x', '@Sara, poi', '@[Sara](h) e'])('nulla in %s', (s) => {
        expect(m(s)).toBeNull();
    });
});

describe('cercaPersone', () => {
    const ids = (q: string) => cercaPersone(q, p).map((x) => x.id);
    it('ordina per tipo di corrispondenza', () => {
        expect(ids('ros')).toEqual(['d']);
        expect(ids('NICCOLO')).toEqual(['d']);
        expect(ids('ar')).toEqual(['a', 'b', 'c', 'h']);
        expect(ids('ma')).toEqual(['a', 'b', 'c']);
        expect(ids('')).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    });
});
