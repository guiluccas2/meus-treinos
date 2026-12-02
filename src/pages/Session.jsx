import { Fragment, useEffect, useRef, useState } from 'react';
import { useData } from '../store.jsx';
import {
  activeSeconds, daysBetween, DEFAULT_RPE, exerciseHistory, findWorkout, fmtDate, fmtTime, formatLabel, lastLogFor, parseTime, prescription,
  previousSession, scoreLabel, sessionLoad, sessionMinutes, sessionRecords, sessionVolume, targetReps, toNum
} from '../model.js';
import { alarm, beep, keepAwake, notify, requestNotify, unlockAudio, vibrate } from '../alerts.js';
import { Empty, ExerciseModal, Icon, MethodBadge, go, useHashRoute } from '../components/ui.jsx';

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

// ---------- descanso / transição ----------
function useRest(sessionId) {
  const key = 'mt:rest:' + sessionId;
  const [rest, setRestS] = useState(() => {
    try {
      const r = JSON.parse(sessionStorage.getItem(key));
      if (!r) return null;
      if (r.kind === 'go') return Date.now() - r.since < 90000 ? r : null;
      return r.end > Date.now() - 5000 ? r : null;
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

const restTxt = (sec) => (sec >= 60 && sec % 60 === 0 ? `${sec / 60} min` : sec > 60 ? fmtTime(sec) : `${sec}s`);
const nextLine = (n) => (n ? `${n.label ? n.label + ' · ' : ''}${n.name} · ${n.kg ? n.kg + ' kg × ' : ''}${n.reps || '–'}${n.unit === 's' ? 's' : n.unit === 'm' ? 'm' : ''}` : '');

function RestBar({ rest, setRest, countdown, onExpand, full }) {
  const [now, setNow] = useState(Date.now());
  const timed = rest && rest.kind !== 'go';
  useEffect(() => {
    if (!rest) return;
    const iv = setInterval(() => setNow(Date.now()), 200);
    const ts = [];
    if (timed) {
      const left = rest.end - Date.now();
      if (countdown) for (const k of [3, 2, 1]) if (left > k * 1000) ts.push(setTimeout(() => { beep('tick'); vibrate(80); }, left - k * 1000));
      if (left > 0) ts.push(setTimeout(() => alarm('Descanso concluído', rest.next ? 'Próximo: ' + nextLine(rest.next) : 'Hora da próxima série!'), left));
      ts.push(setTimeout(() => setRest(null), Math.max(0, left) + 8000));
    } else ts.push(setTimeout(() => setRest(null), Math.max(0, 90000 - (Date.now() - rest.since))));
    return () => {
      clearInterval(iv);
      ts.forEach(clearTimeout);
    };
  }, [rest?.end, rest?.since]);
  if (!rest) return null;

  if (!timed)
    return (
      <div className="rbar go" onClick={() => setRest(null)}>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="rk">SEM DESCANSO · VÁ PARA {rest.next?.label || 'O PRÓXIMO'}</div>
          <div className="rn ellipsis">{rest.next?.name}</div>
          <div className="sub">{rest.next ? `${rest.next.kg ? rest.next.kg + ' kg × ' : ''}${rest.next.reps || '–'} · volta ${rest.next.si + 1}` : ''}</div>
        </div>
        <div className="rt"><span>transição</span><b>{fmtTime((now - rest.since) / 1000)}</b></div>
      </div>
    );

  const left = (rest.end - now) / 1000;
  const pct = Math.max(0, Math.min(100, (left / rest.total) * 100));
  const adj = (d) => setRest({ ...rest, end: rest.end + d * 1000, total: Math.max(1, rest.total + (d > 0 ? d : 0)) });

  if (full)
    return (
      <div className="restfull">
        <div className="row between">
          <button className="icon-btn" onClick={() => onExpand(false)} aria-label="Minimizar"><Icon name="chevdown" size={26} /></button>
          <span className="sub">{rest.round ? `Volta ${rest.round} concluída` : ''}</span>
          <span style={{ width: 38 }} />
        </div>
        <div className="rf-k">{left > 0 ? (rest.round ? 'DESCANSO ENTRE VOLTAS' : 'DESCANSO') : 'BORA!'}</div>
        <div className="ring" style={{ '--p': pct }}>
          <div>
            <b>{left > 0 ? fmtTime(Math.ceil(left)) : '0:00'}</b>
            <span className="sub">de {fmtTime(rest.total)}</span>
          </div>
        </div>
        <div className="row gap8 center">
          <button className="btn ghost" onClick={() => adj(-15)}>−15s</button>
          <button className="btn ghost" onClick={() => adj(15)}>+15s</button>
          <button className="btn ghost" onClick={() => adj(30)}>+30s</button>
        </div>
        {rest.next && (
          <div className="card rf-next">
            <div className="kl">Próxima</div>
            <div className="row gap8" style={{ marginTop: 4 }}>
              <div className="grow" style={{ minWidth: 0 }}>
                <b style={{ fontSize: 18 }}>{rest.next.label ? rest.next.label + ' · ' : ''}{rest.next.name}</b>
                <div className="sub">{rest.next.round ? `Volta ${rest.next.si + 1} de ${rest.next.of}` : `Série ${rest.next.si + 1} de ${rest.next.of}`}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                {rest.next.kg && <b style={{ fontSize: 22 }}>{rest.next.kg} kg</b>}
                <div className="sub">× {rest.next.reps || '–'}{rest.next.unit === 's' ? 's' : rest.next.unit === 'm' ? 'm' : ' reps'}</div>
              </div>
            </div>
          </div>
        )}
        {rest.after && <div className="card row gap8" style={{ padding: '10px 14px' }}><span className="sub">Depois</span><span className="grow" /><b className="ellipsis" style={{ fontSize: 14 }}>{rest.after}</b></div>}
        <div className="sub" style={{ textAlign: 'center' }}>🔔 Som e vibração no 3-2-1{countdown ? '' : ' (contagem desligada em Ajustes)'}</div>
        <button className="btn lg block" onClick={() => setRest(null)} style={{ marginTop: 'auto' }}>Começar série agora</button>
      </div>
    );

  return (
    <div className={'rbar' + (left <= 0 ? ' done' : '') + (rest.round ? ' round' : '')}>
      <div className="row gap8">
        <button className="grow rbar-main" onClick={() => onExpand(true)}>
          <div className="rk">{left > 0 ? (rest.round ? 'DESCANSO · VOLTA' : 'DESCANSO') : 'DESCANSO CONCLUÍDO'}</div>
          <div className="rv">{left > 0 ? fmtTime(Math.ceil(left)) : 'Bora!'}</div>
        </button>
        {left > 0 && <button className="btn ghost sm" onClick={() => adj(-15)}>−15</button>}
        {left > 0 && <button className="btn ghost sm" onClick={() => adj(15)}>+15</button>}
        <button className="btn sm" onClick={() => setRest(null)}>{left > 0 ? 'Pular' : 'Fechar'}</button>
      </div>
      <div className="bar" style={{ margin: '8px 0 4px' }}><div style={{ width: pct + '%' }} /></div>
      {rest.next && <div className="sub ellipsis">A seguir: {rest.next.round ? <b>volta {rest.next.si + 1}</b> : `série ${rest.next.si + 1}`} · {nextLine(rest.next)}</div>}
    </div>
  );
}

// ---------- tabela de séries ----------
function SetTable({ it, log, prev, sugKg, sugReps, curSi, onKg, onReps, onToggle }) {
  const unitLbl = it.unit === 's' ? 'seg' : it.unit === 'm' ? 'm' : 'reps';
  return (
    <div className="stab">
      <span className="h">Sér</span><span className="h">Anterior</span><span className="h c">kg</span><span className="h c">{unitLbl}</span><span />
      {log.sets.map((x, si) => {
        const p = prev?.sets[si] || prev?.sets[prev.sets.length - 1];
        return (
          <Fragment key={si}>
            <span className={'n' + (si === curSi ? ' cur' : '')}>{si + 1}</span>
            <span className="pv">{p ? `${p.kg || '–'} × ${p.reps || '–'}` : '—'}</span>
            <input className={'in' + (x.done ? ' ok' : '') + (si === curSi ? ' cur' : '')} inputMode="decimal" placeholder={sugKg(si) || '–'} value={x.kg} onChange={(e) => onKg(si, e.target.value)} />
            <input className={'in' + (x.done ? ' ok' : '')} inputMode="decimal" placeholder={sugReps(si) || '–'} value={x.reps} onChange={(e) => onReps(si, e.target.value)} />
            <button className={'ck' + (x.done ? ' on' : '')} aria-label={`Marcar série ${si + 1}`} onClick={() => onToggle(si)}><Icon name="check" size={18} stroke={3} /></button>
          </Fragment>
        );
      })}
    </div>
  );
}

// ---------- sessão ----------
export default function Session({ id }) {
  const { data, update } = useData();
  const route = useHashRoute();
  const s = data.sessions.find((x) => x.id === id);
  const [rest, setRest] = useRest(id);
  const [restFull, setRestFull] = useState(false);
  const [toast, setToast] = useState('');
  const [now, setNow] = useState(Date.now());
  const [info, setInfo] = useState(null);
  const [noteOpen, setNoteOpen] = useState(null);
  const fkey = 'mt:focus:' + id;
  const [focus, setFocusS] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(fkey)); } catch { return null; }
  });
  const setFocus = (f) => {
    setFocusS(f);
    try { f ? sessionStorage.setItem(fkey, JSON.stringify(f)) : sessionStorage.removeItem(fkey); } catch {}
  };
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
    const t = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!rest) setRestFull(false);
  }, [rest]);

  const st = s && workout ? wodState(workout, s, now) : null;
  useWodAlerts(paused || finished ? null : st, data.settings.countdown !== false);

  if (!s) return <div className="page"><Empty title="Treino não encontrado"><a className="btn" href="#/hoje">Voltar</a></Empty></div>;
  if (!workout) return <div className="page"><Empty title="O treino desta sessão foi removido"><a className="btn" href="#/hoje">Voltar</a></Empty></div>;
  if (route.sub === 'resumo') return <Summary s={s} workout={workout} plan={plan} />;

  const mut = (fn) => update((d) => fn(d.sessions.find((x) => x.id === id), d));
  const emptySets = (it) => Array.from({ length: Math.max(1, parseInt(it.sets, 10) || 1) }, () => ({ kg: '', reps: '', done: false }));
  const logOf = (it, ss) => {
    if (ss) {
      if (!ss.log[it.id]) ss.log[it.id] = { exerciseId: it.exerciseId, sets: emptySets(it) };
      return ss.log[it.id];
    }
    return s.log[it.id] || { exerciseId: it.exerciseId, sets: emptySets(it) };
  };
  const prevCache = {};
  const prevOf = (it) => (it.exerciseId in prevCache ? prevCache[it.exerciseId] : (prevCache[it.exerciseId] = lastLogFor(data, it.exerciseId, s.id)));
  const sugKg = (it, si) => {
    const l = logOf(it);
    const before = l.sets.slice(0, si).reverse().find((x) => x.kg !== '')?.kg;
    const p = prevOf(it);
    return before || l.sets.find((x) => x.kg !== '')?.kg || p?.sets[si]?.kg || p?.sets[p.sets.length - 1]?.kg || (String(it.load || '').match(/[\d.,]+/) || [''])[0];
  };
  const sugReps = (it, si) => targetReps(it, si) || prevOf(it)?.sets[si]?.reps || '';
  const exName = (it) => data.exercises.find((e) => e.id === it?.exerciseId)?.name || 'exercício';
  const itemAt = (p) => workout.blocks[p.bi]?.items[p.ii];
  const labelOf = (p) => (workout.blocks[p.bi].items.length > 1 ? `${workout.blocks[p.bi].label}${p.ii + 1}` : '');
  const doneN = (it) => logOf(it).sets.filter((x) => x.done).length;
  const flat = workout.blocks.flatMap((b, bi) => b.items.map((it, ii) => ({ bi, ii, it })));

  const elapsed = activeSeconds(s, now);
  let total = 0, doneCount = 0;
  for (const { it } of flat) {
    total += logOf(it).sets.length;
    doneCount += doneN(it);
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

  // próximo ponto a fazer: em blocos agrupados, o exercício com menos séries feitas (ordem da volta)
  const continueAt = () => {
    for (const [bi, b] of workout.blocks.entries()) {
      let best = null;
      b.items.forEach((it, ii) => {
        const l = logOf(it);
        const d = doneN(it);
        if (d < l.sets.length && (best == null || d < best.d)) best = { ii, d };
      });
      if (best) return { bi, ii: best.ii };
    }
    return null;
  };
  const resume = continueAt();
  const focusOk = focus && itemAt(focus);
  const expanded = focusOk ? focus : resume;
  const pending = (p) => p && doneN(itemAt(p)) < logOf(itemAt(p)).sets.length;
  const target = TIMED.includes(fmt) ? expanded || flat[0] : pending(expanded) ? expanded : resume;

  // após concluir: monta as informações da próxima série
  const infoFor = (to, justIt, justSi) => {
    if (!to) return null;
    const t = itemAt(to);
    const tl = logOf(t);
    const nsi = tl.sets.findIndex((x, k) => !x.done && !(t.id === justIt.id && k === justSi));
    if (nsi === -1) return null;
    const grouped = workout.blocks[to.bi].items.length > 1;
    return { name: exName(t), label: labelOf(to), si: nsi, of: tl.sets.length, kg: justIt.id === t.id ? logOf(justIt).sets[justSi]?.kg || sugKg(t, nsi) : sugKg(t, nsi), reps: sugReps(t, nsi), unit: t.unit, round: grouped };
  };

  const complete = (bi, ii, siArg) => {
    const b = workout.blocks[bi];
    const it = b.items[ii];
    const l0 = logOf(it);
    let si = siArg != null ? siArg : l0.sets.findIndex((x) => !x.done);
    if (si === -1) si = null;
    const cnt = (x) => doneN(x) + (x.id === it.id && si != null ? 1 : 0);
    const len = (x) => logOf(x).sets.length;
    if (!started) startWorkout();
    unlockAudio();
    vibrate(30);
    if (si != null)
      mut((ss) => {
        const l = logOf(it, ss);
        const set = l.sets[si];
        set.done = true;
        if (set.kg === '') set.kg = sugKg(it, si) || '';
        if (set.reps === '') set.reps = sugReps(it, si) || '';
        // tempo por volta nos blocos agrupados
        if (b.items.length > 1) {
          const el = Math.round(activeSeconds(ss));
          ss.roundMark = ss.roundMark || {};
          if (ss.roundMark[b.id] == null) ss.roundMark[b.id] = el;
          const rdone = Math.min(...b.items.map((x) => logOf(x, ss).sets.filter((y) => y.done).length));
          ss.roundTimes = ss.roundTimes || {};
          const arr = ss.roundTimes[b.id] || [];
          if (rdone > arr.length) {
            arr.push(Math.max(0, el - ss.roundMark[b.id]));
            ss.roundMark[b.id] = el;
            ss.roundTimes[b.id] = arr;
          }
        }
      });

    const grouped = b.items.length > 1;
    let to = null, restSec = 0, msg = '', round = 0;

    if (TIMED.includes(fmt)) {
      const pos = flat.findIndex((x) => x.bi === bi && x.ii === ii);
      const nx = (pos + 1) % flat.length;
      if (nx === 0 && fmt === 'amrap') mut((ss) => (ss.wodRounds = (ss.wodRounds || 0) + 1));
      to = { bi: flat[nx].bi, ii: flat[nx].ii };
    } else {
      const remaining = (x) => cnt(x) < len(x);
      if (grouped) {
        const r = cnt(it) - 1;
        const nextInRound = b.items.findIndex((x, j) => j > ii && cnt(x) <= r && remaining(x));
        if (nextInRound !== -1) {
          to = { bi, ii: nextInRound };
          restSec = b.items[ii].rest ? parseRest(b.items[ii].rest, 0) : 0;
        } else {
          const first = b.items.findIndex(remaining);
          restSec = fmt ? 0 : parseRest(b.rest || b.items[b.items.length - 1].rest, data.settings.defaultRest);
          round = r + 1;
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
        const order = [...flat.filter((x) => x.bi > bi), ...flat.filter((x) => x.bi < bi)];
        const nx = order.find((x) => x.it.id !== it.id && remaining(x.it));
        if (nx) {
          to = { bi: nx.bi, ii: nx.ii };
          msg = msg || (grouped ? `Bloco ${b.label} concluído!` : `${exName(it)} concluído!`);
        } else {
          restSec = 0;
          setRest(null);
          msg = 'Todas as séries concluídas! 💪';
          beep('end');
          vibrate([100, 60, 100, 60, 300]);
        }
      }
    }

    const next = infoFor(to, it, si);
    if (to) {
      // o que vem depois do próximo (para o descanso em tela cheia)
      const tpos = flat.findIndex((x) => x.bi === to.bi && x.ii === to.ii);
      const aft = flat.slice(tpos + 1).find((x) => doneN(x.it) < logOf(x.it).sets.length && x.it.id !== it.id);
      const after = aft ? `${exName(aft.it)}${sugKg(aft.it, doneN(aft.it)) ? ' · ' + sugKg(aft.it, doneN(aft.it)) + ' kg' : ''}` : '';
      if (restSec > 0) setRest({ end: Date.now() + restSec * 1000, total: restSec, next, after, round });
      else if (grouped && to.bi === bi && !TIMED.includes(fmt) && b.items.length <= 3 && !['circuito', 'giantset'].includes(b.methodId)) setRest({ kind: 'go', since: Date.now(), next });
      else setRest(null);
      setFocus(to);
    } else setFocus(null);
    if (msg) setToast(msg);
  };

  const toggleSet = (bi, ii, si) => {
    const it = workout.blocks[bi].items[ii];
    if (logOf(it).sets[si].done) mut((ss) => (logOf(it, ss).sets[si].done = false));
    else complete(bi, ii, si);
  };
  const setKg = (it, si, v) => mut((ss) => {
    const l = logOf(it, ss);
    const old = l.sets[si].kg;
    l.sets[si].kg = v;
    for (let j = si + 1; j < l.sets.length; j++) if (!l.sets[j].done && (l.sets[j].kg === '' || l.sets[j].kg === old)) l.sets[j].kg = v;
  });
  const setReps = (it, si, v) => mut((ss) => (logOf(it, ss).sets[si].reps = v));
  const addSet = (it) => mut((ss) => { const l = logOf(it, ss); l.sets.push({ kg: l.sets[l.sets.length - 1]?.kg || '', reps: '', done: false }); });
  const popSet = (it) => mut((ss) => { const l = logOf(it, ss); if (l.sets.length > 1 && !l.sets[l.sets.length - 1].done) l.sets.pop(); });
  const addRound = (b) => mut((ss) => b.items.forEach((it) => { const l = logOf(it, ss); l.sets.push({ kg: l.sets[l.sets.length - 1]?.kg || '', reps: '', done: false }); }));
  const popRound = (b) => mut((ss) => b.items.forEach((it) => { const l = logOf(it, ss); if (l.sets.length > 1 && !l.sets[l.sets.length - 1].done) l.sets.pop(); }));

  const finish = () => {
    if (!fmt && doneCount < total && !confirm(`Ainda há ${total - doneCount} séries não marcadas. Concluir mesmo assim?`)) return;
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
    setFocus(null);
    keepAwake(false);
    replaceHash('#/treino/' + id + '/resumo');
  };
  const discard = () => {
    if (!confirm('Descartar este registro de treino?')) return;
    update((d) => (d.sessions = d.sessions.filter((x) => x.id !== id)));
    window.location.hash = '#/hoje';
  };

  // contagem por exercício
  let exDone = 0, exPart = 0;
  for (const { it } of flat) {
    const d = doneN(it);
    if (d >= logOf(it).sets.length) exDone++;
    else if (d > 0) exPart++;
  }
  const exLeft = flat.length - exDone - exPart;

  // ---------- renderização dos blocos ----------
  const metaOf = (it) => {
    const p = prevOf(it);
    const ps = p?.sets.filter((x) => x.done) || [];
    const last = ps.length ? ps.reduce((a, x) => (toNum(x.kg) >= toNum(a.kg) ? x : a), ps[0]) : null;
    return `${prescription(it)}${last ? ` · última: ${last.kg ? last.kg + ' kg × ' : ''}${last.reps}` : it.load ? ` · ${it.load}` : ''}`;
  };
  const doneSummary = (it) => {
    const ds = logOf(it).sets.filter((x) => x.done);
    const top = ds.reduce((a, x) => (toNum(x.kg) >= toNum(a?.kg) ? x : a), ds[0]);
    return `${ds.length} séries${top ? ` · ${top.kg ? top.kg + ' kg × ' : ''}${top.reps}` : ''}`;
  };
  const isTarget = (bi, ii) => target && target.bi === bi && target.ii === ii;

  const renderExpanded = (bi, ii, it, b, badge) => {
    const l = logOf(it);
    const curSi = l.sets.findIndex((x) => !x.done);
    const restS = parseRest(it.rest || b.rest, data.settings.defaultRest);
    return (
      <>
        <SetTable
          it={it} log={l} prev={prevOf(it)} curSi={isTarget(bi, ii) ? curSi : -1}
          sugKg={(si) => sugKg(it, si)} sugReps={(si) => sugReps(it, si)}
          onKg={(si, v) => setKg(it, si, v)} onReps={(si, v) => setReps(it, si, v)} onToggle={(si) => toggleSet(bi, ii, si)}
        />
        {it.notes && <div className="note" style={{ marginTop: 8 }}>{it.notes}</div>}
        {noteOpen === it.id && <textarea rows={2} style={{ marginTop: 8 }} placeholder="Anotação deste exercício…" value={l.note || ''} onChange={(e) => mut((ss) => (logOf(it, ss).note = e.target.value))} />}
        {noteOpen !== it.id && l.note && <div className="note" style={{ marginTop: 8 }}>✎ {l.note}</div>}
        <div className="row gap6 exfoot">
          {!badge && <button className="lnk" onClick={() => addSet(it)}>+ Série</button>}
          {!badge && l.sets.length > 1 && !l.sets[l.sets.length - 1].done && <button className="lnk mut" onClick={() => popSet(it)}>− Série</button>}
          <span className="grow" />
          {!badge && !TIMED.includes(fmt) && <span className="sub">desc. {restTxt(restS)}</span>}
          <button className="lnk mut" onClick={() => setNoteOpen(noteOpen === it.id ? null : it.id)}>✎ Anotação</button>
        </div>
      </>
    );
  };

  const renderSingle = (b, bi) => {
    const it = b.items[0];
    const l = logOf(it);
    const d = doneN(it);
    const ok = d >= l.sets.length;
    const open = expanded && expanded.bi === bi && expanded.ii === 0;
    const n = flat.findIndex((x) => x.bi === bi) + 1;
    if (!open)
      return (
        <button key={b.id} className={'exc' + (ok ? ' done' : '')} onClick={() => setFocus({ bi, ii: 0 })}>
          <span className={'num' + (ok ? ' on' : d ? ' part' : '')}>{ok ? <Icon name="check" size={15} stroke={3} /> : d ? `${d}/${l.sets.length}` : n}</span>
          <span className="grow exc-t"><b>{exName(it)}</b><small>{ok || d ? doneSummary(it) : metaOf(it)}</small></span>
          <MethodBadge id={b.methodId} />
        </button>
      );
    return (
      <div key={b.id} className="exc cur">
        <div className="row gap10">
          <span className={'num ac' + (ok ? ' on' : '')}>{ok ? <Icon name="check" size={15} stroke={3} /> : n}</span>
          <div className="grow exc-t">
            <b style={{ fontSize: 17 }}>{exName(it)}</b>
            <small>Meta {prescription(it)}{it.load ? ` · ${it.load}` : ''}{it.rir ? ` · ${it.rir}` : ''}{it.cadence ? ` · cad. ${it.cadence}` : ''}</small>
          </div>
          <MethodBadge id={b.methodId} />
          <button className="icon-btn sm" onClick={() => setInfo(it.exerciseId)} aria-label="Ver exercício"><Icon name="info" size={20} /></button>
        </div>
        {renderExpanded(bi, 0, it, b)}
      </div>
    );
  };

  const blockHead = (b, m, extra) => {
    const rounds = Math.max(...b.items.map((x) => logOf(x).sets.length));
    const rd = Math.min(...b.items.map(doneN));
    const restS = parseRest(b.rest || b.items[b.items.length - 1].rest, data.settings.defaultRest);
    return (
      <div className="bh">
        <span className="mtag">{(m?.name || 'Bloco').toUpperCase()}</span>
        <b>{rd >= rounds ? `${rounds} voltas ✓` : `Volta ${rd + 1} de ${rounds}`}</b>
        <span className="grow" />
        {!TIMED.includes(fmt) && !fmt && <span className="sub">{extra || `descanso ${restTxt(restS)} após a volta`}</span>}
      </div>
    );
  };

  const renderPair = (b, bi, m) => {
    const rounds = Math.max(...b.items.map((x) => logOf(x).sets.length));
    const rd = Math.min(...b.items.map(doneN));
    const active = (resume?.bi === bi) || (expanded?.bi === bi);
    const restS = parseRest(b.rest || b.items[b.items.length - 1].rest, data.settings.defaultRest);
    return (
      <div key={b.id} className={'gblk' + (active ? ' act' : '')} style={{ '--g': m?.color || 'var(--ac)' }}>
        {blockHead(b, m)}
        {b.items.map((it, ii) => (
          <div key={it.id} className="gitem">
            <span className={'lt' + (isTarget(bi, ii) && active ? ' on' : doneN(it) >= logOf(it).sets.length ? ' ok' : '')}>{b.label}{ii + 1}</span>
            <button className="grow exc-t" onClick={() => setFocus({ bi, ii })}><b>{exName(it)}</b><small>{metaOf(it)}</small></button>
            <button className="icon-btn sm" onClick={() => setInfo(it.exerciseId)} aria-label="Ver exercício"><Icon name="info" size={18} /></button>
          </div>
        ))}
        <div className="ptab" style={{ gridTemplateColumns: `34px repeat(${b.items.length}, minmax(0, 1fr))` }}>
          <span className="h">#</span>
          {b.items.map((it, ii) => <span key={it.id} className="h c">{b.label}{ii + 1} · kg × {it.unit === 's' ? 'seg' : it.unit === 'm' ? 'm' : 'reps'}</span>)}
          {Array.from({ length: rounds }, (_, r) => (
            <Fragment key={r}>
              <span className={'vl' + (r === rd && active ? ' cur' : '')}>{r + 1}{r === rd && active ? ' ▸' : ''}</span>
              {b.items.map((it, ii) => {
                const x = logOf(it).sets[r];
                if (!x) return <span key={it.id} />;
                const now = isTarget(bi, ii) && r === doneN(it) && active;
                return (
                  <div key={it.id} className={'pc' + (x.done ? ' ok' : '') + (now ? ' now' : '')}>
                    <input inputMode="decimal" placeholder={sugKg(it, r) || '–'} value={x.kg} onChange={(e) => setKg(it, r, e.target.value)} aria-label={`${exName(it)} volta ${r + 1} kg`} />
                    <span>×</span>
                    <input inputMode="decimal" placeholder={sugReps(it, r) || '–'} value={x.reps} onChange={(e) => setReps(it, r, e.target.value)} aria-label={`${exName(it)} volta ${r + 1} reps`} />
                    <button className={'mck' + (x.done ? ' on' : '')} onClick={() => toggleSet(bi, ii, r)} aria-label="Marcar"><Icon name="check" size={13} stroke={3.5} /></button>
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
        <div className="row gap6 exfoot">
          <span className="sub">Ordem: {b.items.map((_, ii) => <b key={ii} style={{ color: 'var(--tx)' }}>{b.label}{ii + 1} → </b>)}{fmt ? '' : `descanso ${restTxt(restS)} → `}repete</span>
          <span className="grow" />
          <button className="lnk" onClick={() => addRound(b)}>+ volta</button>
          {rounds > 1 && <button className="lnk mut" onClick={() => popRound(b)}>−</button>}
        </div>
      </div>
    );
  };

  const renderRows = (b, bi, m) => {
    const rounds = Math.max(...b.items.map((x) => logOf(x).sets.length));
    const active = (resume?.bi === bi) || (expanded?.bi === bi);
    const open = expanded?.bi === bi ? expanded.ii : -1;
    return (
      <div key={b.id} className={'gblk' + (active ? ' act' : '')} style={{ '--g': m?.color || 'var(--ac)' }}>
        {blockHead(b, m)}
        {b.items.map((it, ii) => {
          const l = logOf(it);
          const d = doneN(it);
          const lastDoneSet = [...l.sets].reverse().find((x) => x.done);
          return (
            <div key={it.id} className={'grow-it' + (open === ii ? ' open' : '')}>
              <div className="gitem">
                <span className={'lt' + (isTarget(bi, ii) && active ? ' on' : d >= l.sets.length ? ' ok' : '')}>{b.label}{ii + 1}</span>
                <button className="grow exc-t" onClick={() => setFocus({ bi, ii })}>
                  <b>{exName(it)}</b>
                  <small>{lastDoneSet ? `V${d}: ${lastDoneSet.kg ? lastDoneSet.kg + ' kg × ' : ''}${lastDoneSet.reps}` : metaOf(it)}</small>
                </button>
                <span className="rdots">{Array.from({ length: rounds }, (_, r) => <i key={r} className={l.sets[r]?.done ? 'on' : ''} />)}</span>
                {open === ii && <button className="icon-btn sm" onClick={() => setInfo(it.exerciseId)} aria-label="Ver exercício"><Icon name="info" size={18} /></button>}
              </div>
              {open === ii && renderExpanded(bi, ii, it, b, true)}
            </div>
          );
        })}
        <div className="row gap6 exfoot">
          <span className="sub">Toque num exercício para ver e editar todas as voltas</span>
          <span className="grow" />
          <button className="lnk" onClick={() => addRound(b)}>+ volta</button>
          {rounds > 1 && <button className="lnk mut" onClick={() => popRound(b)}>−</button>}
        </div>
      </div>
    );
  };

  const renderCircuit = (b, bi, m) => {
    const rounds = Math.max(...b.items.map((x) => logOf(x).sets.length));
    const rd = Math.min(rounds - 1, Math.min(...b.items.map(doneN)));
    const allDone = b.items.every((x) => doneN(x) >= logOf(x).sets.length);
    const active = (resume?.bi === bi) || (expanded?.bi === bi);
    const restS = parseRest(b.rest || b.items[b.items.length - 1].rest, data.settings.defaultRest);
    const times = s.roundTimes?.[b.id] || [];
    return (
      <div key={b.id} className={'gblk circ' + (active ? ' act' : '')} style={{ '--g': m?.color || 'var(--ok)' }}>
        <div className="circ-top">
          <div className="row gap8">
            <span className="mtag">{(m?.name || 'Circuito').toUpperCase()}</span>
            <span className="grow" />
            <span className="sub">{b.items.length} estações{fmt ? '' : ` · ${restTxt(restS)} entre voltas`}</span>
          </div>
          <div className="row" style={{ alignItems: 'flex-end', marginTop: 8 }}>
            <div><div className="kl">Volta</div><div className="big">{allDone ? rounds : rd + 1}<small> / {rounds}</small></div></div>
            <span className="grow" />
            {allDone && <b style={{ color: 'var(--ok)' }}>✓ concluído</b>}
          </div>
          <div className="rbars">{Array.from({ length: rounds }, (_, r) => <i key={r} className={r < rd || allDone ? 'on' : r === rd ? 'half' : ''} />)}</div>
        </div>
        {!allDone && <div className="kl" style={{ margin: '12px 2px 6px' }}>Estações · volta {rd + 1}</div>}
        {!allDone && b.items.map((it, ii) => {
          const x = logOf(it).sets[rd];
          const prevR = rd > 0 ? logOf(it).sets[rd - 1] : prevOf(it)?.sets[rd];
          const isNow = isTarget(bi, ii) && active && x && !x.done;
          const showKg = it.unit !== 's' && it.unit !== 'm';
          return (
            <div key={it.id} className={'stn' + (x?.done ? ' done' : '') + (isNow ? ' now' : '')}>
              <button className={'num' + (x?.done ? ' on' : isNow ? ' ac' : '')} onClick={() => x && toggleSet(bi, ii, rd)} aria-label="Marcar estação">{x?.done ? <Icon name="check" size={15} stroke={3} /> : ii + 1}</button>
              <button className="grow exc-t" onClick={() => setFocus({ bi, ii })}>
                <b>{exName(it)}</b>
                <small>{x?.done ? `${x.kg ? x.kg + ' kg · ' : ''}${x.reps}${it.unit === 's' ? '"' : it.unit === 'm' ? ' m' : ' reps'}` : `meta ${targetReps(it, rd) || '–'}${it.unit === 's' ? '"' : it.unit === 'm' ? ' m' : ''}${it.load ? ' · ' + it.load : ''}`}</small>
              </button>
              {isNow && x ? (
                <span className="row gap6">
                  {showKg && <input className="in sm" inputMode="decimal" placeholder={sugKg(it, rd) || 'kg'} value={x.kg} onChange={(e) => setKg(it, rd, e.target.value)} aria-label="kg" />}
                  <input className="in sm" inputMode="decimal" placeholder={sugReps(it, rd) || '–'} value={x.reps} onChange={(e) => setReps(it, rd, e.target.value)} aria-label="reps" />
                </span>
              ) : prevR?.done || prevR?.reps ? (
                <span className="sub">{rd > 0 ? `V${rd}` : 'últ.'}: {prevR.kg ? prevR.kg + '×' : ''}{prevR.reps}</span>
              ) : null}
            </div>
          );
        })}
        <details className="rsum">
          <summary className="row gap8"><span className="sub">Resumo das voltas</span><span className="grow" /><span className="sub">{times.map((t, i) => `V${i + 1} ${fmtTime(t)}`).join(' · ')}</span><Icon name="chevdown" size={16} /></summary>
          {b.items.map((it) => (
            <div key={it.id} className="hrow"><span>{exName(it)}</span><span className="mut">{logOf(it).sets.map((x) => (x.done ? `${x.kg ? x.kg + '×' : ''}${x.reps}` : '·')).join('  ')}</span></div>
          ))}
          <div className="row gap6" style={{ marginTop: 8 }}>
            <button className="lnk" onClick={() => addRound(b)}>+ volta</button>
            {rounds > 1 && <button className="lnk mut" onClick={() => popRound(b)}>− volta</button>}
          </div>
        </details>
      </div>
    );
  };

  const viewOf = (b) => (b.items.length === 1 ? 'single' : ['circuito', 'giantset'].includes(b.methodId) || b.items.length >= 4 ? 'circuit' : b.items.length === 2 ? 'pair' : 'rows');

  // botão principal
  let mainLabel = '', mainAct = null;
  if (finished) {
    mainLabel = 'Ver resumo';
    mainAct = () => go('#/treino/' + id + '/resumo');
  } else if (!started && !doneCount) {
    mainLabel = 'Iniciar treino';
    mainAct = startWorkout;
  } else if (target && (TIMED.includes(fmt) || pending(target))) {
    const t = itemAt(target);
    const b = workout.blocks[target.bi];
    const si = doneN(t);
    const v = viewOf(b);
    if (TIMED.includes(fmt)) {
      const pos = flat.findIndex((x) => x.bi === target.bi && x.ii === target.ii);
      mainLabel = `Feito → ${exName(flat[(pos + 1) % flat.length].it)}`;
    } else if (v === 'circuit') {
      const nx = b.items.findIndex((x, j) => j > target.ii && doneN(x) <= si);
      mainLabel = nx !== -1 ? `Feito → ${exName(b.items[nx])}` : `Feito · fecha volta ${si + 1}`;
    } else if (v === 'single') mainLabel = `Concluir série ${si + 1}`;
    else mainLabel = `Concluir ${labelOf(target)} · V${si + 1}`;
    mainAct = () => complete(target.bi, target.ii, TIMED.includes(fmt) && !pending(target) ? null : si);
  } else {
    mainLabel = 'Concluir treino';
    mainAct = finish;
  }


  return (
    <div className="page session2">
      <div className="s2-top">
        <button className="icon-btn" onClick={() => go('#/hoje')} aria-label="Minimizar"><Icon name="chevdown" size={24} /></button>
        <div className="grow" style={{ minWidth: 0, textAlign: 'center' }}>
          <div className="s2-title ellipsis">{workout.name}{workout.subtitle ? ` · ${workout.subtitle}` : ''}</div>
          <div className={'s2-clock' + (paused ? ' paused' : '')}>{started ? `● ${fmtTime(elapsed)}` : fmtDate(s.date, { long: true })}{paused ? ' · pausado' : ''}</div>
        </div>
        <button className="lnk strong" onClick={finished ? () => go('#/treino/' + id + '/resumo') : finish}>{finished ? 'Resumo' : 'Concluir'}</button>
      </div>
      <div className="row gap8">
        <div className="bar grow" style={{ margin: 0 }}><div style={{ width: (total ? (doneCount / total) * 100 : 0) + '%' }} /></div>
        <b className="sub">{doneCount}/{total} séries</b>
      </div>
      <div className="row gap6 wrap">
        {exDone > 0 && <span className="tag" style={{ '--c': 'var(--ok)' }}>✓ {exDone} feito{exDone > 1 ? 's' : ''}</span>}
        {exPart > 0 && <span className="tag" style={{ '--c': 'var(--ac)' }}>{exPart} em andamento</span>}
        {exLeft > 0 && <span className="tag neutral">{exLeft} falta{exLeft > 1 ? 'm' : ''}</span>}
        {finished && <span className="tag" style={{ '--c': 'var(--ok)' }}>treino concluído</span>}
        {plan && <span className="sub grow" style={{ textAlign: 'right' }}>{plan.name}</span>}
      </div>
      {paused && <div className="note warn">Treino pausado — toque em Retomar para continuar.</div>}
      {fmt && <WodPanel st={st} workout={workout} s={s} mut={mut} data={data} />}

      {workout.blocks.map((b, bi) => {
        const m = data.methods.find((x) => x.id === b.methodId);
        const v = viewOf(b);
        if (v === 'single') return renderSingle(b, bi);
        if (v === 'pair') return renderPair(b, bi, m);
        if (v === 'rows') return renderRows(b, bi, m);
        return renderCircuit(b, bi, m);
      })}

      <div className="card">
        <div className="lbl">Anotações do treino</div>
        <textarea rows={2} placeholder="Como foi o treino? Dores, sensações, ajustes…" value={s.notes} onChange={(e) => mut((ss) => (ss.notes = e.target.value))} />
      </div>
      <div className="row center"><button className="btn ghost danger sm" onClick={discard}><Icon name="trash" size={15} /> Descartar registro</button></div>
      <div style={{ height: rest ? 200 : 100 }} />

      {!restFull && <RestBar rest={rest} setRest={setRest} countdown={data.settings.countdown !== false} onExpand={setRestFull} />}
      {restFull && <RestBar rest={rest} setRest={setRest} countdown={data.settings.countdown !== false} onExpand={setRestFull} full />}
      <div className="dock">
        {started && !finished && (
          <button className="btn ghost lg" onClick={togglePause}>
            <Icon name={paused ? 'play' : 'pause'} size={18} fill={paused ? 'currentColor' : undefined} stroke={paused ? 0 : 2.5} /> {paused ? 'Retomar' : 'Pausar'}
          </button>
        )}
        <button className={'btn lg grow' + (mainAct === finish && doneCount >= total ? ' pulse' : '')} onClick={mainAct}>
          {mainAct === startWorkout ? <Icon name="play" size={18} fill="currentColor" stroke={0} /> : <Icon name="check" size={18} stroke={3} />} <span className="ellipsis">{mainLabel}</span>
        </button>
      </div>
      {info && <ExerciseModal exerciseId={info} onClose={() => setInfo(null)} extra={(() => {
        const h = exerciseHistory(data, info).slice(-3).reverse();
        return h.length ? <div className="stack" style={{ gap: 4, marginTop: 10 }}><div className="kl">Últimas vezes</div>{h.map((x) => <div key={x.sessionId} className="hrow"><span>{fmtDate(x.date)}</span><span className="mut">{x.sets.map((y) => `${y.kg || 0}×${y.reps || 0}`).join('  ')}</span></div>)}</div> : null;
      })()} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

// ---------- resumo pós-treino ----------
function Summary({ s, workout, plan }) {
  const { data, update } = useData();
  const mut = (fn) => update((d) => fn(d.sessions.find((x) => x.id === s.id)));
  const prev = previousSession(data, s);
  const vol = sessionVolume(s);
  const pvol = prev ? sessionVolume(prev) : 0;
  const dv = pvol ? Math.round(((vol - pvol) / pvol) * 100) : null;
  let total = 0, done = 0;
  for (const k of Object.keys(s.log)) {
    total += s.log[k].sets.length;
    done += s.log[k].sets.filter((x) => x.done).length;
  }
  const recs = sessionRecords(data, s);
  const exName = (id) => data.exercises.find((e) => e.id === id)?.name || '—';
  const rows = [];
  for (const b of workout.blocks)
    for (const it of b.items) {
      const l = s.log[it.id];
      if (!l) continue;
      const ds = l.sets.filter((x) => x.done);
      if (!ds.length) continue;
      const top = Math.max(...ds.map((x) => toNum(x.kg)));
      const pl = prev?.log && Object.values(prev.log).find((x) => x.exerciseId === it.exerciseId);
      const ptop = pl ? Math.max(0, ...pl.sets.filter((x) => x.done).map((x) => toNum(x.kg))) : null;
      rows.push({ id: it.id, exId: it.exerciseId, top, n: ds.length, reps: ds.map((x) => x.reps).join('/'), diff: ptop != null && top ? top - ptop : null });
    }
  rows.sort((a, b) => (b.diff || 0) - (a.diff || 0));
  const st = plan ? (() => {
    const totalDays = daysBetween(plan.start, plan.end) + 1;
    return Math.min(Math.ceil(totalDays / 7), Math.max(1, Math.floor(daysBetween(plan.start, s.date) / 7) + 1));
  })() : null;
  const justNow = s.finishedAt && Date.now() - new Date(s.finishedAt).getTime() < 3600000;
  const load = sessionLoad(s);

  return (
    <div className="page summary">
      <div className="row between">
        <button className="icon-btn" onClick={() => go('#/hoje')} aria-label="Fechar"><Icon name="x" /></button>
        <a className="lnk" href={'#/treino/' + s.id}>Editar séries</a>
      </div>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 50 }}>{recs.length ? '🏆' : '💪'}</div>
        <h1>{justNow ? 'Treino concluído!' : 'Resumo do treino'}</h1>
        <div className="sub">{workout.name}{plan ? ` · ${plan.name}` : ' · avulso'}{st ? ` · semana ${st}` : ''} · {fmtDate(s.date, { long: true })}</div>
      </div>
      <div className="kpis">
        <div className="card kpi"><div className="kl">Duração</div><div className="kv">{s.duration != null ? fmtTime(s.duration) : '—'}</div></div>
        <div className="card kpi"><div className="kl">Volume</div><div className="kv">{vol.toLocaleString('pt-BR')} <small>kg</small>{dv != null && <small className={dv >= 0 ? 'ok-tx' : 'bad-tx'}>{dv >= 0 ? '+' : ''}{dv}%</small>}</div></div>
        <div className="card kpi"><div className="kl">Séries</div><div className="kv">{done} <small>/ {total}</small></div></div>
        <div className="card kpi"><div className="kl">Recordes</div><div className="kv ac-tx">{recs.length} {recs.length ? '🏆' : ''}</div></div>
      </div>
      {scoreLabel(workout, s) && <div className="note ok">Resultado: <b>{scoreLabel(workout, s)}</b></div>}
      {recs.length > 0 && (
        <div className="card" style={{ padding: '4px 14px' }}>
          {recs.map((r) => (
            <a key={r.exerciseId} className="li" href={'#/exercicio/' + r.exerciseId}>
              <span style={{ fontSize: 18 }}>🏆</span>
              <span className="grow"><b>{exName(r.exerciseId)}</b><small className="mut">novo 1RM estimado</small></span>
              <span style={{ textAlign: 'right' }}><b>{Math.round(r.value)} kg</b><small className="ok-tx" style={{ display: 'block' }}>+{Math.round((r.value - r.prev) * 10) / 10} kg</small></span>
            </a>
          ))}
        </div>
      )}
      {rows.length > 0 && (
        <div className="card" style={{ padding: '4px 14px' }}>
          <div className="kl" style={{ marginTop: 10 }}>{prev ? `Comparado com ${fmtDate(prev.date)}` : 'Cargas'}</div>
          {rows.map((r) => (
            <div key={r.id} className="li">
              <span className="grow"><b>{exName(r.exId)}</b></span>
              {r.diff == null ? <span className="mut">{r.top ? r.top + ' kg' : `${r.n} séries · ${r.reps}`}</span> : r.diff > 0 ? <b className="ok-tx">{r.top} kg (+{r.diff})</b> : r.diff < 0 ? <span className="bad-tx">{r.top} kg ({r.diff})</span> : <span className="mut">{r.top ? r.top + ' kg · ' : ''}igual à última</span>}
            </div>
          ))}
        </div>
      )}
      <div>
        <h2 className="sec">Como foi o treino? (esforço percebido)</h2>
        <div className="rpe">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <button key={n} className={Number(s.rpe) === n ? 'on' : ''} onClick={() => mut((ss) => (ss.rpe = n))}>{n}</button>)}
        </div>
        <div className="row between sub" style={{ marginTop: 4 }}><span>muito leve</span><span>máximo</span></div>
        <div className="card loadc" style={{ marginTop: 10 }}>
          <div className="grow"><div className="kl ac-tx">Carga da sessão</div><div className="sub">{Math.round(sessionMinutes(s))} min × RPE {s.rpe || `${DEFAULT_RPE} (estimado)`}</div></div>
          <b>{load} <small className="mut">UA</small></b>
        </div>
      </div>
      <div className="card">
        <div className="lbl">Anotação</div>
        <textarea rows={3} placeholder="Ombro incomodou, faltou energia, aumentar carga no próximo…" value={s.notes || ''} onChange={(e) => mut((ss) => (ss.notes = e.target.value))} />
      </div>
      <button className="btn lg block" onClick={() => go('#/hoje')}>Salvar treino</button>
    </div>
  );
}
