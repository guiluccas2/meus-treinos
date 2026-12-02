import { useMemo, useState } from 'react';
import { useData } from '../store.jsx';
import {
  activityName, addDays, buildSchedule, daysBetween, findWorkout, fmtDate, fmtDist, fmtDur, formatLabel, getActivePlan, newSession,
  nextRotationWorkout, planStatus, sessionVolume, sportOf, SPORTS, startOfWeek, todayISO, trainingEvents, weekday, weekTotals, workoutAny,
  workoutStats, WEEKDAYS, parseISO
} from '../model.js';
import { Icon, Modal, go } from '../components/ui.jsx';
import { unlockAudio } from '../alerts.js';

export function planStats(plan, sched, sessions, today) {
  let planned = 0, done = 0;
  for (const [iso, es] of sched) {
    if (iso > today) continue;
    for (const e of es) {
      if (e.extra) continue;
      if (e.status === 'today' || e.status === 'unlogged') continue;
      planned++;
      if (e.status === 'done') done++;
    }
  }
  // sequência: treinos previstos concluídos seguidos, do mais recente para trás
  let streak = 0;
  const days = [...sched.keys()].filter((d) => d <= today).sort().reverse();
  outer: for (const d of days)
    for (const e of sched.get(d)) {
      if (e.status === 'today' || e.extra) continue;
      if (e.status === 'unlogged') break outer;
      if (e.status === 'done') streak++;
      else break outer;
    }
  const ws = startOfWeek(today);
  const vol = sessions.filter((s) => s.date >= ws && s.date <= today).reduce((a, s) => a + sessionVolume(s), 0);
  const totalDays = daysBetween(plan.start, plan.end) + 1;
  const elapsed = Math.min(totalDays, Math.max(0, daysBetween(plan.start, today) + 1));
  return {
    planned, done, streak, vol,
    pct: totalDays > 0 ? Math.round((elapsed / totalDays) * 100) : 0,
    week: Math.min(Math.ceil(totalDays / 7), Math.max(1, Math.floor(daysBetween(plan.start, today) / 7) + 1)),
    weeks: Math.ceil(totalDays / 7),
    left: Math.max(0, daysBetween(today, plan.end))
  };
}

export function useStartWorkout() {
  const { update } = useData();
  return (plan, workout, date) => {
    const s = newSession(plan, workout, date);
    // treino de hoje: o relógio já começa ao tocar em Iniciar
    if (date === todayISO()) {
      s.startedAt = new Date().toISOString();
      unlockAudio();
    }
    update((d) => d.sessions.push(s));
    go('#/treino/' + s.id);
  };
}

// estimativa de duração: última vez que fez o treino, ou ~2,3 min por série
export function estMinutes(data, w) {
  const last = data.sessions.filter((s) => s.workoutId === w.id && s.status === 'done' && s.duration).sort((a, b) => b.date.localeCompare(a.date))[0];
  return last ? Math.round(last.duration / 60) : Math.round(workoutStats(w).sets * 2.3);
}
export const lastDone = (data, w) => data.sessions.filter((s) => s.workoutId === w.id && s.status === 'done').sort((a, b) => (b.date + (b.startedAt || '')).localeCompare(a.date + (a.startedAt || '')))[0];

function AvulsoPicker({ onClose, date }) {
  const { data } = useData();
  const start = useStartWorkout();
  const list = data.workouts || [];
  return (
    <Modal title="Treino avulso" onClose={onClose}>
      {!list.length && <p className="sub">Nenhum treino avulso cadastrado ainda.</p>}
      <div className="stack" style={{ gap: 8 }}>
        {list.map((w) => (
          <button key={w.id} className="pick" onClick={() => start(null, w, date)} disabled={!workoutStats(w).ex}>
            <i className="cdot" style={{ background: w.color }} />
            <span className="grow"><b>{w.name}</b><small className="mut">{[formatLabel(w), `${workoutStats(w).ex} exercícios`].filter(Boolean).join(' · ')}</small></span>
            <Icon name="play" size={14} fill="currentColor" stroke={0} />
          </button>
        ))}
      </div>
      <div className="row gap8 wrap" style={{ marginTop: 14 }}>
        <a className="btn ghost sm" href="#/treinos/avulsos" onClick={onClose}><Icon name="plus" size={15} /> Criar / editar avulsos</a>
        <a className="btn ghost sm" href="#/treinos/avulsos/modelos" onClick={onClose}><Icon name="fire" size={15} /> Modelos e benchmarks</a>
      </div>
    </Modal>
  );
}

function WorkoutHero({ plan, w, date, st, entry }) {
  const { data } = useData();
  const start = useStartWorkout();
  const today = todayISO();
  const stt = workoutStats(w);
  const names = w.blocks.flatMap((b) => b.items.map((it) => data.exercises.find((e) => e.id === it.exerciseId)?.name)).filter(Boolean);
  const last = lastDone(data, w);
  const session = entry?.sessionId && data.sessions.find((x) => x.id === entry.sessionId);
  return (
    <div className="card hero" style={{ '--w': w.color }}>
      <div className="row gap8 between">
        {plan ? <span className="tag" style={{ '--c': 'var(--ac)' }}>{plan.name.toUpperCase()}</span> : <span className="tag neutral">AVULSO</span>}
        {st && <span className="sub">Semana {st.week} de {st.weeks}</span>}
      </div>
      <div className="hero-t">{w.name}{w.subtitle ? <span className="mut"> · {w.subtitle}</span> : null}</div>
      <div className="sub" style={{ fontSize: 14 }}>{stt.ex} exercícios · {stt.sets} séries · ~{estMinutes(data, w)} min</div>
      {names.length > 0 && <div className="sub hero-ex">{names.slice(0, 5).join(' · ')}{names.length > 5 ? ` · +${names.length - 5}` : ''}</div>}
      {entry?.status === 'done' && session ? (
        <>
          <div className="note ok" style={{ marginTop: 12 }}>✓ Concluído{session.duration ? ` em ${fmtDur(session.duration)}` : ''} · {sessionVolume(session).toLocaleString('pt-BR')} kg de volume</div>
          <a className="btn ghost block" style={{ marginTop: 10 }} href={'#/treino/' + session.id + '/resumo'}>Ver resumo</a>
        </>
      ) : session ? (
        <a className="btn lg block" style={{ marginTop: 14 }} href={'#/treino/' + session.id}><Icon name="play" size={18} fill="currentColor" stroke={0} /> Continuar treino</a>
      ) : (
        <button className="btn lg block" style={{ marginTop: 14 }} disabled={!stt.ex} onClick={() => start(plan, w, date <= today ? date : today)}>
          <Icon name="play" size={18} fill="currentColor" stroke={0} /> {date < today ? 'Registrar treino' : date > today ? 'Fazer hoje' : 'Iniciar treino'}
        </button>
      )}
      {entry?.status === 'missed' && <div className="sub" style={{ textAlign: 'center', marginTop: 6, color: 'var(--bad)' }}>✕ Não realizado</div>}
      {last && entry?.status !== 'done' && (
        <div className="sub" style={{ textAlign: 'center', marginTop: 8 }}>
          Última vez: {fmtDate(last.date)}{last.duration ? ` · ${Math.round(last.duration / 60)} min` : ''} · {sessionVolume(last).toLocaleString('pt-BR')} kg de volume
        </div>
      )}
    </div>
  );
}

export default function Today() {
  const { data } = useData();
  const today = todayISO();
  const plan = getActivePlan(data, today);
  const [sel, setSel] = useState(today);
  const [picker, setPicker] = useState(false);
  const start = useStartWorkout();
  const sched = useMemo(() => (plan ? buildSchedule(plan, data.sessions, today) : new Map()), [plan, data.sessions, today]);
  const events = useMemo(() => trainingEvents(data), [data]);
  const inProgress = data.sessions
    .filter((s) => s.status === 'in_progress')
    .sort((a, b) => (b.startedAt || b.createdAt || '').localeCompare(a.startedAt || a.createdAt || ''))[0];
  const wById = (id) => workoutAny(data, plan, id);
  const st = plan && planStatus(plan, today) === 'ativa' ? planStats(plan, sched, data.sessions, today) : null;

  const ws = startOfWeek(sel);
  const week = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const entries = (sched.get(sel) || []).filter((e) => !e.standalone);
  const dayActs = (data.activities || []).filter((a) => a.date === sel);
  const daySolo = data.sessions.filter((s) => !s.planId && s.date === sel);
  const nextUp = (() => {
    if (!plan) return null;
    const keys = [...sched.keys()].filter((k) => k > sel).sort();
    for (const k of keys) {
      const e = sched.get(k).find((x) => x.workoutId && (x.status === 'planned' || x.status === 'today'));
      if (e) return { date: k, workout: wById(e.workoutId) };
    }
    return null;
  })();
  const rotationNext = plan?.mode === 'rotation' ? wById(nextRotationWorkout(plan, data.sessions)) : null;
  const h = new Date().getHours();
  const hello = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const tw = weekTotals(events, startOfWeek(today), addDays(startOfWeek(today), 6));

  return (
    <div className="page today">
      <div>
        <div className="sub" style={{ fontSize: 14 }}>{fmtDate(today, { long: true })}</div>
        <h1>{hello}, bom treino!</h1>
      </div>

      {inProgress && (
        <button className="banner" onClick={() => go('#/treino/' + inProgress.id)}>
          <Icon name="timer" /> <span>{inProgress.startedAt ? 'Treino em andamento' : 'Treino aberto'}: <b>{findWorkout(data, inProgress).workout?.name || 'treino'}</b></span>
          <span className="btn sm">Continuar</span>
        </button>
      )}

      <div className="wk">
        {week.map((iso) => {
          const es = sched.get(iso) || [];
          const acts = (data.activities || []).filter((a) => a.date === iso);
          return (
            <button key={iso} className={'wkd' + (iso === sel ? ' on' : '') + (iso === today ? ' today' : '')} onClick={() => setSel(iso)}>
              <span>{WEEKDAYS[weekday(iso)]}</span>
              <b>{parseISO(iso).getDate()}</b>
              <span className="marks">
                {es.map((e, i) => <i key={'s' + i} className={e.status} style={{ background: e.status === 'done' || e.status === 'partial' ? (e.workoutId ? wById(e.workoutId)?.color : undefined) || 'var(--ac)' : undefined }} />)}
                {acts.map((a) => <i key={a.id} className="done" style={{ background: sportOf(a.sport).color }} />)}
              </span>
            </button>
          );
        })}
      </div>
      <div className="row between weeknav">
        <button className="btn xs ghost" onClick={() => setSel(addDays(sel, -7))}>‹ Semana anterior</button>
        {sel !== today && <button className="btn xs ghost" onClick={() => setSel(today)}>Hoje</button>}
        <button className="btn xs ghost" onClick={() => setSel(addDays(sel, 7))}>Próxima ›</button>
      </div>

      <div>
        <h2 className="sec">{sel === today ? 'Treino de hoje' : fmtDate(sel, { long: true })}</h2>
        {!plan && (
          <div className="card">
            <b>Nenhuma planilha ativa</b>
            <p className="sub">Cadastre sua planilha com data de início e fim, ou importe do Word. Enquanto isso, dá para fazer treinos avulsos e registrar corridas, bike e natação.</p>
            <div className="row gap8 wrap">
              <a className="btn" href="#/treinos/planilhas/nova"><Icon name="plus" size={18} /> Criar planilha</a>
              <a className="btn ghost" href="#/treinos/planilhas/importar"><Icon name="upload" size={18} /> Importar</a>
            </div>
          </div>
        )}
        <div className="stack">
          {entries.map((e, i) => {
            const w = e.workoutId ? wById(e.workoutId) : null;
            if (!w) return <div key={i} className="card rest"><b>Treino não realizado</b><p className="sub">Dia de treino do rodízio sem registro.</p></div>;
            return <WorkoutHero key={i} plan={plan} w={w} date={sel} st={sel === today ? st : null} entry={e} />;
          })}
          {plan && !entries.length && (
            <div className="card rest">
              <b>{sel < plan.start || sel > plan.end ? 'Fora do período da planilha' : 'Dia de descanso'}</b>
              {rotationNext && sel === today && <p className="sub">Próximo do rodízio: <b>{rotationNext.name}</b></p>}
              {nextUp && (
                <div className="row gap8 center wrap" style={{ marginTop: 10 }}>
                  <span className="sub">Próximo: <b style={{ color: 'var(--tx)' }}>{nextUp.workout.name}</b> · {fmtDate(nextUp.date, { long: true })}</span>
                  <button className="btn sm ghost" onClick={() => start(plan, nextUp.workout, sel <= today ? sel : today)}>Fazer {sel === today ? 'hoje' : 'agora'}</button>
                </div>
              )}
            </div>
          )}
          {(daySolo.length > 0 || dayActs.length > 0) && (
            <div className="card" style={{ padding: '4px 14px' }}>
              {daySolo.map((s) => (
                <a key={s.id} className="li" href={'#/treino/' + s.id + (s.status === 'done' ? '/resumo' : '')}>
                  <span className="ico" style={{ '--c': 'var(--ac)' }}>⚡</span>
                  <span className="grow"><b>{findWorkout(data, s).workout?.name || 'Treino avulso'}</b><small className="mut">{s.status === 'done' ? `avulso · ${s.duration ? fmtDur(s.duration) : ''}` : 'em andamento'}</small></span>
                  <Icon name="next" size={16} />
                </a>
              ))}
              {dayActs.map((a) => (
                <a key={a.id} className="li" href={'#/atividade/' + a.id}>
                  <span className="ico" style={{ '--c': sportOf(a.sport).color }}>{sportOf(a.sport).icon}</span>
                  <span className="grow"><b>{activityName(a)}{a.kind ? <span className="mut"> · {a.kind}</span> : null}</b><small className="mut">{[fmtDur(a.duration), fmtDist(a)].filter(Boolean).join(' · ')}</small></span>
                  <Icon name="next" size={16} />
                </a>
              ))}
            </div>
          )}
          {plan && plan.workouts.length > 1 && (
            <details className="card other">
              <summary>Fazer outro treino da planilha</summary>
              <div className="row gap8 wrap" style={{ marginTop: 10 }}>
                {plan.workouts.map((w) => (
                  <button key={w.id} className="btn ghost sm" onClick={() => start(plan, w, sel <= today ? sel : today)}>
                    <i className="cdot" style={{ background: w.color }} /> {w.name}
                  </button>
                ))}
              </div>
            </details>
          )}
        </div>
      </div>

      <div>
        <h2 className="sec">Registrar outra coisa</h2>
        <div className="tiles">
          <button className="tile" onClick={() => setPicker(true)}>
            <span className="ico" style={{ '--c': 'var(--ac)' }}>⚡</span>
            <span><b>Treino avulso</b><small className="mut">AMRAP, EMOM…</small></span>
          </button>
          {SPORTS.slice(0, 3).map((sp) => (
            <a key={sp.id} className="tile" href={`#/atividade/nova/${sp.id}${sel !== today && sel < today ? '-' + sel : ''}`}>
              <span className="ico" style={{ '--c': sp.color }}>{sp.icon}</span>
              <span><b>{sp.name}</b><small className="mut">{sp.id === 'corrida' ? 'km, pace, FC' : sp.id === 'bike' ? 'km, watts' : 'm, pace/100'}</small></span>
            </a>
          ))}
        </div>
        <a className="sub" href={`#/atividade/nova/outro${sel < today ? '-' + sel : ''}`} style={{ display: 'block', textAlign: 'center', marginTop: 8 }}>+ trilha, caminhada ou outra atividade</a>
      </div>

      <div>
        <h2 className="sec">Esta semana</h2>
        <div className="card wsum4">
          <div><b>{tw.count}</b><small>sessões</small></div>
          <div><b>{fmtDur(tw.min * 60)}</b><small>tempo</small></div>
          <div><b>{tw.load.toLocaleString('pt-BR')}</b><small>carga (UA)</small></div>
          <div><b>{tw.km.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</b><small>km</small></div>
        </div>
      </div>
      {picker && <AvulsoPicker onClose={() => setPicker(false)} date={sel <= today ? sel : today} />}
    </div>
  );
}
