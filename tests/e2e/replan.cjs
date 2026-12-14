// Reorganizar cronograma: prévia, aplicar, conferir na agenda, desfazer (celular 390px).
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
  await p.goto(BASE + '#hoje'); await p.waitForTimeout(800);
  console.log('notice:', (await p.locator('.notice').first().innerText()).replace(/\n/g, ' | '));
  await p.screenshot({ path: 'tests/out/rp-1-hoje.png', fullPage: true });
  await p.click('[data-act="replan"]'); await p.waitForSelector('#rp-sum .notice');
  console.log('resumo 1x seg-sáb:', (await p.locator('#rp-sum .notice').first().innerText()).replace(/\n/g, ' '));
  await p.waitForTimeout(500); await p.screenshot({ path: 'tests/out/rp-2-dialogo.png' });
  await p.click('[data-day="6"]'); await p.selectOption('#rp-n', '2'); await p.waitForTimeout(200);
  console.log('resumo 2x seg-sex:', (await p.locator('#rp-sum .notice').first().innerText()).replace(/\n/g, ' '));
  console.log('botão:', await p.locator('#rp-go').innerText(), '| scrollW', await p.evaluate(() => document.querySelector('.dialog').scrollWidth), await p.evaluate(() => document.querySelector('.dialog').clientWidth));
  await p.locator('.dialog').evaluate(e => e.scrollTop = 400); await p.screenshot({ path: 'tests/out/rp-3-dialogo-2.png' });
  await p.click('#rp-go'); await p.waitForTimeout(800);
  console.log('toast:', await p.locator('#toasts').innerText());
  const st = await p.evaluate(() => { const x = window.__ctx; const acts = x.store.list('activity', { planId: x.planId }); const t = new Date().toISOString().slice(0, 10);
    const open = acts.filter(a => a.data.status !== 'done'); return { open: open.length, overdue: open.filter(a => a.data.date < t).length, sat: open.filter(a => new Date(a.data.date + 'T12:00Z').getUTCDay() === 6).length, last: open.map(a => a.data.date).sort().pop(), lr: !!x.plan.data.lastReplan }; });
  console.log('depois:', JSON.stringify(st));
  await p.goto(BASE + '#hoje'); await p.waitForTimeout(600);
  console.log('hoje hero:', await p.locator('.hero h2').innerText(), '| atrasos?', await p.locator('[data-act="replan"]').count());
  await p.screenshot({ path: 'tests/out/rp-4-hoje-depois.png', fullPage: true });
  await p.goto(BASE + '#agenda'); await p.waitForTimeout(800);
  await p.screenshot({ path: 'tests/out/rp-5-agenda.png' });
  await p.click('[data-act="replan-undo"]'); await p.waitForTimeout(800);
  const st2 = await p.evaluate(() => { const x = window.__ctx; const t = new Date().toISOString().slice(0, 10); const open = x.store.list('activity', { planId: x.planId }).filter(a => a.data.status !== 'done'); return { overdue: open.filter(a => a.data.date < t).length, lr: !!x.plan.data.lastReplan }; });
  console.log('desfeito:', JSON.stringify(st2), '| toast:', await p.locator('#toasts').innerText());
  console.log('errors:', JSON.stringify(errs));
  await b.close();
})();
