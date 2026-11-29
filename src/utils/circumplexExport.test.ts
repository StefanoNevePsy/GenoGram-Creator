import { describe, it, expect } from 'vitest';
import { svgCircumplexSingolo, svgCircumplexTutti, nomeFileCircumplex } from './circumplexExport';
import type { NodeGroup } from '../types';

const colori = { testo: '#111', tenue: '#666', bordo: '#ddd', sfondo: '#fafafa', accento: '#2563eb' };
const G = (id: string, label: string, c: number, f: number, date?: string): NodeGroup =>
    ({ id, memberIds: [], type: 'circumplex', label, color: '#000', notes: [], circumplex: { cohesion: c, flexibility: f, date } });

describe('esportazione circonflesso (SVG a stringa)', () => {
    const gs = [G('1', 'Famiglia <A>', 80, 20, '2025-03-04'), G('2', 'Coppia', 55, 55), G('3', 'Nonni', 5, 95)];
    it('il singolo è autonomo, con sfondo, titolo escapato, clipPath e data', () => {
        const s = svgCircumplexSingolo(gs[0], colori);
        expect(s.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
        expect(s).toContain('Famiglia &lt;A&gt;');
        expect(s).toContain('<clipPath');
        expect(s).toContain('fill="#fafafa"');
        expect(s).toContain('04/03/2025');
        expect(s).toContain('Coesione invischiata (80)');
    });
    it('tutti: ogni etichetta, un punto di confronto per gruppo, nessuna etichetta con anonimo', () => {
        const s = svgCircumplexTutti(gs, colori);
        for (const l of ['Famiglia &lt;A&gt;', 'Coppia', 'Nonni']) expect(s).toContain(l);
        expect(s).toContain('Confronto');
        expect((s.match(/data-punto="1"/g) || []).length).toBe(3 + 3);   // 3 celle + 3 nel confronto
        const a = svgCircumplexTutti(gs, colori, { anonimo: true });
        expect(a).not.toContain('Coppia');
        expect(a).toContain('Gruppo 3');
    });
    it('nomi file', () => {
        expect(nomeFileCircumplex('Famiglia Rossi è qui!', 1, false)).toBe('circonflesso-famiglia-rossi-e-qui');
        expect(nomeFileCircumplex('Rossi', 2, true)).toBe('circonflesso-2');
    });
});
