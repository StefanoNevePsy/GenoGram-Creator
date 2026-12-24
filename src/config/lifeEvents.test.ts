import { describe, it, expect } from 'vitest';
import * as lucide from 'lucide-react';
import { CATEGORIE_EVENTO, PALETTE_EVENTI, categoriaDaTesto } from './lifeEvents';

describe('categorie', () => {
    it('hanno id unici e icone che esistono', () => {
        expect(new Set(CATEGORIE_EVENTO.map((c) => c.id)).size).toBe(16);
        for (const c of CATEGORIE_EVENTO) expect(lucide, c.icona).toHaveProperty(c.icona);
    });
    it('palette di 8 colori distinti', () => {
        expect(new Set(PALETTE_EVENTI).size).toBe(8);
        for (const c of PALETTE_EVENTI) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    });
});

describe('categoriaDaTesto', () => {
    it.each([
        ['nasce Marco', 'nascita'], ['aborto spontaneo', 'lutto'], ['muore il figlio appena nato', 'lutto'],
        ['Morì il nonno', 'lutto'], ['perde il padre', 'lutto'],
        ['matrimonio', 'unione'], ['si sposano', 'unione'], ['fidanzamento', 'unione'], ['convivenza', 'unione'],
        ['separazione', 'separazione'], ['fine del matrimonio', 'separazione'], ['divorzio', 'separazione'], ['si lasciano', 'separazione'],
        ['trasloco', 'casa'], ['comprano casa', 'casa'], ['inizia la scuola', 'scuola'], ['Università a Pisa', 'scuola'],
        ['perde il lavoro', 'lavoro'], ['licenziato', 'lavoro'], ['va in pensione', 'lavoro'], ['Marcello lavora', 'lavoro'],
        ['malattia', 'salute'], ['ricovero', 'salute'], ['diagnosi', 'salute'], ['intervento', 'salute'], ['arresto cardiaco', 'salute'],
        ['incidente', 'trauma'], ['violenza', 'trauma'], ['abuso', 'trauma'], ['crisi', 'trauma'], ['tentato suicidio', 'trauma'],
        ['abuso di alcol', 'dipendenza'], ['emigra in Germania', 'migrazione'], ["si trasferisce all’estero", 'migrazione'],
        ['va dallo psicologo', 'terapia'], ['psicoterapia', 'terapia'], ['entra in comunità', 'terapia'],
        ['tribunale', 'legale'], ['affido', 'legale'], ['arresto', 'legale'], ['eredità', 'denaro'], ['prende la patente', 'traguardo'],
        ['conosce Anna', 'relazione'], ['litiga col padre', 'relazione'], ['amicizia', 'relazione'],
    ])('%s → %s', (testo, id) => {
        expect(categoriaDaTesto(testo)).toBe(id);
    });

    it.each(['ammortizzatore', 'fa la casalinga', 'è successo', '', '@[Morte](x) arriva', '@Crisi arriva'])('nulla per "%s"', (t) => {
        expect(categoriaDaTesto(t)).toBeUndefined();
    });
});
