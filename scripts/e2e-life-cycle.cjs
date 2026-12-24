// Ciclo di vita: elenco cronologico di eventi che si compila durante il
// colloquio, solo da tastiera, con le persone citate con "@". Si usano gesti
// veri (tastiera e mouse), mai eventi inventati da codice.
// Prerequisiti: app in dev su :5199 e Chromium Playwright.
//   NODE_PATH=./node_modules node scripts/e2e-life-cycle.cjs
const { chromium } = require('playwright-core');

const CHROME = process.argv[2] || process.env.CHROME_PATH || '/opt/pw-browsers/chromium';
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + msg); if (!cond) failures++; };

const C = 4000;
const N = (id, g, x, y, name, birthDate = '') => ({ id, x, y, gender: g, name, birthDate, deceased: false, indexPerson: false,
    substanceAbuse: false, mentalIssue: false, physicalIssue: false, recovery: false, gayLesbian: false, notes: [] });
const DATA = {
    id: 'lc1', title: 'Vite', category: 'family', lastModified: Date.now(),
    data: {
        nodes: [N('anna', 'F', C - 80, C, 'Anna', '1975'), N('marco', 'M', C + 80, C, 'Marco', '1972'), N('luca', 'M', C, C + 180, 'Luca', '2004')],
        edges: [{ id: 'mm', fromId: 'anna', toId: 'marco', type: 'marriage', label: '', notes: [] }],
        groups: [{ id: 'g1', memberIds: ['anna', 'marco'], type: 'household', label: 'Coppia genitoriale', color: '#000000', notes: [] }],
        stickyNotes: [], structuralMaps: [], presets: [],
    },
};

(async () => {
    const browser = await chromium.launch({ executablePath: CHROME });
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));

    const salvato = () => page.evaluate(() => JSON.parse(localStorage.getItem('genopro_data_lc1')).data);
    const attesa = () => page.waitForTimeout(2000);
    const pannello = page.locator('aside[aria-label="Ciclo di vita"]');
    const composerData = pannello.getByLabel('Data dell\'evento').first();
    const composerTesto = pannello.getByLabel('Evento', { exact: true }).first();
    const date = () => pannello.locator('ol li[data-evento] .lc-quando').allInnerTexts();
    const clicPersona = async nome => {
        const b = await page.locator('svg g.cursor-pointer', { hasText: nome }).first().boundingBox();
        await page.mouse.click(b.x + b.width / 2, b.y + 20); await page.waitForTimeout(300);
    };
    const fuoco = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName);
    const scrivi = async (d, t) => {
        await page.keyboard.type(d); await page.keyboard.press('Enter');
        await page.keyboard.type(t); await page.keyboard.press('Enter');
    };

    await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
    await page.evaluate(d => {
        localStorage.clear();
        localStorage.setItem('genopro_local_index', JSON.stringify([{ id: d.id, title: d.title, category: d.category, lastModified: d.lastModified }]));
        localStorage.setItem('genopro_data_' + d.id, JSON.stringify(d));
    }, DATA);
    await page.reload({ waitUntil: 'networkidle' });
    await page.click('text=Vite'); await page.waitForTimeout(900);

    // 1. apertura dalla sidebar della persona
    await clicPersona('Anna');
    await page.locator('.props-panel button', { hasText: 'Ciclo di vita' }).click();
    await page.waitForTimeout(300);
    ok(await pannello.isVisible(), 'il pannello si apre dalla sidebar della persona');
    ok(await fuoco() === 'Data dell\'evento', `il fuoco è sul campo data (${await fuoco()})`);
    ok(await pannello.getByLabel('Titolo del ciclo di vita').inputValue() === 'Anna', 'titolo = nome della persona');

    // 2. tre eventi fuori ordine, solo tastiera
    await page.keyboard.type('marzo 99'); await page.waitForTimeout(100);
    ok((await pannello.innerText()).includes('03/1999'), 'la data viene interpretata mentre si scrive');
    await page.keyboard.press('Tab');
    ok(await fuoco() === 'Evento', 'Tab porta dalla data all\'evento');
    await page.keyboard.press('Shift+Tab');
    ok(await fuoco() === 'Data dell\'evento', 'Maiusc+Tab torna alla data');
    await page.keyboard.press('Tab');
    await page.keyboard.type('Si laurea'); await page.keyboard.press('Enter');
    ok(await fuoco() === 'Data dell\'evento', 'dopo Invio il fuoco torna alla data');
    await scrivi('85', 'Nasce il fratello');
    await scrivi('', 'Ricordo senza data');
    await scrivi('2002', 'Va a vivere da sola');
    await page.waitForTimeout(300);
    ok(JSON.stringify(await date()) === JSON.stringify(['1985', '03/1999', '2002', '—']), `elenco in ordine di data (${await date()})`);
    ok((await pannello.innerText()).includes('10 anni'), 'età all\'evento sotto la data');
    await attesa();
    let d = await salvato();
    let ciclo = d.lifeCycles?.[0];
    ok(d.lifeCycles.length === 1 && ciclo.memberIds.join() === 'anna' && ciclo.events.length === 4, 'un solo ciclo salvato con 4 eventi');
    ok(ciclo.events.map(e => e.date).join('|') === '03/1999|1985||2002', `date normalizzate (${ciclo.events.map(e => e.date)})`);

    // evento vuoto non si salva; Indietro nel campo vuoto torna alla data
    await page.keyboard.type('1990'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
    await page.keyboard.press('Backspace');
    ok(await fuoco() === 'Data dell\'evento' && await composerData.inputValue() === '1990', 'Backspace sull\'evento vuoto torna alla data');
    for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace');

    // 3. persona esistente scelta dal popup
    await page.keyboard.type('2003'); await page.keyboard.press('Enter');
    await page.keyboard.type('Conosce @Mar'); await page.waitForTimeout(200);
    ok(await pannello.locator('[role="listbox"] [role="option"]').count() === 2, 'il popup propone Marco e l\'aggiunta');
    await page.keyboard.press('Enter');
    ok(await composerTesto.inputValue() === 'Conosce @Marco ', `Invio nel popup inserisce il nome senza salvare («${await composerTesto.inputValue()}»)`);
    await page.keyboard.press('Enter'); await attesa();
    d = await salvato();
    ok(d.lifeCycles[0].events.some(e => e.text === 'Conosce @[Marco](marco)'), 'il tag è salvato con l\'id');

    // 4. persona sconosciuta, senza toccare il popup
    await scrivi('2004', 'Aiutata da @Giulia in ospedale'); await attesa();
    d = await salvato();
    const giulia = d.nodes.find(n => n.name === 'Giulia');
    ok(!!giulia && giulia.inAttesa === true && giulia.gender === 'Unknown', 'Giulia creata nel cartiglio');
    ok(d.lifeCycles[0].events.some(e => e.text.includes(`@[Giulia](${giulia?.id})`)), 'e collegata all\'evento');
    ok(await page.locator('text.geno-cartiglio', { hasText: 'DA SISTEMARE' }).count() === 1, 'il cartiglio è visibile');

    // 5. due persone nuove nello stesso evento
    await scrivi('2005', 'Vive con @Piero e @Rosa a Torino'); await attesa();
    d = await salvato();
    ok(['Giulia', 'Piero', 'Rosa'].every(n => d.nodes.filter(x => x.name === n).length === 1), 'due persone nuove create insieme (e nessun doppione)');
    const posti = d.nodes.filter(n => n.inAttesa).map(n => `${n.x},${n.y}`);
    ok(new Set(posti).size === posti.length, 'nel cartiglio non si sovrappongono');

    // "Aggiungi" dal popup, con nome di più parole
    await page.keyboard.type('2006'); await page.keyboard.press('Enter');
    await page.keyboard.type('Muore @Zio Bepi'); await page.waitForTimeout(150);
    await page.keyboard.press('Enter');
    ok(await composerTesto.inputValue() === 'Muore @Zio_Bepi ', `nome di più parole (${await composerTesto.inputValue()})`);
    await page.keyboard.press('Enter'); await attesa();
    d = await salvato();
    ok(d.nodes.some(n => n.name === 'Zio Bepi' && n.inAttesa), '«Zio Bepi» aggiunto');

    // 6. lettere-scorciatoia col fuoco su un pulsante del pannello
    const prima = d.nodes.length;
    await pannello.getByLabel('Stampa questo ciclo di vita').focus();
    for (const k of ['m', 'f', 'n', 'g', 'i', 's', 'c', 'p', 'Delete']) await page.keyboard.press(k);
    await attesa();
    d = await salvato();
    ok(d.nodes.length === prima && (d.stickyNotes || []).length === 0 && d.groups.length === 1, 'nessuna persona o nota creata/cancellata dalle scorciatoie');
    ok((await page.locator('.props-panel').count()) === 1, 'la selezione sul canvas è rimasta');

    // 7. modifica in riga: cambia la data e si riordina
    await pannello.locator('button[aria-label^="Modifica: 2002"]').focus();
    await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    ok(await fuoco() === 'Evento', 'Invio sulla riga apre la modifica');
    await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Control+a'); await page.keyboard.type('1980');
    await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    ok((await date())[0] === '1980', `dopo la modifica va in testa (${await date()})`);
    // Esc annulla la modifica senza chiudere il pannello
    await page.keyboard.press('Enter'); await page.waitForTimeout(150);
    await page.keyboard.type(' e poi no'); await page.keyboard.press('Escape'); await attesa();
    d = await salvato();
    ok(await pannello.isVisible() && d.lifeCycles[0].events.some(e => e.text === 'Va a vivere da sola' && e.date === '1980'), 'Esc annulla la modifica');

    // 8. elimina + Annulla
    const quanti = d.lifeCycles[0].events.length;
    const riga = pannello.locator('ol li', { hasText: 'Nasce il fratello' });
    await riga.hover(); await riga.getByRole('button', { name: /^Elimina/ }).click();
    await attesa();
    ok((await salvato()).lifeCycles[0].events.length === quanti - 1, 'l\'evento è eliminato');
    await pannello.getByRole('button', { name: 'Annulla' }).click(); await attesa();
    d = await salvato();
    ok(d.lifeCycles[0].events.length === quanti && d.lifeCycles[0].events.some(e => e.text === 'Nasce il fratello'), 'Annulla lo rimette');

    // categoria scelta a mano
    await pannello.locator('ol li', { hasText: 'Si laurea' }).getByRole('button', { name: /^Icona/ }).click();
    await pannello.getByRole('dialog').getByRole('button', { name: 'Traguardo' }).click(); await attesa();
    ok((await salvato()).lifeCycles[0].events.find(e => e.text === 'Si laurea').icon === 'traguardo', 'icona scelta a mano salvata');

    // Esc: prima il popup, poi il pannello; la bozza non si perde
    await composerData.click(); await page.keyboard.type('2010'); await page.keyboard.press('Enter');
    await page.keyboard.type('Bozza non confermata @'); await page.waitForTimeout(150);
    await page.keyboard.press('Escape');
    ok(await pannello.isVisible(), 'il primo Esc chiude solo il popup');
    await page.keyboard.press('Escape'); await attesa();
    d = await salvato();
    ok(!(await pannello.count()), 'il secondo Esc chiude il pannello');
    ok(d.lifeCycles[0].events.some(e => e.text === 'Bozza non confermata @' && e.date === '2010'), 'la bozza è stata salvata');

    // 9. la persona citata vede l'evento (in sola lettura)
    await page.keyboard.press('Escape'); await clicPersona('Marco');
    await page.locator('.props-panel button', { hasText: 'Ciclo di vita' }).click(); await page.waitForTimeout(300);
    ok((await pannello.innerText()).includes('dal ciclo di vita di Anna'), 'Marco vede l\'evento in cui è citato');
    ok((await salvato()).lifeCycles.length === 1, 'aprire un pannello non crea cicli vuoti');
    await pannello.getByLabel('Mostra anche gli eventi in cui è citata').click();
    ok(!(await pannello.innerText()).includes('dal ciclo di vita di Anna'), 'si possono nascondere');

    // incolla di più righe
    await composerData.click();
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.evaluate(() => navigator.clipboard.writeText('1998 - Primo lavoro\n2001: Trasloco a Milano\nestate 2003 Matrimonio'));
    await page.keyboard.press('Control+v'); await attesa();
    let marco = (await salvato()).lifeCycles.find(c => c.memberIds.join() === 'marco');
    ok(marco && marco.events.map(e => e.date).join('|') === '1998|2001|Estate 2003', `righe incollate (${marco && marco.events.map(e => e.date)})`);
    // chip: clic seleziona la persona
    await pannello.getByLabel('Mostra anche gli eventi in cui è citata').click();

    // 10. gruppo e selezione multipla
    await pannello.getByLabel('Cambia persona o gruppo').selectOption('g:g1'); await page.waitForTimeout(300);
    ok(await pannello.getByLabel('Titolo del ciclo di vita').inputValue() === 'Coppia genitoriale', 'titolo del gruppo');
    await scrivi('1996', 'Si conoscono'); await attesa();
    ok((await salvato()).lifeCycles.some(c => c.groupId === 'g1' && c.events.length === 1), 'ciclo del gruppo salvato');
    await pannello.getByLabel('Chiudi ciclo di vita').click();
    await page.mouse.click(60, 700); await page.waitForTimeout(200);
    await clicPersona('Anna');
    await page.keyboard.down('Shift'); await clicPersona('Luca'); await page.keyboard.up('Shift');
    await page.locator('button[aria-label="Ciclo di vita"]').click(); await page.waitForTimeout(300);
    await scrivi('2004', 'Primo anno insieme'); await attesa();
    d = await salvato();
    ok(d.lifeCycles.some(c => !c.groupId && [...c.memberIds].sort().join() === 'anna,luca'), 'ciclo della selezione multipla');
    // una chip porta alla persona
    await pannello.getByLabel('Cambia persona o gruppo').selectOption({ label: 'Anna' }); await page.waitForTimeout(300);
    await pannello.locator('button.lc-persona', { hasText: 'Marco' }).first().click(); await page.waitForTimeout(500);
    ok(await page.locator('.props-panel input[placeholder="Nome"]').inputValue() === 'Marco', 'la chip seleziona la persona nel canvas');

    // 11. ricarica: resta tutto
    const cicli = (await salvato()).lifeCycles;
    await page.reload({ waitUntil: 'networkidle' });
    await page.click('text=Vite'); await page.waitForTimeout(900);
    await page.locator('button[aria-label="Ciclo di vita"]').click(); await page.waitForTimeout(300);
    ok(/già iniziati/i.test(await pannello.innerText()), 'senza selezione si sceglie di chi');
    await page.keyboard.type('Anna'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    ok((await pannello.innerText()).includes('Si laurea'), 'dopo la ricarica gli eventi ci sono');
    ok(JSON.stringify((await salvato()).lifeCycles) === JSON.stringify(cicli), 'e i dati sono invariati');

    // scrivendo di corsa, un evento che FINISCE con un nome citato si salva con
    // un solo Invio: prima l'Invio sceglieva il nome e date ed eventi si mescolavano
    await composerData.click();
    await scrivi('61', 'conosce la @cognata'); await scrivi('62', 'litiga con @Marco'); await scrivi('63', 'cambia scuola');
    await attesa();
    const corsa = (await salvato()).lifeCycles.flatMap(c => c.events).filter(e => /^196[123]$/.test(e.date)).map(e => e.date + ' ' + e.text.replace(/\(.*?\)/g, ''));
    ok(JSON.stringify(corsa.sort()) === JSON.stringify(['1961 conosce la @[Cognata]', '1962 litiga con @[Marco]', '1963 cambia scuola']), `scrittura di corsa: ${corsa.join(' | ')}`);

    // uscire subito dopo aver scritto non perde nulla
    await composerData.click(); await page.keyboard.type('2011'); await page.keyboard.press('Enter');
    await page.keyboard.type('Detto uscendo');
    await page.click('button[aria-label="Torna ai genogrammi"]'); await page.waitForTimeout(600);
    ok((await salvato()).lifeCycles.some(c => c.events.some(e => e.text === 'Detto uscendo')), 'bozza salvata anche tornando all\'elenco');

    // 12. un genogramma nuovo non eredita nulla
    await page.locator('button', { hasText: /Nuovo/ }).first().click(); await page.waitForTimeout(900);
    ok(!(await pannello.count()), 'nel nuovo genogramma il pannello è chiuso');
    await page.locator('button[aria-label="Ciclo di vita"]').click(); await page.waitForTimeout(300);
    ok(!/già iniziati/i.test(await pannello.innerText()), 'nessun ciclo ereditato');

    ok(errors.length === 0, 'nessun errore JavaScript: ' + errors.join(' | '));
    await browser.close();
    console.log(failures === 0 ? '\nTUTTO OK' : `\n${failures} FALLITI`);
    process.exit(failures === 0 ? 0 : 1);
})();
