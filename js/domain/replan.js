// Reorganizar o cronograma: redistribui o que está em aberto a partir de uma data, sem mexer no que já foi feito.
// Regra pura (sem interface): recebe os registros e devolve as mudanças; quem grava é a tela.
import { addDays, diffDays, weekday } from '../core/util.js';
import { activitiesOf, subjectMap, isRest } from './study.js';

export const MAX_PER_DAY = 4;

/**
 * opts: { from: 'AAAA-MM-DD', days: [0..6] (0 = domingo), perDay: 1..4 }
 * - Em aberto = não concluída e não folga, de qualquer data (atrasadas primeiro, na ordem original).
 * - Atividade fixada (pinned) com data a partir de `from` fica onde está e ocupa a vaga do dia.
 * - Folga marcada (ex.: Carnaval) continua folga: aquele dia não recebe atividade.
 */
export function planReplan(store, planId, { from, days, perDay = 1 }) {
  const subs = subjectMap(store, planId);
  const acts = activitiesOf(store, planId);
  const dayset = new Set((days || []).map(Number).filter(d => d >= 0 && d <= 6));
  perDay = Math.max(1, Math.min(MAX_PER_DAY, Math.round(+perDay || 1)));
  const fixed = new Map(), rest = new Set();
  const open = [];
  for (const a of acts) {
    if (isRest(subs[a.data.subjectId])) { if (a.data.date >= from) rest.add(a.data.date); continue; }
    if (a.data.status === 'done') continue;
    if (a.data.pinned && a.data.date >= from) { fixed.set(a.data.date, (fixed.get(a.data.date) || 0) + 1); continue; }
    open.push(a);
  }
  const overdue = open.filter(a => a.data.date < from).length;
  const moves = [];
  let end = null, studyDays = 0;
  if (open.length && dayset.size) {
    let d = from, i = 0, guard = 0;
    while (i < open.length && guard++ < 3660) {
      if (dayset.has(weekday(d)) && !rest.has(d)) {
        let free = perDay - (fixed.get(d) || 0);
        if (free > 0) studyDays++;
        while (free-- > 0 && i < open.length) {
          const a = open[i++];
          moves.push({ id: a.id, from: a.data.date, to: d, title: a.data.title, subjectId: a.data.subjectId });
          end = d;
        }
      }
      d = addDays(d, 1);
    }
  }
  return {
    open: open.length, overdue, moves, end, studyDays,
    changed: moves.filter(m => m.from !== m.to).length,
    weeks: end ? Math.floor(diffDays(from, end) / 7) + 1 : 0,
    restKept: [...rest].filter(d => dayset.has(weekday(d)) && (!end || d <= end)).length,
    days: [...dayset].sort(), perDay, from,
  };
}

/** Menor número de atividades por dia que termina até a prova (ou null se nem o máximo dá). */
export function perDayToFit(store, planId, opts, examDate) {
  for (let n = 1; n <= MAX_PER_DAY; n++) { const r = planReplan(store, planId, { ...opts, perDay: n }); if (!r.end || r.end <= examDate) return n; }
  return null;
}
