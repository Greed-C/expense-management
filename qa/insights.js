// Card/bank filter, wheel drill-down, above-average notes, undo after delete, DD/MM/YYYY dates. Made-up data only.
const { chromium, devices } = require('playwright');
const URL = 'http://localhost:8765/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = new Date(); const Y = now.getFullYear(), M = now.getMonth() + 1;
const p2 = n => String(n).padStart(2, '0'); const d = (y, m, dd) => `${y}-${p2(m)}-${p2(dd)}`;
const back = k => { let y = Y, m = M - k; while (m < 1) { m += 12; y-- } return [y, m] };
function seed(en) {
  const S = { expenses: {}, income: {}, settings: {}, recurring: {} }; let n = 0;
  const add = (c, o) => { S[c]['s' + (++n)] = { source: 'app', created: 1000 + n, kind: '', note: '', ...o } };
  for (const k of [1, 2, 3]) { const [y, m] = back(k);
    add('expenses', { name: en ? 'Market' : 'מכולת', amount: 300, cat: 'groceries', date: d(y, m, 5), method: 'card' });
    if (k < 3) add('expenses', { name: en ? 'Pizza' : 'פיצה', amount: 100, cat: 'eatingout', date: d(y, m, 6), method: 'card' });
    add('income', { name: en ? 'Salary' : 'משכורת', amount: 10000, date: d(y, m, 1), type: 'salary' }) }
  add('expenses', { name: en ? 'Big shop' : 'קנייה גדולה', amount: 800, cat: 'groceries', date: d(Y, M, 1), method: 'card' });
  add('expenses', { name: en ? 'Pizza' : 'פיצה', amount: 100, cat: 'eatingout', date: d(Y, M, 1), method: 'card' });
  add('expenses', { name: en ? 'Electricity' : 'חשמל', amount: 250, cat: 'bills', date: d(Y, M, 2), method: 'transfer' });
  add('expenses', { name: en ? 'Internet' : 'אינטרנט', amount: 60, cat: 'phone', date: d(Y, M, 2), method: 'standing' });
  add('expenses', { name: en ? 'Kiosk' : 'קיוסק', amount: 20, cat: 'other', kind: 'want', date: d(Y, M, 1), method: 'cash' });
  add('expenses', { name: en ? 'To broker' : 'העברה להשקעה', amount: 1000, cat: 'savings', date: d(Y, M, 3), method: 'transfer', bd: '', source: 'pdf' });
  add('income', { name: en ? 'Salary' : 'משכורת', amount: 10000, date: d(Y, M, 1), type: 'salary' });
  const [ry, rm] = back(1); S.recurring.r1 = { source: 'app', created: 5, name: en ? 'Music' : 'מוזיקה', amount: 40, cat: 'subs', kind: 'want', method: 'standing', note: '', start: d(ry, rm, 1), end: '' };
  S.settings.main = { income: 10000, budgets: { groceries: 1000 }, carryFrom: null, cats: [], learn: {}, cardDay: null };
  return S;
}
(async () => {
  const b = await chromium.launch(); const R = []; const ok = (n, c, i = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (i ? ' — ' + i : ''));
  const open = async (dv, lang, theme) => {
    const ctx = await b.newContext({ ...dv, colorScheme: theme }); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
    await p.goto(URL); await p.evaluate(([S, lang]) => { localStorage.clear(); localStorage.setItem('expense_mgmt_v1', JSON.stringify(S)); localStorage.setItem('mm_lang', lang); localStorage.setItem('em_hint_off', '1') }, [seed(lang === 'en'), lang]);
    await p.reload(); await sleep(400); return { p, ctx, errs };
  };
  const go = (p, v) => p.evaluate(v => { VIEW = v; render(); scrollTo(0, 0) }, v);
  const layout = p => p.evaluate(() => { const vw = document.documentElement.clientWidth; const I = []; if (document.documentElement.scrollWidth > vw + 1) I.push('page wider ' + document.documentElement.scrollWidth);
    document.querySelectorAll('#view *, .toast *').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.height && (r.right > vw + 1 || r.left < -1)) I.push('off ' + e.tagName + '.' + e.className + ' "' + (e.textContent || '').trim().slice(0, 20) + '"') });
    const txt = document.getElementById('view').innerText; const bad = txt.match(/\bNaN\b|undefined|\bnull\b|\{[an]\}/); if (bad) I.push('bad text ' + bad[0]); return I.slice(0, 4) });
  const DEV = [['Android', devices['Pixel 7']], ['iPhoneSE', devices['iPhone SE']], ['320px', { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }], ['PC', { viewport: { width: 1366, height: 820 } }]];
  for (const [dn, dv] of DEV) for (const lang of ['he', 'en']) for (const theme of (dn === 'Android' ? ['light', 'dark'] : ['light'])) {
    const N = `${dn} ${lang} ${theme}:`; const full = dn === 'Android' && theme === 'light';
    const { p, ctx, errs } = await open(dv, lang, theme);
    // --- card / bank filter: findable on the transactions screen
    await go(p, 'list'); ok(N + ' payment filter visible', await p.isVisible('#qm'));
    await p.selectOption('#qm', 'card'); await sleep(200);
    let f = await p.evaluate(() => ({ items: [...document.querySelectorAll('#listBody .tx')].map(x => x.dataset.id || 'inc:' + x.dataset.inc), sum: (document.querySelector('.paysum') || {}).innerText || '' }));
    ok(N + ' card: only the 2 card expenses, no income', f.items.length === 2 && !f.items.some(x => x.startsWith('inc:')), JSON.stringify(f));
    ok(N + ' card total ₪900', /₪900\b/.test(f.sum), f.sum);
    let L = await layout(p); ok(N + ' card filter fits the screen', !L.length, L.join(' | '));
    await p.selectOption('#qm', 'bank'); await sleep(200);
    f = await p.evaluate(() => ({ n: document.querySelectorAll('#listBody .tx').length, sum: (document.querySelector('.paysum') || {}).innerText || '', upc: [...document.querySelectorAll('.txgroup .tx.upc')].length }));
    ok(N + ' bank: transfer, standing order, monthly standing order, broker transfer (4), total ₪1,350', f.n === 4 && /₪1,350\b/.test(f.sum), JSON.stringify(f));
    await p.click('[data-txf="inc"]'); await sleep(150); ok(N + ' income tab hides the filter and resets it', !(await p.isVisible('#qm')) && await p.evaluate(() => PMF === 'all'));
    await p.click('[data-txf="all"]'); await sleep(150);
    // --- dates
    const dates = await p.evaluate(() => ({ gh: [...document.querySelectorAll('.txgroup .gh span:first-child')].map(x => x.innerText) }));
    ok(N + ' list headers use DD/MM/YYYY (or today/yesterday)', dates.gh.length && dates.gh.every(s => /\d{2}\/\d{2}\/\d{4}/.test(s) || /היום|אתמול|Today|Yesterday/.test(s)), dates.gh.join(' | '));
    // --- wheel drill-down
    await go(p, 'home'); await p.locator('.wli[data-wcat="groceries"]').click(); await sleep(400);
    let dr = await p.evaluate(() => ({ n: document.querySelectorAll('#wdrill .tx').length, h: (document.querySelector('#wdrill h3') || {}).innerText || '', avg: (document.querySelector('#wdrill .avgup') || {}).innerText || '' }));
    ok(N + ' tap category shows its expenses', dr.n === 1 && /₪800\b/.test(dr.h), JSON.stringify(dr));
    ok(N + ' drill-down says ₪500 above average', /₪500\b/.test(dr.avg), dr.avg);
    await p.evaluate(() => render()); await sleep(150); ok(N + ' drill-down stays after the screen refreshes', await p.evaluate(() => document.querySelectorAll('#wdrill .tx').length === 1));
    L = await layout(p); ok(N + ' home with drill-down fits', !L.length, L.join(' | '));
    if (lang === 'he' && theme === 'light' && dn !== 'PC') { await p.locator('.wheel').evaluate(e => e.closest('.card').scrollIntoView({ block: 'start' })); await sleep(150); await p.screenshot({ path: require('path').join(__dirname, 'out', `drill_${dn}.png`) }) }
    await p.click('[data-drillall]'); await sleep(200);
    ok(N + ' "all expenses in category" opens the filtered list', await p.evaluate(() => VIEW === 'list' && QC === 'groceries' && document.querySelectorAll('#listBody .tx').length === 1));
    await go(p, 'home'); await p.locator('.wli[data-wcat="groceries"]').click(); await sleep(300); ok(N + ' tapping again closes it', await p.evaluate(() => !document.querySelector('#wdrill .tx')));
    // --- above average on the budget screen (savings never warned)
    await go(p, 'budget'); const bud = await p.evaluate(() => [...document.querySelectorAll('.brow')].map(r => r.innerText.replace(/\n/g, ' ')));
    ok(N + ' budget: groceries marked ₪500 above average', bud.some(r => /₪500/.test(r) && /▲/.test(r)), bud.join(' | '));
    ok(N + ' budget: pizza (same as usual) not marked', bud.filter(r => /▲/.test(r)).length === 1, bud.join(' | '));
    L = await layout(p); ok(N + ' budget fits', !L.length, L.join(' | '));
    if (full) {
      // --- undo: expense keeps its id and every field (incl. bill date and source)
      await p.evaluate(() => { QC = ''; TXF = 'all'; PMF = 'all' }); await go(p, 'list'); const before = await p.evaluate(() => JSON.stringify(RAW.find(e => e.cat === 'savings')));
      const id = JSON.parse(before).id;
      await p.click(`#listBody .tx[data-id="${id}"]`); await sleep(200); await p.click('#delBtn'); await p.click('#delBtn'); await sleep(300);
      ok(N + ' expense deleted', await p.evaluate(id => !RAW.some(e => e.id === id), id));
      const tb = await p.evaluate(() => { const b = document.querySelector('.toast .undobtn'); if (!b) return null; const r = b.getBoundingClientRect(); return { h: r.height, vis: getComputedStyle(document.querySelector('.toast')).display !== 'none', in: r.left >= 0 && r.right <= innerWidth } });
      ok(N + ' undo button shown, big enough, on screen', tb && tb.vis && tb.h >= 36 && tb.in, JSON.stringify(tb));
      await p.click('.toast .undobtn'); await sleep(400);
      ok(N + ' undo brings the same expense back', await p.evaluate(([id, b]) => { const e = RAW.find(x => x.id === id); return !!e && JSON.stringify(e) === b }, [id, before]));
      // income
      await p.click('[data-txf="inc"]'); await sleep(150); const incN = await p.evaluate(() => INC.length);
      await p.click('#listBody [data-inc]'); await sleep(200); await p.click('#delBtn'); await p.click('#delBtn'); await sleep(300);
      ok(N + ' income deleted', await p.evaluate(n => INC.length === n - 1, incN)); await p.click('.toast .undobtn'); await sleep(400);
      ok(N + ' undo brings income back', await p.evaluate(n => INC.length === n, incN));
      // standing order (whole series)
      await p.click('[data-txf="all"]'); await sleep(150); await p.click('[data-rec]'); await sleep(200); await p.click('#delBtn'); await p.click('#delBtn'); await sleep(300);
      ok(N + ' standing order deleted', await p.evaluate(() => REC.length === 0)); await p.click('.toast .undobtn'); await sleep(400);
      ok(N + ' undo brings the standing order back', await p.evaluate(() => REC.length === 1 && REC[0].id === 'r1' && REC[0].start.length === 10));
      // no undo click: stays deleted after the toast goes
      await p.click(`#listBody .tx[data-id="${id}"]`); await sleep(200); await p.click('#delBtn'); await p.click('#delBtn'); await sleep(6500);
      ok(N + ' without undo it stays deleted', await p.evaluate(id => !RAW.some(e => e.id === id) && getComputedStyle(document.querySelector('.toast')).display === 'none', id));
      // dates in the form and the day tiles
      await go(p, 'home'); const tile = await p.evaluate(() => [...document.querySelectorAll('.dtile .dh span:first-child')].slice(0, 3).map(x => x.innerText));
      ok(N + ' day tiles show DD/MM', tile.length === 3 && tile.every(s => /^\d{2}\/\d{2}$/.test(s)), tile.join(','));
      await p.click('#fab'); await sleep(150); const fd = await p.innerText('#f_date');
      ok(N + ' form date shows DD/MM/YYYY with the weekday', /\d{2}\/\d{2}\/\d{4}/.test(fd) && /[א-ת]|[A-Z][a-z]/.test(fd), fd);
      await p.click('#cancelBtn'); await go(p, 'list'); const rp = await p.evaluate(() => (document.querySelector('[data-rec] .s') || {}).innerText || '');
      ok(N + ' standing order period uses DD/MM/YYYY', /\d{2}\/\d{2}\/\d{4}/.test(rp), rp);
    }
    ok(N + ' no errors', !errs.length, errs.join(' | ')); await ctx.close();
  }
  console.log(R.join('\n')); await b.close(); process.exit(R.some(r => r.startsWith('FAIL')) ? 1 : 0) })();
