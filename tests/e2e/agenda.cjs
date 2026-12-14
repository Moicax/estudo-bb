// Agenda: resumo, abas (próximas, atrasadas, feitas, tudo), ajuda, sem rolagem lateral (celular 390px).
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:8765/';
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto(BASE + '#hoje'); await p.waitForTimeout(2000);
  if (await p.locator('[data-act="use-local"]').count()) { await p.click('[data-act="use-local"]'); await p.waitForTimeout(800); }
  await p.click('[data-act="start-bb"]'); await p.waitForTimeout(1200);
  if (await p.locator('[data-act="finish"]').count()) { await p.click('[data-act="finish"]'); await p.waitForTimeout(800); }
  // marca algumas como feitas
  await p.evaluate(async () => { const x = window.__ctx; const acts = x.store.list('activity', { planId: x.planId }).filter(a => a.data.status !== 'done').sort((a, b) => a.data.date < b.data.date ? -1 : 1);
    for (const a of acts.slice(0, 6)) await x.store.patch(a.id, { status: 'done', doneAt: a.data.date }); });
  await p.goto(BASE + '#agenda'); await p.waitForTimeout(900);
  for (const m of ['proximas', 'atrasadas', 'feitas', 'tudo']) {
    await p.click(`.ag-tabs [data-v="${m}"]`); await p.waitForTimeout(500); if (m === 'proximas') { await p.locator('.ag-fold summary').first().click(); await p.waitForTimeout(300); console.log('  mês aberto:', await p.locator('.ag-fold[open]').count()); await p.locator('.ag-fold summary').first().click(); }
    const heads = await p.locator('.ag-sec h3').allInnerTexts();
    console.log(m, '| grupos:', heads.slice(0, 6).join(' / '), '| itens', await p.locator('.agenda-item').count(), '| scrollW', await p.evaluate(() => document.documentElement.scrollWidth));
    await p.screenshot({ path: `tests/out/ag-${m}.png`, fullPage: m === 'proximas' });
  }
  await p.click('.ag-tabs [data-v="proximas"]'); await p.click('.ag-help summary'); await p.waitForTimeout(300);
  await p.locator('.ag-help').screenshot({ path: 'tests/out/ag-help.png' });
  // marcar feita direto na lista
  const n0 = await p.locator('.agenda-item .done-btn[aria-pressed="false"]').count();
  await p.locator('.agenda-item .done-btn[aria-pressed="false"]').first().click(); await p.waitForTimeout(600);
  console.log('marcar feita: pendentes', n0, '->', await p.locator('.agenda-item .done-btn[aria-pressed="false"]').count());
  // tema dark
  await p.emulateMedia({ colorScheme: 'dark' }); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
  await p.screenshot({ path: 'tests/out/ag-dark.png' });
  console.log('errors:', JSON.stringify(errs));
  await b.close();
})();
