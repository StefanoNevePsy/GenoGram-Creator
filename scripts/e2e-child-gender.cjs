// Un figlio nasce maschio (prima nasceva di genere "sconosciuto", col simbolo
// tratteggiato), e il menu Genere ha la voce "Non specificato": senza, una
// persona sconosciuta risultava già "Maschio" e sceglierlo non cambiava nulla.
// Prerequisiti: app in dev su :5199 e Chromium Playwright.
//   NODE_PATH=./node_modules node scripts/e2e-child-gender.cjs
const { chromium } = require('playwright-core');

const CHROME = process.argv[2] || process.env.CHROME_PATH || '/opt/pw-browsers/chromium';
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + msg); if (!cond) failures++; };

const C = 4000;
const N = (id, g, x, y, name) => ({ id, x, y, gender: g, name, birthDate: '', deceased: false, indexPerson: false,
    substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false, gayLesbian: false, notes: [] });
const DATA = {
    id: 'cg1', title: 'Figli', category: 'family', lastModified: Date.now(),
    data: {
        nodes: [N('p', 'M', C - 80, C, 'Padre'), N('m', 'F', C + 80, C, 'Madre'), N('x', 'Unknown', C + 400, C, 'Ignoto')],
        edges: [{ id: 'mm', fromId: 'p', toId: 'm', type: 'marriage', label: '', notes: [] }],
        groups: [], stickyNotes: [], structuralMaps: [], presets: [],
    },
};
const salvati = page => page.evaluate(() => {
    const k = Object.keys(localStorage).find(x => x.startsWith('genopro_data_'));
    return JSON.parse(localStorage.getItem(k)).data.nodes;
});

(async () => {
    const browser = await chromium.launch({ executablePath: CHROME });
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const load = async () => {
        await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
        await page.evaluate(d => {
            localStorage.clear();
            localStorage.setItem('genopro_local_index', JSON.stringify([{ id: d.id, title: d.title, category: d.category, lastModified: d.lastModified }]));
            localStorage.setItem('genopro_data_' + d.id, JSON.stringify(d));
        }, DATA);
        await page.reload({ waitUntil: 'networkidle' });
        await page.click('text=Figli'); await page.waitForTimeout(800);
    };

    // 1. maniglia verde "Figlio" trascinata dal padre
    await load();
    const padre = await page.locator('svg g.cursor-pointer rect[width="40"]').first().boundingBox();
    await page.mouse.click(padre.x + 20, padre.y + 20); await page.waitForTimeout(300);
    const h = await page.locator('svg g:has(> title:text-is("Figlio")) circle').first().boundingBox();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down();
    await page.mouse.move(h.x + 10, h.y + 160, { steps: 6 }); await page.mouse.up();
    await page.waitForTimeout(2300);
    let nodi = await salvati(page);
    const nuovo = nodi.find(n => !['p', 'm', 'x'].includes(n.id));
    ok(nuovo && nuovo.gender === 'M', `il figlio creato con la maniglia è maschio (${nuovo && nuovo.gender})`);

    // 2. pulsante "+" della coppia
    await load();
    await page.evaluate(() => document.querySelector('[data-edge="mm"]').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await page.waitForTimeout(300);
    const piu = await page.locator('svg g:has(> title:text-is("Aggiungi Figlio alla Coppia")) circle').first().boundingBox();
    await page.mouse.move(piu.x + piu.width / 2, piu.y + piu.height / 2); await page.mouse.down(); await page.mouse.up();
    await page.waitForTimeout(2300);
    nodi = await salvati(page);
    const figli = nodi.filter(n => !['p', 'm', 'x'].includes(n.id));
    ok(figli.length >= 1 && figli.every(n => n.gender === 'M'), `il figlio della coppia è maschio (${figli.map(n => n.gender).join(',')})`);

    // 3. persona sconosciuta: il menu la mostra come tale e "Maschio" la cambia al primo colpo
    await load();
    const ignoto = await page.locator('svg g.cursor-pointer', { hasText: 'Ignoto' }).first().boundingBox();
    await page.mouse.click(ignoto.x + ignoto.width / 2, ignoto.y + ignoto.height - 15); await page.waitForTimeout(400);
    const menu = page.locator('label:has(span:text-is("Genere")) select');
    ok(await menu.inputValue() === 'Unknown', `il menu Genere mostra "Non specificato" (${await menu.inputValue()})`);
    await menu.selectOption('M'); await page.waitForTimeout(2300);
    nodi = await salvati(page);
    ok(nodi.find(n => n.id === 'x').gender === 'M', 'scegliere "Maschio" lo cambia subito');

    ok(errors.length === 0, 'nessun errore JavaScript: ' + errors.join(' | '));
    await browser.close();
    console.log(failures === 0 ? '\nTUTTO OK' : `\n${failures} FALLITI`);
    process.exit(failures === 0 ? 0 : 1);
})();
