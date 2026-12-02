import { useMemo, useState } from 'react';
import { useData } from '../store.jsx';
import { addDays, buildSchedule, daysBetween, fmtDate, getActivePlan, planStatus, WEEKDAYS, setPlanActive, todayISO, uid, WORKOUT_COLORS, workoutStats, WEEKDAYS_LONG } from '../model.js';
import { applyDraft, datesFromName, docxToText, parsePlanText } from '../importDocx.js';
import { Empty, Field, Icon, Modal, WeekdayPicker, go, useHashRoute } from '../components/ui.jsx';
import { planStats, useStartWorkout } from './Today.jsx';

const SUGGEST = { 1: [[1]], 2: [[1], [4]], 3: [[1], [3], [5]], 4: [[1], [2], [4], [5]], 5: [[1], [2], [3], [4], [5]], 6: [[1], [2], [3], [4], [5], [6]] };

function ImportModal({ onClose }) {
  const { data, update } = useData();
  const [draft, setDraft] = useState(null);
  const [opts, setOpts] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [paste, setPaste] = useState('');

  const load = (text, fileName = '') => {
    const d = parsePlanText(text, data);
    if (!d.workouts.length) {
      setErr('Não encontrei exercícios. O formato esperado é uma linha por exercício, ex.: "A. Mobilidade – Gato/camelo – 1x6".');
      return;
    }
    const dates = datesFromName(fileName);
    const today = todayISO();
    const n = d.workouts.length;
    setDraft(d);
    setOpts({
      name: fileName ? fileName.replace(/\.docx?$/i, '').replace(/^[0-9a-f]{8}-/, '').replace(/[_]+/g, ' ').trim() : 'Nova planilha',
      trackFrom: today,
      start: dates.start || today,
      end: dates.end || addDays(today, 41),
      mode: 'fixed',
      rotationDays: [1, 3, 5],
      weekdays: SUGGEST[n] || d.workouts.map((_, i) => [(i % 6) + 1])
    });
    setErr('');
  };

  const onFile = async (f) => {
    if (!f) return;
    setBusy(true);
    setErr('');
    try {
      load(await docxToText(f), f.name);
    } catch (e) {
      setErr('Não foi possível ler o arquivo: ' + e.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = () => {
    let planId;
    update((d) => {
      planId = applyDraft(d, draft, opts).id;
    });
    onClose();
    go('#/planilha/' + planId);
  };

  return (
    <Modal
      title="Importar planilha"
      onClose={onClose}
      wide
      footer={draft && (
        <>
          <button className="btn ghost" onClick={() => setDraft(null)}>Voltar</button>
          <button className="btn" onClick={confirmImport} disabled={!opts.name || !opts.start || !opts.end}>Criar planilha</button>
        </>
      )}
    >
      {!draft && (
        <>
          <label className="drop">
            <Icon name="upload" size={30} />
            <b>{busy ? 'Lendo arquivo…' : 'Escolha o arquivo do Word (.docx)'}</b>
            <span className="sub">Cada linha: letra do bloco, tipo, exercício e séries × repetições. Ex.: “E. Força MMII – Step-up – 4x6-8”</span>
            <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => onFile(e.target.files[0])} hidden />
          </label>
          <details style={{ marginTop: 12 }}>
            <summary className="sub">Ou cole o texto da planilha</summary>
            <textarea rows={8} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Treino 1 – FORÇA\nA. Mobilidade – Gato/camelo – 1x6\n…'} />
            <button className="btn sm" style={{ marginTop: 8 }} onClick={() => load(paste)} disabled={!paste.trim()}>Ler texto</button>
          </details>
          {err && <div className="note err">{err}</div>}
        </>
      )}
      {draft && (
        <div className="stack">
          <div className="grid2">
            <Field label="Nome da planilha" className="span2"><input value={opts.name} onChange={(e) => setOpts({ ...opts, name: e.target.value })} /></Field>
            <Field label="Data de início"><input type="date" value={opts.start} onChange={(e) => setOpts({ ...opts, start: e.target.value })} /></Field>
            <Field label="Data de fim"><input type="date" value={opts.end} onChange={(e) => setOpts({ ...opts, end: e.target.value })} /></Field>
          </div>
          <Field label="Como os treinos se distribuem na semana?">
            <div className="seg">
              <button className={opts.mode === 'fixed' ? 'on' : ''} onClick={() => setOpts({ ...opts, mode: 'fixed' })}>Dias fixos</button>
              <button className={opts.mode === 'rotation' ? 'on' : ''} onClick={() => setOpts({ ...opts, mode: 'rotation' })}>Rodízio (A→B→C…)</button>
            </div>
          </Field>
          <Field label="Contar faltas a partir de" hint="Dias anteriores sem registro não contam como falta (útil ao importar uma planilha já em andamento).">
            <input type="date" value={opts.trackFrom || ''} onChange={(e) => setOpts({ ...opts, trackFrom: e.target.value })} />
          </Field>
          {opts.mode === 'rotation' && (
            <Field label="Dias em que você treina" hint="No rodízio, se faltar um dia, o próximo treino continua sendo o mesmo.">
              <WeekdayPicker value={opts.rotationDays} onChange={(v) => setOpts({ ...opts, rotationDays: v })} />
            </Field>
          )}
          <div className="stack">
            {draft.workouts.map((w, i) => {
              const blocks = [...new Set(w.items.map((x) => x.letter))];
              return (
                <div key={i} className="card imp-w" style={{ '--w': WORKOUT_COLORS[i % WORKOUT_COLORS.length] }}>
                  <div className="row between wrap gap8">
                    <div>
                      <b>{w.name}</b>{w.subtitle && <span className="mut"> — {w.subtitle}</span>}
                      <div className="sub">{w.items.length} exercícios em {blocks.length} blocos ({blocks.join(', ')})</div>
                    </div>
                    {opts.mode === 'fixed' && (
                      <WeekdayPicker value={opts.weekdays[i] || []} onChange={(v) => {
                      const ws = [...opts.weekdays];
                      ws[i] = v;
                      setOpts({ ...opts, weekdays: ws });
                    }} />
                    )}
                  </div>
                  {opts.mode === 'fixed' && (
                    <div className="sub" style={{ marginTop: 4 }}>
                      {(opts.weekdays[i] || []).length ? (opts.weekdays[i] || []).map((d) => WEEKDAYS_LONG[d]).join(', ') : 'Escolha o(s) dia(s) da semana'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {draft.newTypes.length > 0 && <div className="note">Novos tipos de exercício serão criados: <b>{draft.newTypes.map((t) => t.name).join(', ')}</b>. Você pode mudar cores e nomes em Ajustes.</div>}
          {draft.warnings.map((w, i) => <div key={i} className="note warn">{w}</div>)}
          <div className="note">Blocos com 2 exercícios viram <b>biset</b>, 3 viram <b>triset</b> e 4 ou mais viram <b>circuito</b>. Tudo pode ser ajustado depois no editor.</div>
        </div>
      )}
    </Modal>
  );
}

export function clonePlan(p, start) {
  const dur = daysBetween(p.start, p.end);
  const c = structuredClone(p);
  c.id = uid();
  c.name = p.name + ' (cópia)';
  c.start = start;
  c.end = addDays(start, dur);
  for (const w of c.workouts) {
    w.id = uid();
    for (const b of w.blocks) {
      b.id = uid();
      for (const it of b.items) it.id = uid();
    }
  }
  return c;
}

const daysLabel = (p) => {
  const set = new Set(p.mode === 'rotation' ? p.rotationDays || [] : p.workouts.flatMap((w) => w.weekdays || []));
  if (set.size === 7) return 'todos os dias';
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => set.has(d)).map((d) => WEEKDAYS[d]).join(', ');
};

function PlanActions({ p, active, done }) {
  const { update } = useData();
  return (
    <div className="row gap6 wrap">
      <a className="btn sm ghost" href={'#/planilha/' + p.id}><Icon name="edit" size={15} /> Editar</a>
      {active ? (
        <button className="btn sm ghost" onClick={() => update((d) => setPlanActive(d, p.id, false))}>Desativar</button>
      ) : (
        <button className="btn sm ghost" onClick={() => update((d) => setPlanActive(d, p.id, true))}>Tornar ativa</button>
      )}
      <button className="btn sm ghost" title="Duplicar para o próximo bloco" onClick={() => {
        const c = clonePlan(p, addDays(p.end, 1));
        update((d) => d.plans.push(c));
        go('#/planilha/' + c.id);
      }}><Icon name="copy" size={15} /> Duplicar</button>
      <button className="btn sm ghost danger" title="Excluir" onClick={() => {
        if (!confirm(`Excluir a planilha "${p.name}" e seus ${done} registros de treino?`)) return;
        update((d) => {
          d.plans = d.plans.filter((x) => x.id !== p.id);
          d.sessions = d.sessions.filter((s) => s.planId !== p.id);
          if (d.activePlanId === p.id) d.activePlanId = null;
        });
      }}><Icon name="trash" size={15} /></button>
    </div>
  );
}

function ActivePlan({ plan }) {
  const { data } = useData();
  const today = todayISO();
  const start = useStartWorkout();
  const sched = useMemo(() => buildSchedule(plan, data.sessions, today), [plan, data.sessions, today]);
  const st = planStats(plan, sched, data.sessions, today);
  const done = data.sessions.filter((s) => s.planId === plan.id && s.status === 'done').length;
  const nextOf = (wid) => {
    for (const k of [...sched.keys()].filter((k) => k >= today).sort()) {
      const e = sched.get(k).find((x) => x.workoutId === wid && (x.status === 'planned' || x.status === 'today'));
      if (e) return k;
    }
    return null;
  };
  return (
    <div className="card pact">
      <div className="row between gap8">
        <h2 style={{ margin: 0, fontSize: 19 }}>{plan.name}</h2>
        <span className="tag" style={{ '--c': 'var(--ac)' }}>● ATIVA</span>
      </div>
      <div className="sub" style={{ marginTop: 4 }}>
        {fmtDate(plan.start, { year: true })} → {fmtDate(plan.end, { year: true })} · {plan.mode === 'rotation' ? 'Rodízio' : 'Dias fixos'}{daysLabel(plan) ? ` · ${daysLabel(plan)}` : ''}
      </div>
      {planStatus(plan, today) === 'futura' ? (
        <div className="note" style={{ marginTop: 10 }}>Começa em {daysBetween(today, plan.start)} dias.</div>
      ) : (
        <>
          <div className="row gap8" style={{ marginTop: 10 }}>
            <div className="bar grow" style={{ margin: 0 }}><div style={{ width: st.pct + '%' }} /></div>
            <b style={{ fontSize: 12 }}>Sem {st.week}/{st.weeks}</b>
          </div>
          <div className="row between sub" style={{ marginTop: 6 }}>
            <span>{st.done} de {st.planned} treinos feitos</span>
            <span>{st.planned ? Math.round((st.done / st.planned) * 100) : 100}% de aderência</span>
          </div>
        </>
      )}
      <div className="pw-list">
        {plan.workouts.map((w) => {
          const nx = nextOf(w.id);
          const isToday = nx === today;
          return (
            <div key={w.id} className="pw">
              <a className="pw-l" href={'#/planilha/' + plan.id} style={{ background: w.color }}>{w.name.replace(/^treino\s*/i, '').slice(0, 2) || w.name[0]}</a>
              <a className="pw-t" href={'#/planilha/' + plan.id}>
                <b>{w.name}{w.subtitle ? <span className="mut"> · {w.subtitle}</span> : null}</b>
                <small className="mut">{workoutStats(w).ex} exercício{workoutStats(w).ex === 1 ? '' : 's'}{nx ? ` · ${isToday ? 'hoje' : fmtDate(nx, { long: true }).split(',')[0].slice(0, 3).toLowerCase() + ', ' + fmtDate(nx)}` : ''}</small>
              </a>
              {isToday ? <span className="tag" style={{ '--c': 'var(--ac)' }}>HOJE</span> : null}
              <button className="btn xs ghost" title="Fazer agora" onClick={() => start(plan, w, today)} disabled={!workoutStats(w).ex}><Icon name="play" size={12} fill="currentColor" stroke={0} /></button>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 12 }}><PlanActions p={plan} active done={done} /></div>
    </div>
  );
}

export default function Plans() {
  const { data, update } = useData();
  const route = useHashRoute();
  const active = getActivePlan(data);
  const today = todayISO();

  const createBlank = () => {
    const p = {
      id: uid(),
      name: 'Nova planilha',
      start: today,
      end: addDays(today, 41),
      mode: 'fixed',
      rotationDays: [1, 3, 5],
      notes: '',
      workouts: [{ id: uid(), name: 'Treino A', subtitle: '', color: WORKOUT_COLORS[0], weekdays: [1], blocks: [] }]
    };
    update((d) => {
      d.plans.push(p);
      d.activePlanId = p.id;
    });
    go('#/planilha/' + p.id);
  };

  const action = route.page === 'planilhas' ? route.id : route.sub;
  if (action === 'nova') {
    setTimeout(createBlank, 0);
    return null;
  }

  const others = data.plans.filter((p) => p.id !== active?.id).sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  return (
    <>
      <div className="row gap8 wrap">
        <button className="btn" onClick={createBlank}><Icon name="plus" size={18} /> Nova planilha</button>
        <a className="btn ghost" href="#/treinos/planilhas/importar"><Icon name="upload" size={18} /> Importar do Word</a>
      </div>
      {!data.plans.length && <Empty title="Nenhuma planilha" icon="list"><p>Cadastre sua planilha com data de início e fim, ou importe o arquivo do Word.</p></Empty>}
      {active && (
        <>
          <div className="kl">Ativa</div>
          <ActivePlan plan={active} />
        </>
      )}
      {others.length > 0 && (
        <>
          <div className="kl" style={{ marginTop: 4 }}>Próximas e anteriores</div>
          <div className="plist">
            {others.map((p) => {
              const status = planStatus(p, today);
              const done = data.sessions.filter((s) => s.planId === p.id && s.status === 'done').length;
              const label = p.inactive && status === 'ativa' ? 'desativada' : status === 'futura' ? 'agendada' : status === 'encerrada' ? 'encerrada' : 'no período';
              return (
                <details key={p.id} className="card pcard">
                  <summary className="row gap8">
                    <i className="cdot" style={{ background: status === 'futura' ? 'var(--mut)' : 'var(--line)' }} />
                    <div className="grow" style={{ minWidth: 0 }}>
                      <b className={status === 'encerrada' ? 'mut' : ''}>{p.name}</b>
                      <div className="sub">{fmtDate(p.start, { year: true })} → {fmtDate(p.end, { year: true })} · {label} · {done} treinos</div>
                    </div>
                    <Icon name="chevdown" size={18} />
                  </summary>
                  <div className="row gap6 wrap" style={{ margin: '10px 0' }}>
                    {p.workouts.map((w) => (
                      <span key={w.id} className="tag neutral"><i className="cdot" style={{ background: w.color }} /> {w.name} · {workoutStats(w).ex} ex.</span>
                    ))}
                  </div>
                  <PlanActions p={p} active={false} done={done} />
                </details>
              );
            })}
          </div>
        </>
      )}
      {action === 'importar' && <ImportModal onClose={() => go('#/treinos/planilhas')} />}
    </>
  );
}
