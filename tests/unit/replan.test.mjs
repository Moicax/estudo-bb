import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../../js/data/store.js';
import { planBaseRecords, planScheduleRecords } from '../../js/data/template.js';
import { BB_TEMPLATE, BB_PLAN_ID as P } from '../../js/data/catalog-bb.js';
import { planReplan, perDayToFit } from '../../js/domain/replan.js';
import { activitiesOf, subjectMap, isRest } from '../../js/domain/study.js';
import { weekday } from '../../js/core/util.js';

async function fresh(name) {
  const s = await openStore(name);
  await s.importRecords([...planBaseRecords(BB_TEMPLATE), ...planScheduleRecords(BB_TEMPLATE)]);
  return s;
}

test('reorganizar: tudo em aberto vai, em ordem, só para os dias escolhidos; o concluído não muda', async () => {
  const s = await fresh('t-rp1');
  const subs = subjectMap(s, P);
  const real = activitiesOf(s, P).filter(a => !isRest(subs[a.data.subjectId]));
  // concluiu as 3 primeiras, fixou uma futura
  for (const a of real.slice(0, 3)) await s.patch(a.id, { status: 'done', doneAt: a.data.date });
  const pin = real[40]; await s.patch(pin.id, { pinned: true });
  const from = '2026-12-14'; // segunda
  const r = planReplan(s, P, { from, days: [1, 2, 3, 4, 5], perDay: 1 });
  assert.equal(r.open, real.length - 3 - (pin.data.date >= from ? 1 : 0));
  assert.ok(r.overdue > 0);
  assert.ok(r.moves.every(m => [1, 2, 3, 4, 5].includes(weekday(m.to)) && m.to >= from), 'só seg a sex, a partir de hoje');
  assert.ok(!r.moves.some(m => m.to === pin.data.date), 'o dia da fixada fica ocupado por ela');
  const order = r.moves.map(m => m.from); assert.deepEqual(order, [...order].sort(), 'mantém a ordem original');
  const dates = r.moves.map(m => m.to); assert.equal(new Set(dates).size, dates.length, '1 por dia');
  assert.ok(!r.moves.some(m => real.slice(0, 3).some(a => a.id === m.id)), 'concluídas não se mexem');
  // 2 por dia termina antes
  const r2 = planReplan(s, P, { from, days: [1, 2, 3, 4, 5], perDay: 2 });
  assert.ok(r2.end < r.end);
  assert.equal(perDayToFit(s, P, { from, days: [1, 2, 3, 4, 5] }, r2.end), 2);
  // folga marcada (Carnaval) continua: nenhum estudo cai nela
  const rests = new Set(activitiesOf(s, P).filter(a => isRest(subs[a.data.subjectId])).map(a => a.data.date));
  const r7 = planReplan(s, P, { from, days: [0, 1, 2, 3, 4, 5, 6], perDay: 1 });
  assert.ok(!r7.moves.some(m => rests.has(m.to)), 'não marca estudo em dia de folga');
  assert.ok(rests.has('2027-02-09'));
});

test('reorganizar: aplicar em lote e desfazer volta as datas', async () => {
  const s = await fresh('t-rp2');
  const r = planReplan(s, P, { from: '2026-12-14', days: [1, 2, 3, 4, 5, 6], perDay: 1 });
  const before = Object.fromEntries(r.moves.map(m => [m.id, m.from]));
  const n = await s.patchMany(r.moves.filter(m => m.from !== m.to).map(m => ({ id: m.id, data: { date: m.to } })));
  assert.equal(n, r.changed);
  assert.ok(r.moves.every(m => s.get(m.id).data.date === m.to));
  assert.equal(planReplan(s, P, { from: '2026-12-14', days: [1, 2, 3, 4, 5, 6], perDay: 1 }).changed, 0, 'reaplicar não muda nada');
  await s.patchMany(Object.entries(before).map(([id, date]) => ({ id, data: { date } })));
  assert.ok(r.moves.every(m => s.get(m.id).data.date === m.from));
});
