import { describe, it, expect } from 'vitest';
import { leggiDataVita, ordinaEventi, separaDataETesto } from './lifeDates';

const today = new Date(2026, 0, 1);    // 1° gennaio: "ieri" scavalca l'anno
const opts = { today };

const casi: [string, string, number][] = [
    ['1985', '1985', 19850000], ['85', '1985', 19850000], ["'85", '1985', 19850000], ['’85', '1985', 19850000],
    ['26', '2026', 20260000], ['27', '1927', 19270000],
    ['3/85', '03/1985', 19850300], ['03-1985', '03/1985', 19850300], ['3.85', '03/1985', 19850300],
    ['3 85', '03/1985', 19850300], ['3-85', '03/1985', 19850300], ['1985-03', '03/1985', 19850300],
    ['12/3/85', '12/03/1985', 19850312], ['12 3 1985', '12/03/1985', 19850312], ['1985-03-12', '12/03/1985', 19850312],
    ['  12 . 3 . 85 ', '12/03/1985', 19850312], ['29/02/1984', '29/02/1984', 19840229],
    ['12031985', '12/03/1985', 19850312], ['120385', '12/03/1985', 19850312], ['031985', '03/1985', 19850300],
    ['marzo 1985', '03/1985', 19850300], ['Mar 85', '03/1985', 19850300], ['mar. 85', '03/1985', 19850300],
    ["  MARZO   '85 ", '03/1985', 19850300], ['12 marzo 85', '12/03/1985', 19850312], ['12 mar 1985', '12/03/1985', 19850312],
    ['1° maggio 1985', '01/05/1985', 19850501], ['sett 90', '09/1990', 19900900],
    ['estate 1990', 'Estate 1990', 19900600], ['est 90', 'Estate 1990', 19900600], ['Primavera 1990', 'Primavera 1990', 19900300],
    ['autunno 90', 'Autunno 1990', 19900900], ['inverno 1990', 'Inverno 1990', 19901200], ['inizio 1990', 'Inizio 1990', 19900100],
    ['metà 1990', 'Metà 1990', 19900600], ['META 1990', 'Metà 1990', 19900600], ['fine 1990', 'Fine 1990', 19901200],
    ['anni 80', "Anni '80", 19800000], ["anni '80", "Anni '80", 19800000], ['anni 1880', 'Anni 1880', 18800000],
    ['anni 00', 'Anni 2000', 20000000], ['anni 10', 'Anni 2010', 20100000], ['anni 20', 'Anni 2020', 20200000],
    ['anni 1920', 'Anni 1920', 19200000], ['anni 30', "Anni '30", 19300000],
    ['circa 1985', '~1985', 19850000], ['ca 85', '~1985', 19850000], ['ca. 85', '~1985', 19850000],
    ['~1985', '~1985', 19850000], ['~ 1985', '~1985', 19850000], ['1985?', '~1985', 19850000],
    ['verso il 1985', '~1985', 19850000], ['1985 circa', '~1985', 19850000], ['circa 3/85', '~03/1985', 19850300],
    ['1985-1990', '1985–1990', 19850000], ['85-90', '1985–1990', 19850000], ['1985-90', '1985–1990', 19850000],
    ['dal 1985 al 1990', '1985–1990', 19850000], ['1985/1990', '1985–1990', 19850000], ['1985 – 1990', '1985–1990', 19850000],
    ['98-05', '1998–2005', 19980000], ['dal 1985', 'dal 1985', 19850000],
    ['oggi', '01/01/2026', 20260101], ['ieri', '31/12/2025', 20251231], ["quest'anno", '2026', 20260000],
    ["l'anno scorso", '2025', 20250000], ['3 anni fa', '2023', 20230000], ['un anno fa', '2025', 20250000],
];

describe('leggiDataVita', () => {
    it.each(casi)('%s → %s, anche rileggendo', (input, label, sort) => {
        const d = leggiDataVita(input, opts);
        expect(d).toMatchObject({ ok: true, label, sort });
        expect(leggiDataVita(d.label, opts)).toEqual(d);
    });

    it('dà fine e anno agli intervalli', () => {
        expect(leggiDataVita('85-90', opts)).toMatchObject({ year: 1985, fine: 19900000 });
    });

    it.each(['12 anni', 'a 12 anni', '12a', 'età 12', 'Eta 12'])('età: %s', (s) => {
        expect(leggiDataVita(s, { today, annoNascita: 1980 })).toMatchObject({ ok: true, label: '1992' });
        expect(leggiDataVita(s, opts).ok).toBe(false);
    });

    it('"12 anni fa" resta relativo anche con l’anno di nascita', () => {
        expect(leggiDataVita('12 anni fa', { today, annoNascita: 1980 }).label).toBe('2014');
    });

    it.each([
        '32/13/1985', '30/02/1990', '29/02/1985', '1990-1985', '90-85', '1699', '2057', '5', 'boh',
        'quando nasce Marco', '1985 1990', '999999', 'anni 85',
    ])('non riconosce %s', (s) => {
        const d = leggiDataVita(`  ${s} `, opts);
        expect(d).toEqual({ ok: false, label: s, sort: Infinity });
        expect(leggiDataVita(d.label, opts)).toEqual(d);
    });

    it('vuoto', () => {
        expect(leggiDataVita('   ', opts)).toEqual({ ok: false, label: '', sort: Infinity });
    });
});

describe('ordinaEventi', () => {
    it('ordina senza toccare l’originale, stabile, ignote in fondo', () => {
        const ev = ['', '12/03/1985', 'boh', '1990', '1985', '03/1985', '1985'].map((date, i) => ({ date, i }));
        const copia = [...ev];
        expect(ordinaEventi(ev).map((e) => e.i)).toEqual([4, 6, 5, 1, 3, 0, 2]);
        expect(ev).toEqual(copia);
    });
});

describe('separaDataETesto', () => {
    it.each([
        ['1985 - nasce Marco', '1985', 'nasce Marco'],
        ['12/3/85: trasloco', '12/03/1985', 'trasloco'],
        ['marzo 1990  si sposano', '03/1990', 'si sposano'],
        ['- estate 90, vacanza', 'Estate 1990', 'vacanza'],
        ['• 12 marzo 85\tnasce', '12/03/1985', 'nasce'],
        ['1) 1985; x', '1985', 'x'],
        ['1985 3 figli', '1985', '3 figli'],
        ['1985 12 anni di matrimonio', '1985', '12 anni di matrimonio'],
        ['1985 - 3 figli', '1985', '3 figli'],
        ['1985-nasce', '1985', 'nasce'],
        ['1985 - 1990 militare', '1985–1990', 'militare'],
        ['dal 1985 al 1990 a Roma', '1985–1990', 'a Roma'],
        ['1985? trasloco', '~1985', 'trasloco'],
        ['3 anni fa operazione', '2023', 'operazione'],
        ['1985', '1985', ''],
        ['nasce Marco', '', 'nasce Marco'],
        ['12 figli in casa', '', '12 figli in casa'],
        ['12 anni di matrimonio', '', '12 anni di matrimonio'],
        ['30/02/1990 x', '', '30/02/1990 x'],
    ])('%s', (riga, date, text) => {
        expect(separaDataETesto(riga, opts)).toEqual({ date, text });
    });
});
