// Esportazione PNG/SVG dei diagrammi circonflessi: singolo e "tutti" (anche i gruppi
// nascosti), con font/tinte del tema, e nomi anonimi (niente etichette in file e immagine).
// Prerequisiti: app in dev su :5199 e Chromium Playwright.
//   NODE_PATH=./node_modules node scripts/e2e-circumplex-export.cjs
// Variabili opzionali: THEME (id tema), SAVE_DIR (dove copiare i PNG per ispezione).
const { chromium } = require('playwright-core');
const fs = require('fs');

const CHROME = process.argv[2] || process.env.CHROME_PATH || '/opt/pw-browsers/chromium';
const THEME = process.env.THEME || 'psydiary-chiaro';
const SAVE_DIR = process.env.SAVE_DIR || '';
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + msg); if (!cond) failures++; };

const C = 4000;
const N = (id, g, x, y, name) => ({ id, x, y, gender: g, name, birthDate: '', deceased: false, indexPerson: false,
    substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false, gayLesbian: false, notes: [] });
const DATA = {
    id: 'ox1', title: 'OlsonExport', category: 'family', lastModified: Date.now(),
    data: {
        nodes: [N('a', 'M', C - 200, C, 'Aldo'), N('b', 'F', C + 200, C, 'Bice'), N('c', 'M', C, C + 200, 'Carlo')],
        edges: [],
        groups: [
            { id: 'g1', memberIds: ['a', 'b'], type: 'circumplex', showLabel: false, label: 'Famiglia Rossi', color: '#2563eb', notes: [], circumplex: { cohesion: 80, flexibility: 20, date: '2025-03-04' } },
            { id: 'g2', memberIds: ['b', 'c'], type: 'circumplex', showLabel: false, label: 'Coppia Verdi', color: '#16a34a', notes: [], hidden: true, circumplex: { cohesion: 55, flexibility: 60 } },
        ],
        stickyNotes: [], structuralMaps: [], presets: [],
    },
};
const OUTLINE = 'path[stroke-dasharray="1.5 6"]';
const isPng = b => b.slice(1, 4).toString() === 'PNG' && b.length > 5000;
const isSvg = t => /^\s*(<\?xml[^>]*\?>\s*)?<svg[\s>]/.test(t) && t.includes('</svg>');

async function apri(browser, anonimo) {
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 850 }, acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.log('[pageerror]', e.message); });
    await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
    await page.evaluate(([d, th, an]) => {
        localStorage.clear();
        localStorage.setItem('genopro_theme_id', th);
        if (an) localStorage.setItem('genopro_export_anonimo', 'true');
        localStorage.setItem('genopro_local_index', JSON.stringify([{ id: d.id, title: d.title, category: d.category, lastModified: d.lastModified }]));
        localStorage.setItem('genopro_data_' + d.id, JSON.stringify(d));
    }, [DATA, THEME, anonimo]);
    await page.reload({ waitUntil: 'networkidle' });
    await page.click('text=OlsonExport');
    await page.waitForTimeout(800);
    await page.evaluate(() => { navigator.canShare = undefined; navigator.share = undefined; });
    return { page, errors, ctx };
}
const scarica = async (page, click) => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), click()]);
    const p = await dl.path();
    return { name: dl.suggestedFilename(), buf: fs.readFileSync(p) };
};
const selectGroup = page => page.evaluate(sel => {
    const p = document.querySelector(sel);
    p.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    p.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}, OUTLINE);
const salva = (r, nome) => { if (SAVE_DIR) fs.writeFileSync(`${SAVE_DIR}/circ-export-${THEME.replace('psydiary-', '').replace('chiaro', 'chiaro')}-${nome}.png`, r.buf); };

(async () => {
    const browser = await chromium.launch({ executablePath: CHROME });

    // --- normale ---
    let { page, errors, ctx } = await apri(browser, false);
    await selectGroup(page);
    await page.waitForSelector('text=Esporta diagramma:');
    let r = await scarica(page, () => page.click('text=Esporta diagramma: >> xpath=.. >> button:has-text("SVG")'));
    let t = r.buf.toString('utf8');
    ok(r.name === 'circonflesso-famiglia-rossi.svg', 'nome file singolo SVG: ' + r.name);
    ok(isSvg(t), 'singolo SVG valido (inizia con <svg, contiene </svg>)');
    ok(t.includes('Famiglia Rossi') && t.includes('<clipPath') && t.includes('<circle'), 'singolo SVG: etichetta, clipPath e cerchio');
    ok(!t.includes('Coppia Verdi'), 'singolo SVG: solo il proprio gruppo');
    ok(/@font-face/.test(t) === (THEME.startsWith('psydiary')), 'font incorporati solo dove il tema ne ha di web (' + THEME + ')');
    r = await scarica(page, () => page.click('text=Esporta diagramma: >> xpath=.. >> button:has-text("PNG")'));
    ok(r.name === 'circonflesso-famiglia-rossi.png' && isPng(r.buf), `singolo PNG valido (${r.buf.length} byte)`);
    salva(r, 'singolo');

    await page.click('[aria-label="Valutazioni circonflesse (Olson)"]');
    await page.waitForSelector('text=Esporta tutti:');
    r = await scarica(page, () => page.click('text=Esporta tutti: >> xpath=.. >> button:has-text("SVG")'));
    t = r.buf.toString('utf8');
    ok(r.name === 'circonflesso-tutti.svg' && isSvg(t), 'tutti SVG valido: ' + r.name);
    ok(t.includes('Famiglia Rossi') && t.includes('Coppia Verdi'), 'tutti SVG: entrambe le etichette, anche il gruppo nascosto');
    ok(t.includes('Confronto') && t.includes('circ-confronto'), 'tutti SVG: grafico di confronto');
    r = await scarica(page, () => page.click('text=Esporta tutti: >> xpath=.. >> button:has-text("PNG")'));
    ok(r.name === 'circonflesso-tutti.png' && isPng(r.buf), `tutti PNG valido (${r.buf.length} byte)`);
    salva(r, 'tutti');
    ok(errors.length === 0, 'nessun errore JavaScript: ' + errors.join(' | '));
    await ctx.close();

    // --- anonimo ---
    ({ page, errors, ctx } = await apri(browser, true));
    await page.click('[aria-label="Valutazioni circonflesse (Olson)"]');
    await page.waitForSelector('text=Esporta tutti:');
    r = await scarica(page, () => page.click('text=Esporta tutti: >> xpath=.. >> button:has-text("SVG")'));
    t = r.buf.toString('utf8');
    ok(!/Rossi|Verdi|Famiglia|Coppia/.test(t) && t.includes('Gruppo 1') && t.includes('Gruppo 2'), 'anonimo: tutti SVG senza etichette, con "Gruppo N"');
    await selectGroup(page);
    await page.waitForSelector('text=Esporta diagramma:');
    r = await scarica(page, () => page.click('text=Esporta diagramma: >> xpath=.. >> button:has-text("SVG")'));
    ok(r.name === 'circonflesso-1.svg' && !/Rossi|Famiglia/.test(r.buf.toString('utf8')), 'anonimo: singolo con nome file numerico e senza etichetta: ' + r.name);
    ok(errors.length === 0, 'anonimo: nessun errore JavaScript: ' + errors.join(' | '));
    await ctx.close();

    await browser.close();
    console.log(failures === 0 ? '\nTUTTO OK' : `\n${failures} FALLITI`);
    process.exit(failures === 0 ? 0 : 1);
})();
