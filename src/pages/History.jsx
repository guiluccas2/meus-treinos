import { useMemo, useState } from 'react';
import { useData } from '../store.jsx';
import { activityName, findWorkout, fmtDist, fmtDur, MONTHS, paceOf, parseISO, sessionVolume, sportOf, STRENGTH, trainingEvents, WEEKDAYS } from '../model.js';
import { Empty, Icon, go, useHashRoute } from '../components/ui.jsx';
import CalendarPage from './CalendarPage.jsx';

export function EventRow({ e }) {
  const { data } = useData();
  const d = parseISO(e.date);
  if (e.kind === 'session') {
    const s = e.ref;
    const { plan, workout } = findWorkout(data, s);
    return (
      <a className="li" href={'#/treino/' + s.id + '/resumo'}>
        <span className="ico" style={{ '--c': workout?.color || STRENGTH.color }}>{STRENGTH.icon}</span>
        <span className="grow" style={{ minWidth: 0 }}>
          <b className="ellipsis" style={{ display: 'block' }}>{workout?.name || 'Treino'}{workout?.subtitle ? <span className="mut"> · {workout.subtitle}</span> : null}</b>
          <small className="mut">{WEEKDAYS[d.getDay()]} {d.getDate()} · {plan ? plan.name : 'avulso'} · {fmtDur(e.min * 60)} · {sessionVolume(s).toLocaleString('pt-BR')} kg</small>
        </span>
        <span className="load">{e.load}<small>UA</small></span>
      </a>
    );
  }
  const a = e.ref;
  const sp = sportOf(a.sport);
  const p = paceOf(a);
  return (
    <a className="li" href={'#/atividade/' + a.id}>
      <span className="ico" style={{ '--c': sp.color }}>{sp.icon}</span>
      <span className="grow" style={{ minWidth: 0 }}>
        <b className="ellipsis" style={{ display: 'block' }}>{activityName(a)}{a.kind ? <span className="mut"> · {a.kind}</span> : null}</b>
        <small className="mut">{WEEKDAYS[d.getDay()]} {d.getDate()} · {[fmtDur(a.duration), fmtDist(a), p && `${p.v} ${p.u}`, a.hr && `${a.hr} bpm`].filter(Boolean).join(' · ')}</small>
      </span>
      <span className="load">{e.load}<small>UA</small></span>
    </a>
  );
}

export default function History() {
  const { data } = useData();
  const route = useHashRoute();
  const tab = route.id === 'calendario' ? 'cal' : 'list';
  const [f, setF] = useState('');
  const events = useMemo(() => trainingEvents(data), [data]);
  const open = data.sessions.filter((s) => s.status !== 'done');
  const sports = [...new Set(events.map((e) => e.sport))];
  const shown = events.filter((e) => !f || e.sport === f);
  const groups = [];
  for (const e of shown) {
    const k = e.date.slice(0, 7);
    if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, items: [] });
    groups[groups.length - 1].items.push(e);
  }
  const meta = (id) => (id === 'musculacao' ? STRENGTH : sportOf(id));

  return (
    <div className="page">
      <div className="row between gap8 wrap">
        <h1>Histórico</h1>
        <a className="btn sm" href="#/atividade/nova/corrida"><Icon name="plus" size={16} /> Atividade</a>
      </div>
      <div className="seg big">
        <button className={tab === 'list' ? 'on' : ''} onClick={() => go('#/historico')}>Lista</button>
        <button className={tab === 'cal' ? 'on' : ''} onClick={() => go('#/historico/calendario')}>Calendário</button>
      </div>
      {tab === 'cal' ? (
        <CalendarPage embedded />
      ) : (
        <>
          {open.length > 0 && (
            <div className="card" style={{ padding: '4px 14px' }}>
              {open.map((s) => (
                <a key={s.id} className="li" href={'#/treino/' + s.id}>
                  <span className="ico" style={{ '--c': 'var(--warn)' }}>⏱</span>
                  <span className="grow"><b>{findWorkout(data, s).workout?.name || 'Treino'}</b><small className="mut">em andamento · {s.date.split('-').reverse().join('/')}</small></span>
                  <Icon name="next" size={16} />
                </a>
              ))}
            </div>
          )}
          {sports.length > 1 && (
            <div className="chips-row">
              <button className={'chip' + (!f ? ' on' : '')} onClick={() => setF('')}>Todos</button>
              {sports.map((x) => <button key={x} className={'chip' + (f === x ? ' on' : '')} style={{ '--c': meta(x).color }} onClick={() => setF(f === x ? '' : x)}>{meta(x).icon} {meta(x).name}</button>)}
            </div>
          )}
          {!events.length && <Empty title="Nada registrado ainda" icon="cal"><p>Treinos concluídos e atividades (corrida, bike, natação…) aparecem aqui.</p></Empty>}
          {groups.map((g) => {
            const d = parseISO(g.k + '-01');
            return (
              <div key={g.k}>
                <div className="row between" style={{ margin: '4px 2px 6px' }}>
                  <span className="kl" style={{ textTransform: 'capitalize' }}>{MONTHS[d.getMonth()]} {d.getFullYear()}</span>
                  <span className="sub">{g.items.length} {g.items.length === 1 ? 'sessão' : 'sessões'} · {g.items.reduce((a, e) => a + e.load, 0).toLocaleString('pt-BR')} UA</span>
                </div>
                <div className="card" style={{ padding: '2px 14px' }}>
                  {g.items.map((e) => <EventRow key={e.kind + e.id} e={e} />)}
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
