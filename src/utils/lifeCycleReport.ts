// --- CICLI DI VITA NEL REPORT STAMPABILE ---
// Funzioni pure che producono HTML: le usano il Report Clinico e il pulsante
// "Stampa" del pannello. Il testo degli eventi è scritto a mano durante il
// colloquio e finisce in document.write: va SEMPRE passato da escapeHtml.

import type { GenNode, LifeCycle, NodeGroup } from '../types';
import { leggiDataVita, ordinaEventi } from './lifeDates';
import { spezzaMenzioni } from './menzioni';
import { annoNascitaDi, aspettoEvento, etaAllEvento, soggettoDi, titoloCiclo } from './lifeCycles';

export const escapeHtml = (s: string): string =>
    String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface DatiReportCicli {
    persone: Pick<GenNode, 'id' | 'name' | 'birthDate'>[];
    gruppi: Pick<NodeGroup, 'id' | 'label' | 'memberIds'>[];
    /** presente = esportazione con "Nomi anonimi" */
    pseudo?: Map<string, string>;
}

/** Testo dell'evento (NON ancora escapato) con i nomi delle persone taggate. */
export const testoEventoStampa = (text: string, d: DatiReportCicli): string =>
    spezzaMenzioni(text, d.persone).map(p => {
        if (p.tipo === 'testo') return p.testo;
        if (!d.pseudo) return p.nome;
        // il nome salvato nel tag è quello vero: in forma anonima non si stampa mai
        return p.presente ? d.pseudo.get(p.id) || 'persona senza nome' : 'persona eliminata';
    }).join('');

export const CSS_CICLI = `
  .ciclo { margin-bottom: 22px; }
  .ciclo h3 { margin: 0 0 6px; font-size: 1.1em; color: #1e293b; page-break-after: avoid; }
  .ciclo table { width: 100%; border-collapse: collapse; }
  .ciclo td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; line-height: 1.4; }
  .ciclo tr { page-break-inside: avoid; }
  .ciclo td.data { width: 8.5em; text-align: right; white-space: nowrap; font-weight: 700; font-variant-numeric: tabular-nums; }
  .ciclo td.data small { display: block; font-weight: 400; color: #64748b; }
  .ciclo .punto { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 8px;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .ciclo .categoria { color: #64748b; font-size: 0.8em; margin-left: 8px; white-space: nowrap; }
  .ciclo .testo { white-space: pre-wrap; }
`;

export const cicloInHtml = (c: LifeCycle, d: DatiReportCicli): string => {
    const nascita = annoNascitaDi(soggettoDi(c), d.persone);
    const righe = ordinaEventi(c.events).map(e => {
        const { categoria, color } = aspettoEvento(e);
        const eta = etaAllEvento(leggiDataVita(e.date).year, nascita);
        // il colore arriva anche da file importati: passa solo un esadecimale
        const colore = /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#64748b';
        return `<tr><td class="data">${escapeHtml(e.date || 'Senza data')}${eta ? `<small>${eta}</small>` : ''}</td>`
            + `<td><span class="punto" style="background:${colore}"></span><span class="testo">${escapeHtml(testoEventoStampa(e.text, d))}</span>`
            + `${categoria ? `<span class="categoria">${escapeHtml(categoria.label)}</span>` : ''}</td></tr>`;
    }).join('');
    return `<section class="ciclo"><h3>${escapeHtml(titoloCiclo(c, d.persone, d.gruppi, d.pseudo))}</h3>`
        + (righe ? `<table><tbody>${righe}</tbody></table>` : '<p>Nessun evento.</p>')
        + '</section>';
};

/** Sezione del Report Clinico: solo i cicli che hanno almeno un evento. */
export const sezioneCicliHtml = (cicli: LifeCycle[], d: DatiReportCicli): string => {
    const pieni = cicli.filter(c => c.events.length);
    return pieni.length ? `<style>${CSS_CICLI}</style><h2 style="margin-top:24px">Cicli di vita</h2>${pieni.map(c => cicloInHtml(c, d)).join('')}` : '';
};

/** Pagina a sé per stampare un solo ciclo di vita. */
export const documentoCicloHtml = (c: LifeCycle, d: DatiReportCicli, generatoIl = new Date()): string => `<!doctype html>
<html lang="it"><head><meta charset="utf-8">
<title>${escapeHtml(titoloCiclo(c, d.persone, d.gruppi, d.pseudo))} - Ciclo di vita</title>
<style>
  body { font-family: 'Segoe UI', sans-serif; padding: 32px; color: #333; max-width: 800px; margin: 0 auto; background: white; }
  h1 { border-bottom: 2px solid #3b82f6; padding-bottom: 8px; margin: 0 0 4px; color: #111; font-size: 1.5em; }
  .quando { color: #666; font-size: 0.85em; margin: 0 0 18px; }
  @media print { body { padding: 12mm; } }
  ${CSS_CICLI}
</style></head>
<body><h1>Ciclo di vita</h1><p class="quando">Generato il ${generatoIl.toLocaleDateString('it-IT')}</p>${cicloInHtml(c, d)}</body></html>`;
