import { useMemo, useState } from 'react';
import { useData } from '../store.jsx';
import {
  activityName, acwr, addDays, bestE1rm, daysBetween, DEFAULT_RPE, exerciseHistory, fmtDate, fmtDist, fmtDur, fmtTime, getActivePlan, paceOf,
  SPORTS, startOfWeek, STRENGTH, todayISO, trainingEvents, weekTotals
} from '../model.js';
import { Empty, Icon } from '../components/ui.jsx';

export function LineChart({ points, unit, height = 200 }) {
  const [hover, setHover] = useState(null);
  if (points.length < 1) return null;
  const W = 600, H = height, pl = 40, pr = 12, pt = 14, pb = 26;
  const ys = points.map((p) => p.y);
  let min = Math.min(...ys), max = Math.max(...ys);
  if (min === max) { min = Math.max(0, min - 5); max = max + 5; }
  const span = max - min;
  min = Math.max(0, min - span * 0.1);
  max = max + span * 0.1;
  const x = (i) => pl + (points.length === 1 ? (W - pl - pr) / 2 : (i / (points.length - 1)) * (W - pl - pr));
  const y = (v) => pt + (1 - (v - min) / (max - min)) * (H - pt - pb);
  const ticks = [min, (min + max) / 2, max];
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.y)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" onMouseLeave={() => setHover(null)}>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} className="grid" />
          <text x={pl - 6} y={y(t) + 4} textAnchor="end" className="axis">{Math.round(t)}</text>
        </g>
      ))}
      <path d={`${d} L${x(points.length - 1)},${H - pb} L${x(0)},${H - pb} Z`} className="area" />
      <path d={d} className="line" />
      {points.map((p, i) => (
        <g key={i} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
          <circle cx={x(i)} cy={y(p.y)} r={hover === i ? 6 : 4} className="pt" />
          <rect x={x(i) - 12} y={pt} width={24} height={H - pt - pb} fill="transparent" />
        </g>
      ))}
      {[0, points.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
        <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 && points.length > 1 ? 'start' : 'end'} className="axis">{fmtDate(points[i].date)}</text>
      ))}
      {hover != null && (
        <g>
          <rect x={Math.min(W - 130, Math.max(pl, x(hover) - 60))} y={2} width={120} height={22} rx={6} className="tip" />
          <text x={Math.min(W - 130, Math.max(pl, x(hover) - 60)) + 60} y={17} textAnchor="middle" className="tip-t">
            {fmtDate(points[hover].date)} · {points[hover].y.toLocaleString('pt-BR')} {unit}
          </text>
        </g>
      )}
    </svg>
  );
}

const RANGES = [['4', '4 sem'], ['8', '8 sem'], ['plan', 'Planilha'], ['52', 'Ano']];

function StackedLoad({ weeks, series }) {
  const W = 600, H = 190, pb = 24, pt = 18;
  const max = Math.max(1, ...weeks.map((w) => series.reduce((a, s) => a + (w.by[s.id] || 0), 0)));
  const step = W / weeks.length;
  const bw = Math.min(46, step * 0.66);
  const every = Math.ceil(weeks.length / 8);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Carga semanal por modalidade">
      {weeks.map((w, i) => {
        const cx = (i + 0.5) * step;
        let y = H - pb;
        const tot = series.reduce((a, s) => a + (w.by[s.id] || 0), 0);
        return (
          <g key={w.start} opacity={w.cur ? 0.6 : 1}>
            <title>{`${w.label}: ${tot} UA`}</title>
            {series.map((s) => {
              const v = w.by[s.id] || 0;
              if (!v) return null;
              const h = (v / max) * (H - pb - pt);
              y -= h;
              return <rect key={s.id} x={cx - bw / 2} y={y + 1} width={bw} height={Math.max(1, h - 2)} rx={3} fill={s.color} />;
            })}
            {tot > 0 && weeks.length <= 12 && <text x={cx} y={y - 4} textAnchor="middle" className="axis">{tot}</text>}
            {(i % every === 0 || w.cur) && <text x={cx} y={H - 6} textAnchor="middle" className="axis">{w.cur ? 'atual' : w.label}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export default function Progress() {
  const { data } = useData();
  const today = todayISO();
  const [range, setRange] = useState('8');
  const events = useMemo(() => trainingEvents(data), [data]);
  const plan = getActivePlan(data);
  const ws = startOfWeek(today);
  let n = range === 'plan' && plan ? Math.max(1, Math.ceil((daysBetween(startOfWeek(plan.start), ws) + 7) / 7)) : Number(range) || 8;
  n = Math.min(n, 104);
  const weeks = Array.from({ length: n }, (_, i) => {
    const s = addDays(ws, -7 * (n - 1 - i));
    const e = addDays(s, 6);
    const by = {};
    for (const ev of events) if (ev.date >= s && ev.date <= e) by[ev.sport] = (by[ev.sport] || 0) + ev.load;
    return { start: s, label: fmtDate(s), by, cur: i === n - 1 };
  });
  const from = weeks[0].start;
  const inRange = events.filter((e) => e.date >= from && e.date <= today);
  const present = new Set(inRange.map((e) => e.sport));
  const series = [STRENGTH, ...SPORTS].filter((x) => present.has(x.id));
  const tot = weekTotals(events, from, today);
  const ac = acwr(events, today);

  // recordes: 1RM estimado por exercício (quando supera o anterior) e melhores marcas de corrida/bike/natação
  const recs = useMemo(() => {
    const out = [];
    const sessions = data.sessions.filter((s) => s.status === 'done' && s.log).sort((a, b) => (a.date + (a.startedAt || '')).localeCompare(b.date + (b.startedAt || '')));
    const best = {};
    for (const s of sessions)
      for (const k of Object.keys(s.log)) {
        const e = s.log[k];
        const v = bestE1rm(e.sets);
        if (!v) continue;
        const b = best[e.exerciseId];
        if (b && v > b.v + 0.01) out.push({ kind: 'ex', id: e.exerciseId, date: s.date, v, diff: v - b.v });
        if (!b || v > b.v) best[e.exerciseId] = { v };
      }
    const acts = [...(data.activities || [])].sort((a, b) => a.date.localeCompare(b.date));
    const bestPace = {}, bestDist = {};
    for (const a of acts) {
      const d = Number(a.distance) || 0;
      if (!d || !a.duration) continue;
      const pace = a.duration / d;
      const minD = a.sport === 'natacao' ? 0.4 : a.sport === 'bike' ? 20 : 5;
      if (d >= minD) {
        const b = bestPace[a.sport];
        if (b && pace < b) out.push({ kind: 'pace', a, date: a.date, v: pace, diff: b - pace });
        if (!b || pace < b) bestPace[a.sport] = pace;
      }
      const bd = bestDist[a.sport];
      if (bd && d > bd) out.push({ kind: 'dist', a, date: a.date, v: d, diff: d - bd });
      if (!bd || d > bd) bestDist[a.sport] = d;
    }
    return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  }, [data]);

  const exList = useMemo(
    () => data.exercises.map((e) => ({ e, h: exerciseHistory(data, e.id) })).filter((x) => x.h.length).sort((a, b) => b.h[b.h.length - 1].date.localeCompare(a.h[a.h.length - 1].date)),
    [data]
  );
  const exName = (id) => data.exercises.find((e) => e.id === id)?.name || '—';

  if (!events.length && !exList.length)
    return <div className="page"><h1>Evolução</h1><Empty title="Ainda sem registros" icon="chart"><p>Conclua treinos e registre corridas, bike e natação para ver a carga e os recordes aqui.</p></Empty></div>;

  const zone = !ac ? null : ac.ratio > 1.5 ? ['ALTO', 'var(--bad)', 'A carga subiu rápido: risco maior de lesão. Considere aliviar.'] : ac.ratio > 1.3 ? ['ATENÇÃO', 'var(--warn)', 'Acima da faixa segura. Cuidado com aumentos bruscos.'] : ac.ratio < 0.8 ? ['BAIXO', 'var(--mut)', 'Carga recente abaixo do habitual (destreino ou recuperação).'] : ['OK', 'var(--ok)', 'Faixa segura: 0,8 – 1,3'];

  return (
    <div className="page">
      <h1>Evolução</h1>
      <div className="seg big">
        {RANGES.map(([k, l]) => <button key={k} className={range === k ? 'on' : ''} onClick={() => setRange(k)} disabled={k === 'plan' && !plan}>{l}</button>)}
      </div>
      <div className="kpis">
        <div className="card kpi"><div className="kl">Sessões</div><div className="kv">{tot.count}</div></div>
        <div className="card kpi"><div className="kl">Tempo</div><div className="kv sm">{fmtDur(tot.min * 60)}</div></div>
        <div className="card kpi"><div className="kl">Carga total</div><div className="kv">{tot.load.toLocaleString('pt-BR')} <small>UA</small></div></div>
        <div className="card kpi"><div className="kl">Distância</div><div className="kv">{tot.km.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} <small>km</small></div></div>
      </div>
      <div>
        <h2 className="sec">Carga semanal (UA)</h2>
        <div className="card">
          <StackedLoad weeks={weeks} series={series} />
          <div className="legend">
            {series.map((x) => <span key={x.id}><i className="cdot" style={{ background: x.color }} />{x.name}</span>)}
          </div>
          <div className="sub" style={{ marginTop: 8 }}>Carga = minutos × esforço percebido (RPE 1–10). Treinos sem RPE usam {DEFAULT_RPE}.</div>
        </div>
      </div>
      {ac && (
        <div className="card row gap8">
          <div className="grow">
            <b>Relação aguda:crônica {ac.ratio.toFixed(2).replace('.', ',')}</b>
            <div className="sub">{zone[2]}</div>
            <div className="sub">7 dias: {ac.acute} UA · média semanal (28 dias): {Math.round(ac.chronic)} UA</div>
          </div>
          <span className="tag" style={{ '--c': zone[1] }}>{zone[0]}</span>
        </div>
      )}
      {recs.length > 0 && (
        <div>
          <h2 className="sec">Recordes recentes</h2>
          <div className="card" style={{ padding: '2px 14px' }}>
            {recs.map((r, i) =>
              r.kind === 'ex' ? (
                <a key={i} className="li" href={'#/exercicio/' + r.id}>
                  <span style={{ fontSize: 18 }}>🏆</span>
                  <span className="grow"><b>{exName(r.id)}</b><small className="mut">1RM estimado · {fmtDate(r.date)}</small></span>
                  <span style={{ textAlign: 'right' }}><b>{Math.round(r.v)} kg</b><small className="ok-tx" style={{ display: 'block' }}>+{Math.round(r.diff * 10) / 10} kg</small></span>
                </a>
              ) : (
                <a key={i} className="li" href={'#/atividade/' + r.a.id}>
                  <span style={{ fontSize: 18 }}>🏆</span>
                  <span className="grow"><b>{activityName(r.a)} · {r.kind === 'pace' ? 'melhor ritmo' : 'maior distância'}</b><small className="mut">{fmtDist(r.a)} · {fmtDate(r.date)}</small></span>
                  <span style={{ textAlign: 'right' }}>
                    <b>{r.kind === 'pace' ? `${paceOf(r.a).v} ${paceOf(r.a).u}` : fmtDist(r.a)}</b>
                    <small className="ok-tx" style={{ display: 'block' }}>{r.kind === 'pace' ? (r.a.sport === 'bike' ? 'mais rápido' : `−${fmtTime(r.a.sport === 'natacao' ? r.diff / 10 : r.diff)}`) : `+${r.diff.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} km`}</small>
                  </span>
                </a>
              )
            )}
          </div>
        </div>
      )}
      {exList.length > 0 && (
        <div>
          <h2 className="sec">Exercícios</h2>
          <div className="card" style={{ padding: '2px 14px' }}>
            {exList.slice(0, 30).map(({ e, h }) => {
              const pts = h.map((x) => Math.round(bestE1rm(x.sets)));
              const last = pts[pts.length - 1], first = pts[0];
              return (
                <a key={e.id} className="li" href={'#/exercicio/' + e.id}>
                  <span className="grow" style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: 'block' }}>{e.name}</b><small className="mut">{h.length} sessões · última {fmtDate(h[h.length - 1].date)}</small></span>
                  {last > 0 && <span style={{ textAlign: 'right' }}><b>{last} kg</b><small className={'mut' + (last > first ? ' ok-tx' : '')} style={{ display: 'block' }}>{last > first ? `+${last - first} kg` : '1RM est.'}</small></span>}
                  <Icon name="next" size={16} />
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
