import { useState } from 'react';
import { useData } from '../store.jsx';
import { blockLabel, getActivePlan, PERIOD_LABEL, planStatus, setPlanActive, uid, WORKOUT_COLORS, WEEKDAYS_LONG } from '../model.js';
import { Empty, Field, Icon, WeekdayPicker } from '../components/ui.jsx';
import WorkoutBody, { relabel } from '../components/WorkoutBody.jsx';

export default function PlanEditor({ id }) {
  const { data, update } = useData();
  const plan = data.plans.find((p) => p.id === id);
  const [wid, setWid] = useState(plan?.workouts[0]?.id);
  const [showPlan, setShowPlan] = useState(false);
  if (!plan) return <div className="page"><Empty title="Planilha não encontrada"><a className="btn" href="#/treinos/planilhas">Voltar</a></Empty></div>;
  const w = plan.workouts.find((x) => x.id === wid) || plan.workouts[0];
  const active = getActivePlan(data)?.id === plan.id;

  const muP = (fn) => update((d) => fn(d.plans.find((p) => p.id === id), d));
  const muW = (fn) => muP((p, d) => {
    const ww = p.workouts.find((x) => x.id === w.id);
    fn(ww, d, p);
    relabel(ww);
  });
  const addWorkout = () => {
    const nw = { id: uid(), name: 'Treino ' + blockLabel(plan.workouts.length), subtitle: '', color: WORKOUT_COLORS[plan.workouts.length % WORKOUT_COLORS.length], weekdays: [], blocks: [] };
    muP((p) => p.workouts.push(nw));
    setWid(nw.id);
  };

  return (
    <div className="page">
      <div className="ph">
        <div style={{ flex: 1, minWidth: 0 }}>
          <a className="sub backlink" href="#/treinos/planilhas">‹ Treinos</a>
          <input className="title-in" value={plan.name} onChange={(e) => muP((p) => (p.name = e.target.value))} aria-label="Nome da planilha" />
          <div className="sub">
            {plan.start?.split('-').reverse().join('/')} → {plan.end?.split('-').reverse().join('/')} · {plan.mode === 'rotation' ? 'Rodízio' : 'Dias fixos'} · {PERIOD_LABEL[planStatus(plan)]}
          </div>
        </div>
        <div className="row gap8 wrap">
          <button className="btn ghost" onClick={() => setShowPlan((s) => !s)}><Icon name="cal" size={18} /> Período e agenda</button>
          <label className={'btn ghost toggle' + (active ? ' on' : '')} title="A planilha ativa é a usada em Hoje e no Calendário">
            <input type="checkbox" checked={active} onChange={(e) => update((d) => setPlanActive(d, plan.id, e.target.checked))} /> Planilha ativa
          </label>
        </div>
      </div>

      {showPlan && (
        <div className="card stack">
          <div className="grid3">
            <Field label="Data de início"><input type="date" value={plan.start} onChange={(e) => muP((p) => (p.start = e.target.value))} /></Field>
            <Field label="Data de fim"><input type="date" value={plan.end} onChange={(e) => muP((p) => (p.end = e.target.value))} /></Field>
            <Field label="Distribuição">
              <div className="seg">
                <button className={plan.mode !== 'rotation' ? 'on' : ''} onClick={() => muP((p) => (p.mode = 'fixed'))}>Dias fixos</button>
                <button className={plan.mode === 'rotation' ? 'on' : ''} onClick={() => muP((p) => (p.mode = 'rotation'))}>Rodízio</button>
              </div>
            </Field>
          </div>
          <Field label="Contar faltas a partir de" hint="Dias anteriores sem registro aparecem como não registrados, sem contar como falta.">
            <input type="date" value={plan.trackFrom || ''} onChange={(e) => muP((p) => (p.trackFrom = e.target.value || null))} />
          </Field>
          {plan.mode === 'rotation' ? (
            <Field label="Dias de treino (rodízio)" hint="A sequência segue a ordem das abas abaixo e só avança quando você conclui um treino.">
              <WeekdayPicker value={plan.rotationDays || []} onChange={(v) => muP((p) => (p.rotationDays = v))} />
            </Field>
          ) : (
            <div className="stack">
              {plan.workouts.map((x) => (
                <div key={x.id} className="row between wrap gap8">
                  <span><i className="cdot" style={{ background: x.color }} /> <b>{x.name}</b> <span className="sub">{(x.weekdays || []).map((d) => WEEKDAYS_LONG[d]).join(', ') || 'sem dia definido'}</span></span>
                  <WeekdayPicker value={x.weekdays || []} onChange={(v) => muP((p) => (p.workouts.find((y) => y.id === x.id).weekdays = v))} />
                </div>
              ))}
            </div>
          )}
          <Field label="Observações da planilha"><textarea rows={2} value={plan.notes || ''} onChange={(e) => muP((p) => (p.notes = e.target.value))} /></Field>
        </div>
      )}

      <div className="tabs">
        {plan.workouts.map((x) => (
          <button key={x.id} className={'tab' + (x.id === w?.id ? ' on' : '')} onClick={() => setWid(x.id)} style={{ '--w': x.color }}>
            <i className="cdot" style={{ background: x.color }} /> {x.name}
            {plan.mode !== 'rotation' && x.weekdays?.length ? <small> · {x.weekdays.map((d) => WEEKDAYS_LONG[d].slice(0, 3)).join('/')}</small> : null}
          </button>
        ))}
        <button className="tab add" onClick={addWorkout}><Icon name="plus" size={16} /> Treino</button>
      </div>

      {!w ? (
        <Empty title="Sem treinos nesta planilha"><button className="btn" onClick={addWorkout}>Adicionar treino</button></Empty>
      ) : (
        <WorkoutBody
          key={w.id}
          w={w}
          muW={muW}
          weekdays={plan.mode !== 'rotation'}
          actions={
            <>
              <button className="btn xs ghost" onClick={() => muP((p) => {
                const i = p.workouts.findIndex((x) => x.id === w.id);
                if (i > 0) [p.workouts[i - 1], p.workouts[i]] = [p.workouts[i], p.workouts[i - 1]];
              })}>← Mover</button>
              <button className="btn xs ghost" onClick={() => muP((p) => {
                const i = p.workouts.findIndex((x) => x.id === w.id);
                if (i < p.workouts.length - 1) [p.workouts[i + 1], p.workouts[i]] = [p.workouts[i], p.workouts[i + 1]];
              })}>Mover →</button>
              <button className="btn xs ghost" onClick={() => {
                const c = structuredClone(w);
                c.id = uid();
                c.name = w.name + ' (cópia)';
                c.blocks.forEach((b) => { b.id = uid(); b.items.forEach((it) => (it.id = uid())); });
                muP((p) => p.workouts.push(c));
                setWid(c.id);
              }}><Icon name="copy" size={14} /> Duplicar</button>
              <button className="btn xs ghost danger" onClick={() => {
                if (!confirm(`Excluir "${w.name}"?`)) return;
                muP((p) => (p.workouts = p.workouts.filter((x) => x.id !== w.id)));
                setWid(plan.workouts.find((x) => x.id !== w.id)?.id);
              }}><Icon name="trash" size={14} /> Excluir</button>
            </>
          }
        />
      )}
    </div>
  );
}
