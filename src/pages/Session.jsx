import { useEffect, useRef, useState } from 'react';
import { useData } from '../store.jsx';
import {
  activeSeconds, findWorkout, fmtDate, fmtTime, formatLabel, lastLogFor, parseTime, prescription, scoreLabel, sessionVolume, targetReps
} from '../model.js';
import { alarm, beep, keepAwake, notify, requestNotify, unlockAudio, vibrate } from '../alerts.js';
import { Empty, ExerciseMedia, Icon, MethodBadge, TypeTags, hasMedia, useHashRoute } from '../components/ui.jsx';

export function parseRest(v, fallback = 60) {
  if (v == null || v === '') return fallback;
  const s = String(v).trim().toLowerCase().replace(',', '.');
  let m = s.match(/^(\d+):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = s.match(/^([\d.]+)\s*(min|m|')/);
  if (m) return Math.round(Number(m[1]) * 60);
  m = s.match(/^([\d.]+)/);
  return m ? Math.round(Number(m[1])) : fallback;
}

const PREP = 10; // contagem regressiva antes de treinos com tempo (AMRAP, EMOM…)
const TIMED = ['amrap', 'emom', 'tabata', 'intervalado']; // exercícios em ciclo, sem descanso automático
const num = (v) => parseFloat(String(v ?? '').replace(',', '.'));
const replaceHash = (h) => {
  history.replaceState(null, '', h);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
};

// ---------- temporizador de descanso ----------
function useRest(sessionId) {
  const key = 'mt:rest:' + sessionId;
  const [rest, setRestS] = useState(() => {
    try {
      const r = JSON.parse(sessionStorage.getItem(key));
      return r && r.end > Date.now() - 5000 ? r : null;
    } catch {
      return null;
    }
  });
  const setRest = (r) => {
    setRestS(r);
    try {
      r ? sessionStorage.setItem(key, JSON.stringify(r)) : sessionStorage.removeItem(key);
    } catch {}
  };
  return [rest, setRest];
}

function RestTimer({ rest, setRest, countdown, inExec }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!rest) return;
    const iv = setInterval(() => setNow(Date.now()), 200);
    // avisos exatos: 3-2-1 e fim (setTimeout é mais fiel em segundo plano que o intervalo da tela)
    const ts = [];
    const left = rest.end - Date.now();
    if (countdown) for (const k of [3, 2, 1]) if (left > k * 1000) ts.push(setTimeout(() => { beep('tick'); vibrate(80); }, left - k * 1000));
    if (left > 0) ts.push(setTimeout(() => alarm('Descanso concluído', rest.label || 'Hora da próxima série!'), left));
    // fecha sozinho alguns segundos depois de terminar
    ts.push(setTimeout(() => setRest(null), Math.max(0, left) + 6000));
    return () => {
      clearInterval(iv);
      ts.forEach(clearTimeout);
    };
  }, [rest?.end]);
  if (!rest) return null;
  const left = (rest.end - now) / 1000;
  const pct = Math.max(0, Math.min(100, (left / rest.total) * 100));
  return (
    <div className={'restbar' + (left <= 0 ? ' done' : '') + (inExec ? ' up' : '')}>
      <div className="restbar-fill" style={{ width: pct + '%' }} />
      <div className="restbar-in">
        <div style={{ minWidth: 0 }}>
          <div className="kl">{left > 0 ? 'Descanso' : 'Descanso concluído'}</div>
          <div className="kv">{left > 0 ? fmtTime(Math.ceil(left)) : 'Bora!'}</div>
          {rest.label && <div className="sub ellipsis">{rest.label}</div>}
        </div>
        <div className="row gap6">
          {left > 0 && <button className="btn ghost sm" onClick={() => setRest({ ...rest, end: rest.end - 15000 })}>−15s</button>}
          {left > 0 && <button className="btn ghost sm" onClick={() => setRest({ ...rest, end: rest.end + 15000, total: rest.total + 15 })}>+15s</button>}
          <button className="btn sm" onClick={() => setRest(null)}>{left > 0 ? 'Pular' : 'Fechar'}</button>
        </div>
      </div>
    </div>
  );
}

// ---------- relógio de WOD (AMRAP, EMOM, For Time, RFT, Tabata, Intervalado) ----------
function wodState(workout, s, now) {
  const f = workout.format || {};
  const type = f.type;
  if (!type || !s.startedAt) return null;
  const t = activeSeconds(s, now) - PREP;
  const flat = workout.blocks.flatMap((b) => b.items);
  if (t < 0) return { type, phase: 'prep', key: 'prep', rem: -t, label: 'Prepare-se' };
  const cap = Number(f.cap) || 0;
  if (type === 'amrap') {
    const total = (cap || 10) * 60;
    if (t >= total) return { type, phase: 'done', key: 'done', t: total, label: 'Tempo!' };
    return { type, phase: 'work', key: 'work', rem: total - t, t, total, label: 'AMRAP' };
  }
  if (type === 'emom') {
    const I = Number(f.interval) || 60;
    const n = Math.max(1, Math.round(((cap || 10) * 60) / I));
    const idx = Math.floor(t / I);
    if (idx >= n) return { type, phase: 'done', key: 'done', t: n * I, label: 'Fim do EMOM' };
    return { type, phase: 'work', key: 'i' + idx, rem: I - (t - idx * I), t, idx, n, item: flat.length ? flat[idx % flat.length] : null, label: `Minuto ${idx + 1} de ${n}` };
  }
  if (type === 'fortime' || type === 'rft') {
    const doneAt = s.score?.time;
    if (doneAt != null && s.wodDone) return { type, phase: 'done', key: 'done', t: doneAt, label: 'Concluído' };
    if (cap && t >= cap * 60) return { type, phase: 'done', key: 'done', t: cap * 60, label: 'Time cap!' };
    return { type, phase: 'work', key: 'work', t, rem: cap ? cap * 60 - t : null, label: type === 'rft' ? `${f.rounds || 3} voltas` : 'For Time' };
  }
  // tabata / intervalado
  const W = Number(f.work) || (type === 'tabata' ? 20 : 40);
  const R = Number(f.rest) || (type === 'tabata' ? 10 : 20);
  const n = Number(f.rounds) || (type === 'tabata' ? 8 : 5);
  const cyc = W + R;
  if (t >= n * cyc - R) return { type, phase: 'done', key: 'done', t, label: 'Fim!' };
  const idx = Math.floor(t / cyc);
  const within = t - idx * cyc;
  const work = within < W;
  return { type, phase: work ? 'work' : 'rest', key: (work ? 'w' : 'r') + idx, rem: work ? W - within : cyc - within, t, idx, n, item: flat.length ? flat[idx % flat.length] : null, label: `Round ${idx + 1} de ${n} · ${work ? 'Esforço' : 'Pausa'}` };
}

// dispara sons/vibração nas viradas de fase e na contagem 3-2-1
function useWodAlerts(st, countdown) {
  const last = useRef({ key: null, sec: null });
  useEffect(() => {
    if (!st) return;
    const L = last.current;
    if (L.key !== null && st.key !== L.key) {
      if (st.phase === 'done') alarm('Treino: tempo encerrado', st.label);
      else if (st.phase === 'rest') { beep('rest'); vibrate(200); notify('Pausa', st.label); }
      else { beep('go'); vibrate([250, 80, 250]); if (L.key !== 'prep') notify('Vai!', st.label); }
    }
    const sec = st.rem != null ? Math.ceil(st.rem) : null;
    if (countdown && sec != null && sec !== L.sec && sec <= 3 && sec >= 1 && st.phase !== 'done') {
      beep('tick');
      vibrate(60);
    }
    last.current = { key: st.key, sec };
  });
}

function WodPanel({ st, workout, s, mut, data, compact }) {
  const f = workout.format || {};
  const type = f.type;
  const exName = (it) => data.exercises.find((e) => e.id === it?.exerciseId)?.name;
  const sc = s.score || {};
  const setScore = (k, v) => mut((ss) => (ss.score = { ...(ss.score || {}), [k]: v }));
  const big = !st ? '—' : st.phase === 'prep' ? Math.ceil(st.rem) : st.phase === 'done' ? fmtTime(st.t) : st.rem != null && type !== 'fortime' && type !== 'rft' ? fmtTime(Math.ceil(st.rem)) : fmtTime(st.t);
  const rounds = s.wodRounds || 0;
  if (compact)
    return st ? (
      <div className={'wodmini ' + st.phase}>
        <span>{st.label}</span>
        <b>{big}</b>
        {(type === 'amrap' || type === 'rft') && <span>{rounds} voltas</span>}
      </div>
    ) : null;
  return (
    <div className={'card wod ' + (st?.phase || 'idle')}>
      <div className="row between gap8">
        <span className="fbadge">{formatLabel(workout)}</span>
        {st && st.phase !== 'prep' && st.phase !== 'done' && st.rem != null && (type === 'fortime' || type === 'rft') && <span className="sub">cap: faltam {fmtTime(Math.ceil(st.rem))}</span>}
      </div>
      {workout.description && !st && <p className="sub" style={{ margin: '8px 0 0' }}>{workout.description}</p>}
      <div className="wod-big">{st ? big : formatLabel(workout)}</div>
      <div className="wod-lbl">{st ? st.label : 'Toque em Iniciar — haverá 10s de preparação'}</div>
      {st?.item && st.phase !== 'done' && (
        <div className="wod-ex">{st.phase === 'rest' ? 'Próximo: ' : ''}<b>{exName(st.item)}</b> · {prescription(st.item)}</div>
      )}
      {st && (type === 'amrap' || type === 'rft') && st.phase !== 'done' && (
        <div className="row gap8 center" style={{ marginTop: 10 }}>
          <button className="btn ghost sm" onClick={() => mut((ss) => (ss.wodRounds = Math.max(0, (ss.wodRounds || 0) - 1)))}>−</button>
          <button className="btn lg" onClick={() => { vibrate(40); mut((ss) => (ss.wodRounds = (ss.wodRounds || 0) + 1)); }}>+1 volta <small>({rounds})</small></button>
        </div>
      )}
      {st && (type === 'fortime' || type === 'rft') && st.phase === 'work' && (
        <div className="row center" style={{ marginTop: 10 }}>
          <button className="btn lg ok" onClick={() => {
            alarm('Concluído', fmtTime(st.t));
            mut((ss) => {
              ss.score = { ...(ss.score || {}), time: Math.round(st.t) };
              ss.wodDone = true;
            });
          }}><Icon name="check" size={18} stroke={3} /> Terminei!</button>
        </div>
      )}
      {st && st.phase !== 'prep' && (
        <div className="wod-score">
          <div className="kl">Resultado</div>
          <div className="row gap8 wrap">
            {type === 'amrap' && (
              <>
                <label className="mini">Voltas<input inputMode="numeric" value={sc.rounds ?? rounds} onChange={(e) => setScore('rounds', Number(e.target.value) || 0)} /></label>
                <label className="mini">+ reps<input inputMode="numeric" value={sc.reps ?? ''} onChange={(e) => setScore('reps', Number(e.target.value) || 0)} /></label>
              </>
            )}
            {(type === 'fortime' || type === 'rft') && (
              <label className="mini">Tempo<input inputMode="numeric" placeholder="mm:ss" value={sc.time != null ? fmtTime(sc.time) : ''} onChange={(e) => {
                const v = parseTime(e.target.value);
                mut((ss) => (ss.score = { ...(ss.score || {}), time: v }));
              }} /></label>
            )}
            <label className="mini grow">{type === 'amrap' || type === 'fortime' || type === 'rft' ? 'Obs. (RX, escala…)' : 'Resultado / obs.'}<input value={sc.text || ''} onChange={(e) => setScore('text', e.target.value)} /></label>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- tela de execução de um exercício ----------
function ExerciseScreen({ s, workout, cur, setCur, onComplete, mut, logOf, data, rest, setRest, wod, elapsed, started }) {
  const b = workout.blocks[cur.bi];
  const it = b?.items[cur.ii];
  const scroller = useRef(null);
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [cur.bi, cur.ii]);
  if (!it) return null;
  const ex = data.exercises.find((e) => e.id === it.exerciseId);
  const m = data.methods.find((x) => x.id === b.methodId);
  const grouped = b.items.length > 1;
  const log = logOf(it);
  const sets = log.sets;
  const doneN = sets.filter((x) => x.done).length;
  const curSet = sets.findIndex((x) => !x.done);
  const prev = lastLogFor(data, it.exerciseId, s.id);
  const unitLbl = it.unit === 's' ? 'SEG' : it.unit === 'm' ? 'METROS' : 'REPS';
  const restSec = parseRest(it.rest || b.rest, data.settings.defaultRest);
  const flat = workout.blocks.flatMap((bb, bi) => bb.items.map((_, ii) => ({ bi, ii })));
  const pos = flat.findIndex((x) => x.bi === cur.bi && x.ii === cur.ii);
  const rounds = Math.max(...b.items.map((x) => logOf(x).sets.length));
  const round = grouped ? Math.min(rounds, Math.min(...b.items.map((x) => logOf(x).sets.filter((y) => y.done).length)) + 1) : null;
  const timed = TIMED.includes(workout.format?.type);
  const firstKg = sets.find((x) => x.kg !== '')?.kg;
  const phKg = (si) => firstKg || prev?.sets[si]?.kg || prev?.sets[prev.sets.length - 1]?.kg || (String(it.load).match(/[\d.,]+/) || [''])[0];
  const phReps = (si) => targetReps(it, si) || prev?.sets[si]?.reps || '';
  // o peso digitado numa série vale para as próximas ainda não feitas
  const setKg = (si, v) => mut((ss) => {
    const l = logOf(it, ss);
    const old = l.sets[si].kg;
    l.sets[si].kg = v;
    for (let j = si + 1; j < l.sets.length; j++) if (!l.sets[j].done && (l.sets[j].kg === '' || l.sets[j].kg === old)) l.sets[j].kg = v;
  });
  const setReps = (si, v) => mut((ss) => (logOf(it, ss).sets[si].reps = v));
  const allDone = curSet === -1;
  const info = [
    ['Séries', it.sets || sets.length],
    [it.unit === 's' ? 'Tempo' : it.unit === 'm' ? 'Distância' : 'Reps', it.reps ? `${it.reps}${it.unit === 's' ? 's' : it.unit === 'm' ? 'm' : ''}` : '—'],
    it.load && ['Carga', it.load],
    it.cadence && ['Cadência', it.cadence],
    it.rir && ['RIR/RPE', it.rir],
    !timed && !workout.format?.type && [grouped ? 'Descanso (fim da volta)' : 'Descanso', `${parseRest(b.rest || b.items[b.items.length - 1].rest, data.settings.defaultRest)}s`]
  ].filter(Boolean);

  let mainLabel;
  if (timed) mainLabel = 'Feito — próximo';
  else if (!allDone) mainLabel = `Concluir série ${curSet + 1} de ${sets.length}`;
  else if (pos < flat.length - 1) mainLabel = 'Próximo exercício';
  else mainLabel = 'Voltar ao resumo';

  return (
    <div className="exec" ref={scroller}>
      <div className="exec-top">
        <button className="icon-btn" onClick={() => setCur(null)} aria-label="Voltar ao resumo"><Icon name="back" /></button>
        <div style={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
          <div className="sub">Bloco {b.label}{grouped ? ` · ${m?.name || ''} ${cur.ii + 1}/${b.items.length}` : ''} · {pos + 1} de {flat.length}</div>
          {grouped && <b className="ellipsis" style={{ display: 'block' }}>Volta {round} de {rounds}</b>}
        </div>
        <div className="sess-clock sm"><Icon name="timer" size={14} /> {started ? fmtTime(elapsed) : '0:00'}</div>
      </div>
      {wod}
      {grouped && (
        <div className="gstrip" style={{ '--g': m?.color }}>
          {b.items.map((x, ii) => {
            const l = logOf(x);
            const d = l.sets.filter((y) => y.done).length;
            const exx = data.exercises.find((e) => e.id === x.exerciseId);
            return (
              <button key={x.id} className={(ii === cur.ii ? 'on ' : '') + (d >= l.sets.length ? 'ok' : '')} onClick={() => setCur({ bi: cur.bi, ii }, true)}>
                <span className="ellipsis">{ii + 1}. {exx?.name}</span>
                <small>{d}/{l.sets.length}</small>
              </button>
            );
          })}
        </div>
      )}
      <ExerciseMedia key={ex?.id} exercise={ex} height={220} />
      <div className="exec-h">
        <h2 style={{ margin: 0 }}>{ex?.name || '—'}</h2>
        <MethodBadge id={b.methodId} />
      </div>
      <div className="row wrap gap6"><TypeTags ids={ex?.typeIds} small /></div>
      <div className="infog">
        {info.map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}
      </div>
      {it.notes && <div className="note">{it.notes}</div>}
      {ex?.notes && (
        <details className="tips">
          <summary>Dicas de execução</summary>
          <p className="cues">{ex.notes}</p>
        </details>
      )}
      {prev && <div className="sub">Última vez ({fmtDate(prev.session.date)}): {prev.sets.filter((x) => x.done).map((x) => `${x.kg || '–'}×${x.reps || '–'}`).join(' · ')}</div>}

      <div className="sets big">
        <div className="set head"><span>SÉRIE</span><span>ANTERIOR</span><span>KG</span><span>{unitLbl}</span><span /></div>
        {sets.map((x, si) => {
          const p = prev?.sets[si] || prev?.sets[prev.sets.length - 1];
          return (
            <div key={si} className={'set' + (x.done ? ' ok' : '') + (si === curSet ? ' cur' : '')}>
              <b>{si + 1}</b>
              <span className="prev">{p ? `${p.kg || '–'}×${p.reps || '–'}` : '—'}</span>
              <input inputMode="decimal" placeholder={phKg(si) || '–'} value={x.kg} onChange={(e) => setKg(si, e.target.value)} />
              <input inputMode="decimal" placeholder={phReps(si) || '–'} value={x.reps} onChange={(e) => setReps(si, e.target.value)} />
              <button className={'ck' + (x.done ? ' on' : '')} aria-label="Marcar série" onClick={() => (x.done ? mut((ss) => (logOf(it, ss).sets[si].done = false)) : onComplete(cur.bi, cur.ii, si))}>
                <Icon name="check" size={18} stroke={3} />
              </button>
            </div>
          );
        })}
        <div className="row gap6">
          <button className="btn xs ghost" onClick={() => mut((ss) => { const l = logOf(it, ss); l.sets.push({ kg: l.sets[l.sets.length - 1]?.kg || '', reps: '', done: false }); })}>+ série</button>
          {sets.length > 1 && <button className="btn xs ghost" onClick={() => mut((ss) => logOf(it, ss).sets.pop())}>− série</button>}
          <span className="grow" />
          <span className="sub">{doneN}/{sets.length} feitas{!grouped && !timed ? ` · desc. ${restSec}s` : ''}</span>
        </div>
      </div>

      <div className="exec-nav">
        <button className="btn ghost sm" disabled={pos <= 0} onClick={() => setCur(flat[pos - 1], true)}><Icon name="back" size={15} /> Anterior</button>
        <button className="btn ghost sm" disabled={pos >= flat.length - 1} onClick={() => setCur(flat[pos + 1], true)}>Próximo <Icon name="next" size={15} /></button>
      </div>

      <div className="exec-bar">
        <button
          className={'btn lg block' + (allDone && !timed ? ' ghostish' : '')}
          onClick={() => {
            if (timed || !allDone) onComplete(cur.bi, cur.ii, timed ? (curSet === -1 ? null : curSet) : curSet);
            else if (pos < flat.length - 1) setCur(flat[pos + 1], true);
            else setCur(null);
          }}
        >
          {!allDone || timed ? <Icon name="check" size={20} stroke={3} /> : null} {mainLabel}
          {allDone && !timed && <Icon name="next" size={18} />}
        </button>
      </div>
      <RestTimer rest={rest} setRest={setRest} countdown={data.settings.countdown !== false} inExec />
    </div>
  );
}

// ---------- sessão ----------
export default function Session({ id }) {
  const { data, update } = useData();
  const route = useHashRoute();
  const s = data.sessions.find((x) => x.id === id);
  const [rest, setRest] = useRest(id);
  const [toast, setToast] = useState('');
  const [now, setNow] = useState(Date.now());
  const pushed = useRef(false);
  const { plan, workout } = s ? findWorkout(data, s) : {};
  const fmt = workout?.format?.type || '';
  const started = !!s?.startedAt;
  const paused = !!s?.pausedAt;
  const finished = s?.status === 'done';
  const running = started && !paused && !finished;

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), fmt && running ? 250 : 1000);
    return () => clearInterval(iv);
  }, [fmt, running]);
  useEffect(() => {
    keepAwake(running);
    return () => keepAwake(false);
  }, [running]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const st = s && workout ? wodState(workout, s, now) : null;
  useWodAlerts(paused || finished ? null : st, data.settings.countdown !== false);

  if (!s) return <div className="page"><Empty title="Treino não encontrado"><a className="btn" href="#/hoje">Voltar</a></Empty></div>;
  if (!workout) return <div className="page"><Empty title="O treino desta sessão foi removido"><a className="btn" href="#/hoje">Voltar</a></Empty></div>;

  // cursor do exercício aberto fica na URL (o botão voltar do celular fecha a tela)
  const cm = (route.sub || '').match(/^(\d+)\.(\d+)$/);
  const cur = cm && workout.blocks[+cm[1]]?.items[+cm[2]] ? { bi: +cm[1], ii: +cm[2] } : null;
  const setCur = (c, replace) => {
    const base = '#/treino/' + id;
    if (!c) {
      if (pushed.current) {
        pushed.current = false;
        history.back();
      } else replaceHash(base);
      return;
    }
    const h = `${base}/${c.bi}.${c.ii}`;
    if (cur || replace) replaceHash(h);
    else {
      pushed.current = true;
      window.location.hash = h;
    }
  };

  const mut = (fn) => update((d) => fn(d.sessions.find((x) => x.id === id), d));
  const emptySets = (it) => Array.from({ length: Math.max(1, parseInt(it.sets, 10) || 1) }, () => ({ kg: '', reps: '', done: false }));
  // log de um item: na sessão salva (ss) cria se faltar; sem ss, só leitura
  const logOf = (it, ss) => {
    if (ss) {
      if (!ss.log[it.id]) ss.log[it.id] = { exerciseId: it.exerciseId, sets: emptySets(it) };
      return ss.log[it.id];
    }
    return s.log[it.id] || { exerciseId: it.exerciseId, sets: emptySets(it) };
  };

  const elapsed = activeSeconds(s, now);
  let total = 0, doneCount = 0;
  for (const b of workout.blocks) for (const it of b.items) {
    const l = logOf(it);
    total += l.sets.length;
    doneCount += l.sets.filter((x) => x.done).length;
  }

  const startWorkout = () => {
    unlockAudio();
    if (data.settings.notify) requestNotify();
    mut((ss) => {
      if (!ss.startedAt) ss.startedAt = new Date().toISOString();
      ss.pausedMs = 0;
      ss.pausedAt = null;
    });
  };
  const togglePause = () => {
    unlockAudio();
    mut((ss) => {
      if (ss.pausedAt) {
        ss.pausedMs = (ss.pausedMs || 0) + (Date.now() - ss.pausedAt);
        ss.pausedAt = null;
      } else ss.pausedAt = Date.now();
    });
  };

  const exName = (it) => data.exercises.find((e) => e.id === it?.exerciseId)?.name || 'exercício';

  // Conclui uma série e decide para onde ir (biset/triset/circuito: próximo da volta; simples: fica até acabar)
  const complete = (bi, ii, siArg) => {
    const b = workout.blocks[bi];
    const it = b.items[ii];
    const cnt = (x) => logOf(x).sets.filter((y) => y.done).length + (x.id === it.id && si != null ? 1 : 0);
    const len = (x) => logOf(x).sets.length;
    const l0 = logOf(it);
    let si = siArg != null ? siArg : l0.sets.findIndex((x) => !x.done);
    if (si === -1) si = null;
    if (!started) startWorkout();
    unlockAudio();
    vibrate(30);
    if (si != null)
      mut((ss) => {
        const l = logOf(it, ss);
        const set = l.sets[si];
        set.done = true;
        if (set.kg === '') {
          const p = lastLogFor(data, it.exerciseId, s.id);
          set.kg = l.sets.find((x) => x.kg !== '')?.kg || p?.sets[si]?.kg || p?.sets[p.sets.length - 1]?.kg || (String(it.load).match(/[\d.,]+/) || [''])[0] || '';
        }
        if (set.reps === '') set.reps = targetReps(it, si) || '';
      });

    const grouped = b.items.length > 1;
    const flat = workout.blocks.flatMap((bb, bj) => bb.items.map((x, ij) => ({ bi: bj, ii: ij, it: x })));
    const autoAdvance = data.settings.autoAdvance !== false;
    let to = null, restSec = 0, msg = '';

    if (TIMED.includes(fmt)) {
      // ciclo contínuo pelos exercícios; no AMRAP, voltar ao início soma uma volta
      const pos = flat.findIndex((x) => x.bi === bi && x.ii === ii);
      const nx = (pos + 1) % flat.length;
      if (nx === 0 && fmt === 'amrap') mut((ss) => (ss.wodRounds = (ss.wodRounds || 0) + 1));
      to = flat[nx];
    } else {
      const remaining = (x) => cnt(x) < len(x);
      if (grouped) {
        const r = cnt(it) - 1; // volta recém concluída (0-based)
        const nextInRound = b.items.findIndex((x, j) => j > ii && cnt(x) <= r && remaining(x));
        if (nextInRound !== -1) {
          to = { bi, ii: nextInRound };
          restSec = b.items[ii].rest ? parseRest(b.items[ii].rest, 0) : 0;
        } else {
          const first = b.items.findIndex(remaining);
          restSec = fmt ? 0 : parseRest(b.rest || b.items[b.items.length - 1].rest, data.settings.defaultRest);
          if (first !== -1) {
            to = { bi, ii: first };
            msg = `Volta ${r + 1} concluída!`;
          }
        }
      } else if (remaining(it)) {
        to = { bi, ii };
        restSec = fmt ? 0 : parseRest(it.rest || b.rest, data.settings.defaultRest);
      } else restSec = fmt ? 0 : parseRest(it.rest || b.rest, data.settings.defaultRest);
      if (!to) {
        // bloco terminado: próximo bloco com séries pendentes
        const order = [...flat.filter((x) => x.bi > bi), ...flat.filter((x) => x.bi < bi)];
        const nx = order.find((x) => x.it.id !== it.id && remaining(x.it));
        if (nx) {
          to = { bi: nx.bi, ii: nx.ii };
          msg = msg || `Bloco ${b.label} concluído!`;
        } else {
          restSec = 0;
          setRest(null);
          msg = 'Todas as séries concluídas! 💪 Finalize o treino.';
          beep('end');
          vibrate([100, 60, 100, 60, 300]);
        }
      }
    }

    if (restSec > 0) {
      const target = to ? workout.blocks[to.bi].items[to.ii] : null;
      const tl = target ? logOf(target) : null;
      const nset = tl ? tl.sets.filter((x) => x.done).length + (target.id === it.id && si != null ? 2 : 1) : 0;
      setRest({ end: Date.now() + restSec * 1000, total: restSec, label: target ? `Próximo: ${exName(target)}${tl ? ` · série ${Math.min(nset, tl.sets.length)}` : ''}` : '' });
    }
    if (msg) setToast(msg);
    if (cur && autoAdvance) setCur(to || null, true);
  };

  const continueAt = () => {
    for (const [bi, b] of workout.blocks.entries()) {
      // em blocos agrupados, continua no exercício com menos séries feitas
      let best = null;
      b.items.forEach((it, ii) => {
        const l = logOf(it);
        const d = l.sets.filter((x) => x.done).length;
        if (d < l.sets.length && (best == null || d < best.d)) best = { ii, d };
      });
      if (best) return { bi, ii: best.ii };
    }
    return null;
  };
  const resume = continueAt();

  const finish = () => {
    if (!fmt && doneCount < total && !confirm(`Ainda há ${total - doneCount} séries não marcadas. Finalizar mesmo assim?`)) return;
    mut((ss) => {
      if (ss.pausedAt) {
        ss.pausedMs = (ss.pausedMs || 0) + (Date.now() - ss.pausedAt);
        ss.pausedAt = null;
      }
      if (!ss.startedAt) ss.startedAt = new Date().toISOString();
      ss.status = 'done';
      ss.finishedAt = new Date().toISOString();
      ss.duration = Math.round(activeSeconds({ ...ss, finishedAt: null, duration: null }));
      if (fmt === 'amrap') ss.score = { rounds: ss.wodRounds || 0, ...(ss.score || {}) };
    });
    setRest(null);
    keepAwake(false);
    window.location.hash = '#/hoje';
  };
  const discard = () => {
    if (!confirm('Descartar este registro de treino?')) return;
    update((d) => (d.sessions = d.sessions.filter((x) => x.id !== id)));
    window.location.hash = '#/hoje';
  };

  const wodFull = fmt ? <WodPanel st={st} workout={workout} s={s} mut={mut} data={data} /> : null;

  return (
    <div className="page session">
      <div className="sess-top">
        <button className="icon-btn" onClick={() => (window.location.hash = '#/hoje')} aria-label="Voltar"><Icon name="back" /></button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="sub">{fmtDate(s.date, { long: true })} · {plan ? plan.name : 'Treino avulso'}</div>
          <h1 className="ellipsis">{workout.name}{workout.subtitle ? <span className="mut"> — {workout.subtitle}</span> : null}</h1>
        </div>
        {started && !finished && (
          <button className={'icon-btn' + (paused ? ' on' : '')} onClick={togglePause} aria-label={paused ? 'Retomar' : 'Pausar'}>
            <Icon name={paused ? 'play' : 'pause'} size={18} fill={paused ? 'currentColor' : undefined} stroke={paused ? 0 : 2.5} />
          </button>
        )}
        {started && <div className={'sess-clock' + (paused ? ' paused' : '')}><Icon name="timer" size={16} /> {fmtTime(elapsed)}</div>}
      </div>

      {!started && !finished && (
        <div className="card startcard">
          <div>
            <b>Pronto para começar?</b>
            <div className="sub">O cronômetro só começa quando você tocar em iniciar. Toque em um exercício para ver vídeo, séries e descanso.</div>
          </div>
          <button className="btn lg" onClick={startWorkout}><Icon name="play" size={18} fill="currentColor" stroke={0} /> Iniciar treino</button>
        </div>
      )}
      {paused && <div className="note warn">Treino pausado — toque em ▶ para retomar.</div>}

      {wodFull}

      <div className="bar thick"><div style={{ width: (total ? (doneCount / total) * 100 : 0) + '%' }} /></div>
      <div className="sub" style={{ marginTop: -6 }}>
        {doneCount} de {total} séries · {sessionVolume(s).toLocaleString('pt-BR')} kg de volume
        {finished && ' · ✓ treino concluído'}
        {finished && scoreLabel(workout, s) && ` · ${scoreLabel(workout, s)}`}
      </div>
      {started && !finished && resume && (
        <button className="btn block" onClick={() => setCur(resume)}>
          <Icon name="play" size={16} fill="currentColor" stroke={0} /> {doneCount ? 'Continuar' : 'Começar'}: {exName(workout.blocks[resume.bi].items[resume.ii])}
        </button>
      )}

      {workout.blocks.map((b, bi) => {
        const grouped = b.items.length > 1;
        const m = data.methods.find((x) => x.id === b.methodId);
        const rounds = Math.max(...b.items.map((x) => logOf(x).sets.length));
        const roundsDone = Math.min(...b.items.map((x) => logOf(x).sets.filter((y) => y.done).length));
        return (
          <section key={b.id} className={'sblk' + (grouped ? ' grouped' : '')} style={grouped ? { '--g': m?.color } : undefined}>
            <div className="blk-h">
              <span className="blk-l">{b.label}</span>
              <MethodBadge id={b.methodId} extra={b.rest ? `descanso ${b.rest}` : ''} />
              {grouped && !TIMED.includes(fmt) && <span className="sub">{roundsDone >= rounds ? '✓ concluído' : `volta ${roundsDone + 1} de ${rounds}`}</span>}
            </div>
            {b.items.map((it, ii) => {
              const ex = data.exercises.find((e) => e.id === it.exerciseId);
              const l = logOf(it);
              const d = l.sets.filter((x) => x.done).length;
              const kgs = [...new Set(l.sets.filter((x) => x.done && x.kg !== '').map((x) => x.kg))];
              const reps = l.sets.filter((x) => x.done && x.reps !== '').map((x) => x.reps);
              const ok = d >= l.sets.length;
              return (
                <button key={it.id} className={'srow' + (ok ? ' ok' : '')} onClick={() => setCur({ bi, ii })}>
                  <span className={'thumb' + (hasMedia(ex) ? ' has' : '')}>{ok ? <Icon name="check" size={16} stroke={3} /> : <Icon name="play" size={14} fill="currentColor" stroke={0} />}</span>
                  <span className="exrow-t">
                    <b>{ex?.name || '—'}</b>
                    <small>
                      {prescription(it)}
                      {kgs.length ? ` · ${kgs.join('/')} kg` : it.load ? ` · ${it.load}` : ''}
                      {reps.length ? ` · feito ${reps.join(', ')}` : ''}
                    </small>
                  </span>
                  <span className="pips">{l.sets.map((x, i) => <i key={i} className={x.done ? 'on' : ''} />)}</span>
                  <Icon name="next" size={16} />
                </button>
              );
            })}
          </section>
        );
      })}

      <div className="card">
        <div className="lbl">Anotações do treino</div>
        <textarea rows={3} placeholder="Como foi o treino? Dores, sensações, ajustes…" value={s.notes} onChange={(e) => mut((ss) => (ss.notes = e.target.value))} />
      </div>
      <div className="row gap8 between wrap" style={{ marginBottom: rest ? 110 : 20 }}>
        <button className="btn ghost danger" onClick={discard}><Icon name="trash" size={16} /> Descartar</button>
        {finished ? (
          <button className="btn" onClick={() => (window.location.hash = '#/hoje')}>Salvar alterações</button>
        ) : (
          <button className={'btn' + (total && doneCount >= total ? ' pulse' : '')} onClick={finish}><Icon name="check" size={18} stroke={3} /> Finalizar treino</button>
        )}
      </div>
      {!cur && <RestTimer rest={rest} setRest={setRest} countdown={data.settings.countdown !== false} />}
      {cur && (
        <ExerciseScreen
          s={s}
          workout={workout}
          cur={cur}
          setCur={setCur}
          onComplete={complete}
          mut={mut}
          logOf={logOf}
          data={data}
          rest={rest}
          setRest={setRest}
          started={started}
          elapsed={elapsed}
          wod={fmt ? <WodPanel st={st} workout={workout} s={s} mut={mut} data={data} compact /> : null}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
