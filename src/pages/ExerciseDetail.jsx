import { useState } from 'react';
import { useData } from '../store.jsx';
import { bestE1rm, exerciseHistory, fmtDate, toNum } from '../model.js';
import { Empty, ExerciseMedia, Icon, TypeTags, hasMedia } from '../components/ui.jsx';
import { LineChart } from './Progress.jsx';
import { usageOf } from './Library.jsx';

export default function ExerciseDetail({ id }) {
  const { data } = useData();
  const [metric, setMetric] = useState('e1rm');
  const [media, setMedia] = useState(false);
  const ex = data.exercises.find((e) => e.id === id);
  if (!ex) return <div className="page"><Empty title="Exercício não encontrado"><a className="btn" href="#/treinos/exercicios">Voltar</a></Empty></div>;
  const h = exerciseHistory(data, id);
  const uses = usageOf(data, id);
  const e1 = h.map((x) => bestE1rm(x.sets));
  const best1 = Math.round(Math.max(0, ...e1));
  let heavy = null;
  for (const x of h) for (const s of x.sets) if (!heavy || toNum(s.kg) > toNum(heavy.kg) || (toNum(s.kg) === toNum(heavy.kg) && toNum(s.reps) > toNum(heavy.reps))) heavy = s;
  const bestVol = Math.round(Math.max(0, ...h.map((x) => x.volume)));
  const ses = (sid) => data.sessions.find((s) => s.id === sid);
  const wName = (sid) => {
    const s = ses(sid);
    if (!s) return '';
    const p = s.planId && data.plans.find((x) => x.id === s.planId);
    const w = (p ? p.workouts : data.workouts || []).find((x) => x.id === s.workoutId);
    return w?.name || '';
  };
  const pts = h.map((x, i) => ({ date: x.date, y: metric === 'e1rm' ? Math.round(e1[i]) : metric === 'best' ? x.best : metric === 'volume' ? Math.round(x.volume) : x.maxReps })).filter((p) => p.y > 0);

  return (
    <div className="page">
      <div className="row between">
        <a className="lnk" href="#/treinos/exercicios">‹ Exercícios</a>
        <a className="lnk" href={'#/exercicio/' + id + '/editar'}>Editar</a>
      </div>
      <div>
        <h1>{ex.name}</h1>
        <div className="row gap6 wrap" style={{ marginTop: 8 }}>
          <TypeTags ids={ex.typeIds} />
          {ex.region && <span className="tag neutral">{ex.region}</span>}
        </div>
      </div>
      <div className="kpis">
        <div className="card kpi"><div className="kl">1RM estimado</div><div className="kv">{best1 || '—'} {best1 ? <small>kg</small> : null}</div></div>
        <div className="card kpi"><div className="kl">Maior carga</div><div className="kv sm">{heavy && toNum(heavy.kg) ? `${heavy.kg} kg × ${heavy.reps}` : '—'}</div></div>
        <div className="card kpi"><div className="kl">Melhor volume</div><div className="kv sm">{bestVol ? bestVol.toLocaleString('pt-BR') + ' kg' : '—'}</div></div>
        <div className="card kpi"><div className="kl">Sessões</div><div className="kv">{h.length}</div></div>
      </div>
      {pts.length > 0 && (
        <div className="card">
          <div className="seg sm" style={{ marginBottom: 8 }}>
            <button className={metric === 'e1rm' ? 'on' : ''} onClick={() => setMetric('e1rm')}>1RM est.</button>
            <button className={metric === 'best' ? 'on' : ''} onClick={() => setMetric('best')}>Maior carga</button>
            <button className={metric === 'volume' ? 'on' : ''} onClick={() => setMetric('volume')}>Volume</button>
            <button className={metric === 'reps' ? 'on' : ''} onClick={() => setMetric('reps')}>Reps</button>
          </div>
          <LineChart points={pts} unit={metric === 'reps' ? '' : 'kg'} height={180} />
        </div>
      )}
      <div>
        <h2 className="sec">Histórico</h2>
        {!h.length && <div className="card rest">Ainda sem séries registradas.</div>}
        {h.length > 0 && (
          <div className="card" style={{ padding: '2px 14px' }}>
            {[...h].reverse().map((x) => (
              <a key={x.sessionId} className="li" href={'#/treino/' + x.sessionId + '/resumo'}>
                <span style={{ minWidth: 64 }}><b>{fmtDate(x.date)}</b><small className="mut" style={{ display: 'block' }}>{wName(x.sessionId)}</small></span>
                <span className="grow mut" style={{ textAlign: 'right', fontSize: 13 }}>{x.sets.map((s) => `${s.kg || 0}×${s.reps || 0}`).join(' · ')}</span>
              </a>
            ))}
          </div>
        )}
      </div>
      {ex.notes && (
        <div className="card"><div className="kl">Dicas de execução</div><p className="cues">{ex.notes}</p></div>
      )}
      {hasMedia(ex) && (
        <div className="card">
          {media ? <ExerciseMedia exercise={ex} /> : <button className="btn ghost block" onClick={() => setMedia(true)}><Icon name="video" size={16} /> Ver vídeo / animação</button>}
        </div>
      )}
      {uses.length > 0 && (
        <div className="sub">Usado em: {[...new Set(uses.map((u) => (u.plan ? `${u.plan.name} · ${u.workout.name}` : u.workout.name)))].join(' · ')}</div>
      )}
    </div>
  );
}
