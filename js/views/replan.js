// Tela "Reorganizar cronograma": escolhe a partir de quando, em quais dias e quantas por dia; mostra a prévia; aplica; desfaz.
import { icon, esc, chip, openDialog, toast } from '../ui/dom.js';
import { today, fmtShort, DIAS, weekday, isCivilDate, diffDays } from '../core/util.js';
import { subjectMap } from '../domain/study.js';
import { planReplan, perDayToFit, MAX_PER_DAY } from '../domain/replan.js';

const ORDER = [1, 2, 3, 4, 5, 6, 0];

export function openReplan(ctx) {
  const plan = ctx.plan; if (!plan) return;
  const P = ctx.planId, av = plan.data.availability || {};
  const st = { from: today(), days: Array.isArray(av.days) && av.days.length ? av.days.slice() : [1, 2, 3, 4, 5, 6], perDay: +av.perDay || 1 };
  const subs = subjectMap(ctx.store, P);
  const exam = plan.data.examDate || null;
  const d = openDialog(`<h2>Reorganizar cronograma</h2>
    <p class="muted" style="margin-top:6px">O que está em aberto é redistribuído na mesma ordem, a partir da data escolhida. O que você já concluiu não muda, e dá para desfazer depois.</p>
    <div class="stack" style="margin-top:14px">
      <div class="grid2"><div class="field"><label class="f" for="rp-from">Recomeçar em</label><input id="rp-from" type="date" value="${st.from}"></div>
      <div class="field"><label class="f" for="rp-n">Atividades por dia</label><select id="rp-n">${Array.from({ length: MAX_PER_DAY }, (_, i) => i + 1).map(n => `<option value="${n}" ${n === st.perDay ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
      <div class="field"><span class="f" id="rp-dl">Dias de estudo</span><div class="seg days" role="group" aria-labelledby="rp-dl">${ORDER.map(w => `<button type="button" data-day="${w}" aria-pressed="${st.days.includes(w)}">${DIAS[w]}</button>`).join('')}</div></div>
      <div id="rp-sum" aria-live="polite"></div>
    </div>
    <div class="dialog-actions"><button type="button" class="btn" data-close>Cancelar</button><button type="button" class="btn primary" id="rp-go">${icon('calendar-days')}Reorganizar</button></div>`, { label: 'Reorganizar cronograma', wide: true });
  const $ = (s) => d.el.querySelector(s);
  let cur = null;

  function paint() {
    const r = cur = planReplan(ctx.store, P, st);
    const go = $('#rp-go');
    let h = '';
    if (!r.open) h = `<div class="notice ok">${icon('circle-check')}<div>Nada em aberto: o cronograma já está em dia.</div></div>`;
    else if (!st.days.length) h = `<div class="notice warn">${icon('triangle-alert')}<div>Escolha pelo menos um dia de estudo.</div></div>`;
    else {
      h += `<div class="notice info">${icon('list-checks')}<div><b>${r.open} ${r.open === 1 ? 'atividade' : 'atividades'} em aberto</b>${r.overdue ? ` (${r.overdue} ${r.overdue === 1 ? 'atrasada' : 'atrasadas'})` : ''} em <b>${r.studyDays} ${r.studyDays === 1 ? 'dia' : 'dias'} de estudo</b>, de ${fmtShort(r.moves[0].to)} a <b>${fmtShort(r.end)}</b> (${r.weeks} ${r.weeks === 1 ? 'semana' : 'semanas'}).${r.restKept ? ` ${r.restKept === 1 ? 'A folga marcada no caminho continua' : `As ${r.restKept} folgas marcadas no caminho continuam`} (ex.: Carnaval).` : ''}</div></div>`;
      if (exam && exam >= st.from) {
        if (r.end > exam) {
          const n = perDayToFit(ctx.store, P, st, exam);
          h += `<div class="notice warn">${icon('triangle-alert')}<div>Termina <b>depois da prova</b> (${fmtShort(exam)}). ${n ? `Com <b>${n} por dia</b> cabe. <button type="button" class="btn sm soft" data-fit="${n}">Usar ${n} por dia</button>` : `Nem com ${MAX_PER_DAY} por dia cabe: inclua mais dias ou priorize as matérias de maior peso.`}</div></div>`;
        } else {
          const left = diffDays(r.end, exam);
          h += `<div class="notice ok">${icon('circle-check')}<div>Termina ${left} ${left === 1 ? 'dia' : 'dias'} antes da prova (${fmtShort(exam)})${left >= 7 ? ': sobra tempo para revisar e fazer simulados' : ''}.</div></div>`;
        }
      } else if (!exam) h += `<p class="hint">Sem data da prova no plano (Ajustes › Plano). Com ela, aviso se o cronograma passar da prova.</p>`;
      const byDay = new Map();
      for (const m of r.moves) { if (!byDay.has(m.to)) { if (byDay.size >= 7) break; byDay.set(m.to, []); } byDay.get(m.to).push(m); }
      h += `<b class="small" style="display:block;margin:14px 0 6px">Prévia dos próximos dias</b><div class="list">`;
      for (const [day, ms] of byDay) for (const m of ms) h += `<div class="item"><div class="date-block ${day === today() ? 'today' : ''}"><b>${day.slice(8)}</b><span>${DIAS[weekday(day)]}</span></div>
        <div class="body"><span class="title clamp2">${esc(m.title || '(sem tema)')}</span><span class="sub">${chip(subs[m.subjectId])}${m.from !== m.to ? `<span class="small muted">era ${fmtShort(m.from)}</span>` : ''}</span></div></div>`;
      h += '</div>';
    }
    $('#rp-sum').innerHTML = h;
    go.disabled = !r.open || !st.days.length || !r.changed;
    go.innerHTML = `${icon('calendar-days')}${r.changed ? `Reorganizar ${r.changed} ${r.changed === 1 ? 'atividade' : 'atividades'}` : 'Reorganizar'}`;
  }

  $('#rp-from').addEventListener('change', (e) => { if (isCivilDate(e.target.value)) { st.from = e.target.value; e.target.removeAttribute('aria-invalid'); paint(); } else e.target.setAttribute('aria-invalid', 'true'); });
  $('#rp-n').addEventListener('change', (e) => { st.perDay = +e.target.value; paint(); });
  d.el.addEventListener('click', async (e) => {
    const day = e.target.closest('[data-day]');
    if (day) { const w = +day.dataset.day; st.days = st.days.includes(w) ? st.days.filter(x => x !== w) : [...st.days, w]; day.setAttribute('aria-pressed', String(st.days.includes(w))); paint(); return; }
    const fit = e.target.closest('[data-fit]');
    if (fit) { st.perDay = +fit.dataset.fit; $('#rp-n').value = String(st.perDay); paint(); return; }
    if (e.target.closest('#rp-go') && cur) {
      const r = cur; e.target.closest('#rp-go').disabled = true;
      await apply(ctx, r); d.close();
      toast(`Cronograma reorganizado: ${r.changed} ${r.changed === 1 ? 'atividade' : 'atividades'} até ${fmtShort(r.end)}.`, { icon: 'calendar-days', action: 'Desfazer', ms: 9000, onAction: () => undoReplan(ctx) });
    }
  });
  paint();
  return d;
}

async function apply(ctx, r) {
  const plan = ctx.plan, moved = r.moves.filter(m => m.from !== m.to);
  // guarda como estava antes de mexer, para poder desfazer mesmo depois de fechar o app
  await ctx.store.patch(plan.id, {
    lastReplan: { at: Date.now(), from: r.from, end: r.end, moves: moved.map(m => [m.id, m.from]) },
    availability: { ...(plan.data.availability || {}), days: r.days, perDay: r.perDay },
  });
  await ctx.store.patchMany(moved.map(m => ({ id: m.id, data: { date: m.to } })));
}

export async function undoReplan(ctx) {
  const plan = ctx.plan, u = plan && plan.data.lastReplan; if (!u) return;
  const n = await ctx.store.patchMany((u.moves || []).map(([id, date]) => ({ id, data: { date } })));
  await ctx.store.patch(plan.id, { lastReplan: null });
  toast(`Reorganização desfeita: ${n} ${n === 1 ? 'atividade voltou' : 'atividades voltaram'} para a data anterior.`, { icon: 'undo-2' });
}
