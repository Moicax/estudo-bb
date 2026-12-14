// Agenda: o que vem pela frente, o que ficou para trás e o que já foi feito, com nomes de grupos fáceis de entender.
import { icon, esc, chip, empty, openDialog, toast, bar } from '../ui/dom.js';
import { today, fmtShort, fmtLong, DIAS, MESES, weekday, addDays, isCivilDate, rid } from '../core/util.js';
import { activitiesOf, subjectMap, subjectsOf, isRest } from '../domain/study.js';

const F = { mode: 'proximas', subject: '', q: '', unfold: new Set() };
const MODES = [['proximas', 'Próximas'], ['atrasadas', 'Atrasadas'], ['feitas', 'Feitas'], ['tudo', 'Tudo']];

const weekStart = (d) => addDays(d, -((weekday(d) + 6) % 7));   // semana de segunda a domingo
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const monthName = (d, t) => { const m = MESES[+d.slice(5, 7) - 1]; return m[0].toUpperCase() + m.slice(1) + (d.slice(0, 4) !== t.slice(0, 4) ? ' de ' + d.slice(0, 4) : ''); };

/** Nome do grupo de uma data em "Próximas". */
function aheadGroup(d, t) {
  if (d === t) return ['hoje', 'Hoje', fmtLong(t)];
  if (d === addDays(t, 1)) return ['amanha', 'Amanhã', fmtLong(d)];
  const end = addDays(weekStart(t), 6);
  if (d <= end) return ['semana', 'Ainda esta semana', `até domingo, ${fmtShort(end)}`];
  if (d <= addDays(end, 7)) return ['prox', 'Próxima semana', `${fmtShort(addDays(end, 1))} a ${fmtShort(addDays(end, 7))}`];
  const nm = monthName(d, t);
  return ['m' + d.slice(0, 7), d.slice(0, 7) === addDays(end, 7).slice(0, 7) ? 'Resto de ' + nm.toLowerCase() : nm, ''];
}

function row(a, subs, t) {
  const s = subs[a.data.subjectId], rest = isRest(s), isDone = a.data.status === 'done', nv = (a.data.videoIds || []).length;
  const late = !isDone && !rest && a.data.date < t;
  let state = '';
  if (rest) state = `<span class="tag">${icon('moon', 'sm')}Folga</span>`;
  else if (isDone) state = `<span class="tag ok">${icon('check', 'sm')}Feita${a.data.doneAt && a.data.doneAt !== a.data.date ? ' em ' + fmtShort(a.data.doneAt) : ''}</span>`;
  else if (a.data.status === 'doing') state = '<span class="tag info">Estudando</span>';
  else if (late) state = `<span class="tag warn">Atrasada · era para ${fmtShort(a.data.date)}</span>`;
  else if (a.data.date === t) state = '<span class="tag info">Para hoje</span>';
  return `<div class="item clickable agenda-item ${isDone ? 'done' : ''} ${rest ? 'rest' : ''}">
    <div class="date-block ${a.data.date === t ? 'today' : ''}"><b>${a.data.date.slice(8)}</b><span>${DIAS[weekday(a.data.date)]}</span></div>
    <div class="body">${rest ? `<span class="title">${esc(a.data.title || 'Folga')}</span>` : `<a class="title clamp2" data-act="open" href="#estudo/${esc(encodeURIComponent(a.id))}">${esc(a.data.title || '(sem tema)')}</a>`}
      <span class="sub">${rest ? '' : chip(s)}${state}${nv ? `<span title="Aulas em vídeo">${icon('circle-play', 'sm')} ${plural(nv, 'aula', 'aulas')}</span>` : ''}${a.data.note ? `<span title="Tem anotações">${icon('pencil', 'sm')} anotações</span>` : ''}</span></div>
    ${rest ? '' : `<button class="done-btn" data-act="toggle-done" data-id="${esc(a.id)}" aria-pressed="${isDone}" data-flash="done:${esc(a.id)}" aria-label="${isDone ? 'Desmarcar' : 'Marcar como feita'}: ${esc(a.data.title)}" title="${isDone ? 'Desmarcar' : 'Marcar como feita'}">${icon('check')}</button>`}</div>`;
}

function section(key, title, hint, list, subs, t, extra = '', fold = false) {
  const real = list.filter(a => !isRest(subs[a.data.subjectId])), done = real.filter(a => a.data.status === 'done').length;
  const count = real.length ? (done ? `${done} de ${real.length} feitas` : plural(real.length, 'atividade', 'atividades')) : 'folga';
  if (fold) return `<details class="ag-sec ag-fold" data-k="${esc(key)}" ${F.unfold.has(key) ? 'open' : ''}><summary class="week-head"><div><h3>${title}</h3><span class="small muted">${count} · toque para ${F.unfold.has(key) ? 'recolher' : 'ver'}</span></div>${icon('chevron-down', 'sm')}</summary>
    <div class="list">${list.map(a => row(a, subs, t)).join('')}</div></details>`;
  return `<section class="ag-sec" ${key === 'cur' ? 'id="semana-atual"' : ''}><div class="week-head"><div><h3>${title}</h3>${hint ? `<span class="small muted">${hint}</span>` : ''}</div><span class="small muted">${count}</span></div>${extra}
    <div class="list">${list.map(a => row(a, subs, t)).join('')}</div></section>`;
}

export function render(ctx) {
  const P = ctx.planId, plan = ctx.plan, t = today();
  if (ctx.route.arg === 'abertas' || ctx.route.arg === 'atrasadas') { F.mode = 'atrasadas'; ctx.route.arg = null; history.replaceState(null, '', '#agenda'); }
  if (!plan) return empty('calendar-days', 'Nenhum plano', 'Crie um plano para montar a agenda.');
  const subs = subjectMap(ctx.store, P);
  const all = activitiesOf(ctx.store, P).filter(a => !ctx.hiddenIds.has(a.id));
  const real = all.filter(a => !isRest(subs[a.data.subjectId]));
  const open = real.filter(a => a.data.status !== 'done');
  const late = open.filter(a => a.data.date < t);
  const todayList = real.filter(a => a.data.date === t);
  const ws = weekStart(t), we = addDays(ws, 6);
  const week = real.filter(a => a.data.date >= ws && a.data.date <= we);
  const weekDone = week.filter(a => a.data.status === 'done').length;
  const last = open.length ? open.map(a => a.data.date).sort().pop() : null;
  const doneAll = real.length - open.length;

  // topo: resumo
  let h = `<header class="page-head"><h1>Agenda</h1><p class="muted">Seu cronograma dia a dia. Toque no tema para estudar e no círculo ${icon('check', 'sm')} para marcar como feita.</p></header>
    <div class="ag-sum">
      <div class="stat"><span class="l">Hoje</span><span class="v">${todayList.length ? `${todayList.filter(a => a.data.status === 'done').length}/${todayList.length}` : '—'}</span><span class="l">${todayList.length ? (todayList.every(a => a.data.status === 'done') ? 'tudo feito' : 'feitas hoje') : 'nada marcado'}</span></div>
      <div class="stat"><span class="l">Esta semana</span><span class="v">${weekDone}/${week.length}</span><span class="l">feitas (seg a dom)</span>${bar(week.length ? weekDone / week.length : 0, 'thin', 'ag-wk')}</div>
      <div class="stat ${late.length ? 'warn' : ''}"><span class="l">Atrasadas</span><span class="v">${late.length}</span><span class="l">${late.length ? 'de dias que passaram' : 'você está em dia'}</span></div>
      <div class="stat"><span class="l">Termina em</span><span class="v">${last ? fmtShort(last) : '—'}</span><span class="l">${last ? `faltam ${plural(open.length, 'atividade', 'atividades')}` : 'tudo concluído'}</span></div>
    </div>`;
  if (late.length) h += `<div class="notice warn" style="margin-top:12px">${icon('triangle-alert')}<div><b>${plural(late.length, 'atividade ficou', 'atividades ficaram')} para trás.</b> Faça aos poucos ou reorganize: tudo o que está em aberto é redistribuído a partir de hoje, com prévia e opção de desfazer.
      <div class="row" style="margin-top:8px"><button class="btn sm primary" data-act="replan">${icon('calendar-days', 'sm')}Reorganizar</button>${F.mode !== 'atrasadas' ? `<button class="btn sm" data-act="mode" data-v="atrasadas">Ver atrasadas</button>` : ''}</div></div></div>`;
  if (plan.data.lastReplan) h += `<p class="small muted" style="margin-top:10px">${icon('history', 'sm')} Cronograma reorganizado a partir de ${fmtShort(plan.data.lastReplan.from)}. <button class="linkish" data-act="replan-undo">Desfazer</button></p>`;

  // filtros
  const counts = { proximas: all.filter(a => a.data.date >= t && (a.data.status !== 'done' || a.data.date === t)).filter(a => !isRest(subs[a.data.subjectId])).length, atrasadas: late.length, feitas: doneAll, tudo: real.length };
  h += `<div class="ag-tabs seg" role="group" aria-label="Mostrar">${MODES.map(([v, l]) => `<button data-act="mode" data-v="${v}" aria-pressed="${F.mode === v}">${l}<span class="n">${counts[v]}</span></button>`).join('')}</div>
    <div class="ag-filters"><select aria-label="Matéria" data-change="subject"><option value="">Todas as matérias</option>${subjectsOf(ctx.store, P).filter(s => !isRest(s)).map(s => `<option value="${esc(s.id)}" ${F.subject === s.id ? 'selected' : ''}>${esc(s.data.name)}</option>`).join('')}</select>
    <input id="ag-q" type="search" placeholder="Buscar tema ou anotação" aria-label="Buscar" value="${esc(F.q)}" data-input="q"></div>`;

  // lista
  let acts = all;
  if (F.mode === 'proximas') acts = all.filter(a => a.data.date >= t && (a.data.status !== 'done' || a.data.date === t || isRest(subs[a.data.subjectId])));
  if (F.mode === 'atrasadas') acts = late;
  if (F.mode === 'feitas') acts = real.filter(a => a.data.status === 'done').sort((a, b) => (b.data.doneAt || b.data.date) < (a.data.doneAt || a.data.date) ? -1 : 1);
  if (F.subject) acts = acts.filter(a => a.data.subjectId === F.subject);
  if (F.q) { const q = F.q.toLowerCase(); acts = acts.filter(a => ((a.data.title || '') + ' ' + (a.data.note || '')).toLowerCase().includes(q)); }
  // folgas sozinhas no fim da lista não ajudam
  while (acts.length && isRest(subs[acts[acts.length - 1].data.subjectId]) && F.mode === 'proximas') acts = acts.slice(0, -1);

  if (!acts.filter(a => !isRest(subs[a.data.subjectId])).length) {
    const msg = { proximas: ['circle-check', 'Nada pela frente', 'Tudo o que estava no cronograma foi feito. Crie uma atividade ou faça revisões.'], atrasadas: ['circle-check', 'Nenhuma atrasada', 'Você está em dia com o cronograma.'], feitas: ['list-checks', 'Nenhuma feita ainda', 'Quando marcar uma atividade como feita, ela aparece aqui.'], tudo: ['search', 'Nada encontrado', 'Tente outro filtro.'] }[F.mode];
    h += (F.q || F.subject) ? empty('search', 'Nada encontrado', 'Tente outra matéria ou outra busca.') : empty(...msg);
  } else if (F.mode === 'atrasadas') {
    h += section('late', 'Ficaram para trás', 'mais antigas primeiro', acts, subs, t);
  } else if (F.mode === 'feitas') {
    const g = new Map(); for (const a of acts) { const k = (a.data.doneAt || a.data.date).slice(0, 7); if (!g.has(k)) g.set(k, []); g.get(k).push(a); }
    for (const [k, list] of g) h += section('f' + k, monthName(k + '-01', t), '', list, subs, t);
  } else if (F.mode === 'proximas') {
    const g = new Map(); for (const a of acts) { const [k, title, hint] = aheadGroup(a.data.date, t); if (!g.has(k)) g.set(k, { title, hint, list: [] }); g.get(k).list.push(a); }
    if (!g.has('hoje')) h += `<div class="week-head"><div><h3>Hoje</h3><span class="small muted">${esc(fmtLong(t))}</span></div></div><p class="small muted card flat">Nada marcado para hoje. ${counts.proximas ? 'Se quiser, adiante a próxima atividade abaixo.' : ''}</p>`;
    for (const [k, x] of g) h += section(k, x.title, x.hint, x.list, subs, t, '', k.startsWith('m') && !F.q && !F.subject);
  } else {
    const g = new Map(); for (const a of acts) { const k = weekStart(a.data.date); if (!g.has(k)) g.set(k, []); g.get(k).push(a); }
    for (const [k, list] of g) {
      const cur = k === ws, real2 = list.filter(a => !isRest(subs[a.data.subjectId])), d2 = real2.filter(a => a.data.status === 'done').length;
      h += section(cur ? 'cur' : 'w' + k, `Semana de ${fmtShort(k)} a ${fmtShort(addDays(k, 6))}${cur ? ' <span class="tag ok">esta semana</span>' : ''}`, '', list, subs, t, `<div style="margin:-2px 2px 8px">${bar(real2.length ? d2 / real2.length : 0, 'thin', 'wk' + k)}</div>`);
    }
  }

  // ações e ajuda
  h += `<div class="row ag-actions"><button class="btn" data-act="add">${icon('plus', 'sm')}Nova atividade</button><button class="btn" data-act="replan">${icon('calendar-days', 'sm')}Reorganizar cronograma</button></div>
    <details class="card flat ag-help"><summary>${icon('circle-help', 'sm')} Como usar a Agenda</summary><ul class="small">
      <li><b>Próximas</b>: o que vem a partir de hoje, agrupado em hoje, amanhã, esta semana, próxima semana e por mês.</li>
      <li><b>Atrasadas</b>: atividades de dias que já passaram e ainda não foram feitas.</li>
      <li><b>Feitas</b>: o que você já concluiu, por mês. <b>Tudo</b>: o cronograma inteiro, semana por semana.</li>
      <li>Toque no <b>tema</b> para abrir: aulas, cronômetro, anotações e questões. Toque no <b>círculo</b> ${icon('check', 'sm')} para marcar como feita (toque de novo para desmarcar).</li>
      <li>${icon('circle-play', 'sm')} quantas aulas em vídeo a atividade tem · ${icon('pencil', 'sm')} você já escreveu anotações nela.</li>
      <li><span class="tag warn">Atrasada</span> passou do dia · <span class="tag info">Para hoje</span> é de hoje · <span class="tag">${icon('moon', 'sm')}Folga</span> dia de descanso.</li>
      <li><b>Reorganizar cronograma</b> redistribui o que está em aberto a partir de uma data, nos dias que você pode estudar. As feitas não mudam, e dá para desfazer.</li>
      <li>Marcar como feita agenda as <b>revisões</b> de 1, 7 e 30 dias, que aparecem na tela Hoje.</li></ul></details>`;
  return h;
}

export function after(ctx, view) {
  for (const d of view.querySelectorAll('details.ag-fold')) d.addEventListener('toggle', () => { const k = d.dataset.k; if (d.open) F.unfold.add(k); else F.unfold.delete(k); const s = d.querySelector('summary .small'); if (s) s.textContent = s.textContent.replace(/toque para \S+/, 'toque para ' + (d.open ? 'recolher' : 'ver')); });
  if (F.mode === 'tudo' && !F.q && !F.subject && !F.scrolled) { const el = view.querySelector('#semana-atual'); if (el) { F.scrolled = true; requestAnimationFrame(() => el.scrollIntoView({ block: 'start' })); } }
}

export const actions = {
  mode(el, e, ctx) { F.mode = el.dataset.v; F.scrolled = false; ctx.render(); window.scrollTo({ top: 0 }); },
  add(el, e, ctx) {
    const P = ctx.planId, subs = subjectsOf(ctx.store, P);
    const d = openDialog(`<h2>Nova atividade</h2><form class="stack" style="margin-top:12px" id="na-f">
      <div class="grid2"><div class="field"><label class="f" for="na-d">Data</label><input id="na-d" type="date" value="${today()}" required></div>
      <div class="field"><label class="f" for="na-s">Matéria</label><select id="na-s">${subs.map(s => `<option value="${esc(s.id)}">${esc(s.data.name)}</option>`).join('')}</select></div></div>
      <div class="field"><label class="f" for="na-t">Tema</label><input id="na-t" type="text" required placeholder="Ex.: Juros compostos"></div>
      <div class="dialog-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">${icon('plus')}Adicionar</button></div></form>`, { label: 'Nova atividade' });
    d.el.querySelector('#na-f').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const date = d.el.querySelector('#na-d').value, title = d.el.querySelector('#na-t').value.trim();
      if (!isCivilDate(date) || !title) { (title ? d.el.querySelector('#na-d') : d.el.querySelector('#na-t')).setAttribute('aria-invalid', 'true'); return; }
      const id = rid('act_');
      await ctx.store.put('activity', id, P, { date, subjectId: d.el.querySelector('#na-s').value || null, title, videoIds: [], status: 'todo', doneAt: null, reviews: [], note: '', summary: '', questions: null, correct: null, difficulty: null, custom: {}, pinned: false });
      d.close(); toast('Atividade criada para ' + fmtShort(date) + '.', { action: 'Abrir', onAction: () => ctx.go('estudo', id) });
    });
  },
};
export const inputs = { q: (el, e, ctx) => { F.q = el.value; clearTimeout(F.t); F.t = setTimeout(() => { ctx.render(true); }, 250); } };
export const changes = { subject: (el, e, ctx) => { F.subject = el.value; ctx.render(); } };
export { addDays };
