// Modelo de dados, valores padrão e regras de calendário.

export const uid = () =>
  Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-5);

export const DEFAULT_TYPES = [
  { id: 'mobilidade', name: 'Mobilidade', color: '#38bdf8' },
  { id: 'forca', name: 'Força', color: '#f43f5e' },
  { id: 'hipertrofia', name: 'Hipertrofia', color: '#ec4899' },
  { id: 'potencia', name: 'Potência', color: '#f59e0b' },
  { id: 'estabilidade', name: 'Estabilidade', color: '#a78bfa' },
  { id: 'core', name: 'Core', color: '#22c55e' },
  { id: 'cardio', name: 'Cardio', color: '#14b8a6' },
  { id: 'alongamento', name: 'Alongamento', color: '#60a5fa' },
  { id: 'liberacao', name: 'Liberação', color: '#94a3b8' }
];

export const DEFAULT_METHODS = [
  { id: 'simples', name: 'Simples', color: '#94a3b8', desc: 'Séries convencionais com descanso entre elas.' },
  { id: 'biset', name: 'Biset', color: '#38bdf8', desc: '2 exercícios em sequência, sem descanso entre eles.' },
  { id: 'triset', name: 'Triset', color: '#f97316', desc: '3 exercícios em sequência, sem descanso entre eles.' },
  { id: 'giantset', name: 'Giant set', color: '#ef4444', desc: '4 ou mais exercícios em sequência.' },
  { id: 'circuito', name: 'Circuito', color: '#22c55e', desc: 'Sequência de exercícios repetida por voltas.' },
  { id: 'superset', name: 'Superset', color: '#06b6d4', desc: 'Dois exercícios de grupos antagonistas em sequência.' },
  { id: 'dropset', name: 'Drop-set', color: '#e11d48', desc: 'Reduz a carga ao chegar à falha e continua.' },
  { id: 'restpause', name: 'Rest-pause', color: '#d946ef', desc: 'Pausas curtas dentro da mesma série.' },
  { id: 'piramide', name: 'Pirâmide', color: '#eab308', desc: 'Carga sobe (ou desce) a cada série.' },
  { id: 'emom', name: 'EMOM', color: '#14b8a6', desc: 'Every minute on the minute.' },
  { id: 'amrap', name: 'AMRAP', color: '#84cc16', desc: 'Máximo de repetições/voltas no tempo.' },
  { id: 'isometria', name: 'Isometria', color: '#8b5cf6', desc: 'Sustentação por tempo.' },
  { id: 'cluster', name: 'Cluster', color: '#0ea5e9', desc: 'Série dividida em mini-blocos.' },
  { id: 'intervalado', name: 'Intervalado', color: '#10b981', desc: 'Esforço e pausa alternados.' }
];

export const WORKOUT_COLORS = ['#c6f432', '#4cc9f0', '#f77f00', '#b388ff', '#ff5d73', '#38d39f', '#f7b801', '#60a5fa'];

export const UNITS = [
  { id: 'reps', label: 'reps', short: '' },
  { id: 's', label: 'segundos', short: '"' },
  { id: 'm', label: 'metros', short: 'm' }
];

// Formatos de treino (avulsos ou de planilha)
export const FORMATS = [
  { id: '', name: 'Tradicional', short: '', desc: 'Séries e repetições com descanso.' },
  { id: 'amrap', name: 'AMRAP', short: 'AMRAP', desc: 'Máximo de voltas/repetições no tempo.' },
  { id: 'emom', name: 'EMOM', short: 'EMOM', desc: 'A cada minuto (ou intervalo), um bloco de trabalho.' },
  { id: 'fortime', name: 'For Time', short: 'FOR TIME', desc: 'Completar tudo o mais rápido possível.' },
  { id: 'rft', name: 'RFT', short: 'RFT', desc: 'Rounds for time: N voltas no menor tempo.' },
  { id: 'tabata', name: 'Tabata', short: 'TABATA', desc: '20s de esforço / 10s de pausa × 8.' },
  { id: 'intervalado', name: 'Intervalado', short: 'INTERVALADO', desc: 'Esforço e pausa alternados, tempos livres.' }
];
export const formatOf = (w) => FORMATS.find((f) => f.id === (w?.format?.type || '')) || FORMATS[0];
export function formatLabel(w) {
  const f = w?.format;
  if (!f?.type) return '';
  const short = formatOf(w).short;
  if (f.type === 'amrap') return `${short} ${f.cap || 10}'`;
  if (f.type === 'emom') return `${short} ${f.cap || 10}'${f.interval && Number(f.interval) !== 60 ? ` (a cada ${f.interval}s)` : ''}`;
  if (f.type === 'fortime') return f.cap ? `${short} · cap ${f.cap}'` : short;
  if (f.type === 'rft') return `${f.rounds || 3} RFT${f.cap ? ` · cap ${f.cap}'` : ''}`;
  if (f.type === 'tabata') return `${short} ${f.rounds || 8}×${f.work || 20}/${f.rest || 10}`;
  if (f.type === 'intervalado') return `${f.rounds || 5}× ${f.work || 40}s/${f.rest || 20}s`;
  return short;
}

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAYS_LONG = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function emptyData() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    settings: { theme: 'lima', mode: 'dark', defaultRest: 60, sound: true, vibrate: true, countdown: true, notify: false, autoAdvance: true },
    types: DEFAULT_TYPES.map((t) => ({ ...t })),
    methods: DEFAULT_METHODS.map((m) => ({ ...m })),
    exercises: [],
    plans: [],
    workouts: [], // treinos avulsos (sem período)
    sessions: [],
    activities: [], // corrida, bike, natação…
    activePlanId: null
  };
}

// ---------- datas ----------
export const pad = (n) => String(n).padStart(2, '0');
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseISO = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (iso, n) => {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const todayISO = () => toISO(new Date());
export const weekday = (iso) => parseISO(iso).getDay();
export const fmtDate = (iso, opts = {}) => {
  if (!iso) return '';
  const d = parseISO(iso);
  if (opts.long) return `${WEEKDAYS_LONG[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}${opts.year ? '/' + d.getFullYear() : ''}`;
};
export const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
export const startOfWeek = (iso) => addDays(iso, -((weekday(iso) + 6) % 7)); // semana começa na segunda

// ---------- utilidades de domínio ----------
export const norm = (s) =>
  (s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export function methodForCount(n) {
  if (n <= 1) return 'simples';
  if (n === 2) return 'biset';
  if (n === 3) return 'triset';
  return 'circuito';
}

export function blockLabel(i) {
  let s = '';
  i += 1;
  while (i > 0) {
    const m = (i - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
}

// Reps alvo de uma série. "21/15/9" = uma meta por série; "8-10" = faixa (usa o primeiro número)
export function targetReps(it, si = 0) {
  const r = String(it?.reps || '').trim();
  if (r.includes('/')) {
    const p = r.split('/').map((x) => x.trim());
    return p[si] ?? p[p.length - 1];
  }
  return r.split(/[-–]/)[0].trim();
}

export function prescription(item) {
  const u = UNITS.find((x) => x.id === item.unit) || UNITS[0];
  const reps = item.reps ? `${item.reps}${u.short}` : '';
  if (!item.sets && !reps) return '';
  return `${item.sets || 1} × ${reps || '—'}`;
}

export function workoutStats(workout) {
  let ex = 0;
  let sets = 0;
  for (const b of workout.blocks) for (const it of b.items) {
    ex++;
    sets += Number(it.sets) || 0;
  }
  return { ex, sets, blocks: workout.blocks.length };
}

export function planStatus(plan, today = todayISO()) {
  if (plan.start && today < plan.start) return 'futura';
  if (plan.end && today > plan.end) return 'encerrada';
  return 'ativa';
}

export const PERIOD_LABEL = { ativa: 'no período', futura: 'futura', encerrada: 'encerrada' };

// Planilha ativa: a escolhida pelo usuário; senão, a que está no período. Planilhas desativadas nunca entram.
export function getActivePlan(data, today = todayISO()) {
  const plans = data.plans.filter((p) => !p.inactive);
  const byId = plans.find((p) => p.id === data.activePlanId);
  if (byId) return byId;
  return (
    plans.find((p) => planStatus(p, today) === 'ativa') ||
    [...plans].sort((a, b) => (b.start || '').localeCompare(a.start || ''))[0] ||
    null
  );
}

// Liga/desliga uma planilha como ativa (mutação de dados)
export function setPlanActive(d, id, on) {
  const p = d.plans.find((x) => x.id === id);
  if (!p) return;
  if (on) {
    p.inactive = false;
    d.activePlanId = id;
  } else {
    p.inactive = true;
    if (d.activePlanId === id) d.activePlanId = null;
  }
}

// ---------- calendário ----------
// Retorna Map<iso, Array<{workoutId, status, sessionId?}>>
// status: done | partial | missed | planned | today
export function buildSchedule(plan, sessions, today = todayISO()) {
  const map = new Map();
  const push = (iso, e) => {
    if (!map.has(iso)) map.set(iso, []);
    map.get(iso).push(e);
  };
  // treinos avulsos feitos aparecem como extras
  for (const s of sessions) if (!s.planId && s.date) push(s.date, { workoutId: s.workoutId, status: s.status === 'done' ? 'done' : 'partial', sessionId: s.id, extra: true, standalone: true });
  if (!plan || !plan.start || !plan.end) return map;
  const ps = sessions
    .filter((s) => s.planId === plan.id)
    .sort((a, b) => (a.date + (a.startedAt || '')).localeCompare(b.date + (b.startedAt || '')));
  const byDate = new Map();
  for (const s of ps) {
    if (!byDate.has(s.date)) byDate.set(s.date, []);
    byDate.get(s.date).push(s);
  }
  const sessionStatus = (s) => (s.status === 'done' ? 'done' : 'partial');
  // faltas só contam a partir do dia em que você começou a registrar
  const track = plan.trackFrom && plan.trackFrom > plan.start ? plan.trackFrom : plan.start;

  if ((plan.mode || 'fixed') === 'fixed') {
    for (let iso = plan.start; iso <= plan.end; iso = addDays(iso, 1)) {
      const wd = weekday(iso);
      const done = byDate.get(iso) || [];
      const used = new Set();
      for (const w of plan.workouts) {
        if (!(w.weekdays || []).includes(wd)) continue;
        const s = done.find((x) => x.workoutId === w.id && !used.has(x.id));
        if (s) {
          used.add(s.id);
          push(iso, { workoutId: w.id, status: sessionStatus(s), sessionId: s.id });
        } else {
          push(iso, { workoutId: w.id, status: iso < today ? (iso >= track ? 'missed' : 'unlogged') : iso === today ? 'today' : 'planned' });
        }
      }
      for (const s of done) if (!used.has(s.id)) push(iso, { workoutId: s.workoutId, status: sessionStatus(s), sessionId: s.id, extra: true });
    }
    // sessões fora do período
    for (const s of ps) if (s.date < plan.start || s.date > plan.end) push(s.date, { workoutId: s.workoutId, status: sessionStatus(s), sessionId: s.id, extra: true });
    return map;
  }

  // rodízio: segue a ordem dos treinos; faltas não avançam a sequência
  const order = plan.workouts.map((w) => w.id);
  if (!order.length) return map;
  const days = plan.rotationDays && plan.rotationDays.length ? plan.rotationDays : [1, 3, 5];
  let next = 0;
  for (let iso = plan.start; iso <= plan.end; iso = addDays(iso, 1)) {
    const done = byDate.get(iso) || [];
    if (iso < today) {
      if (done.length) {
        for (const s of done) {
          push(iso, { workoutId: s.workoutId, status: sessionStatus(s), sessionId: s.id });
          if (s.status === 'done') next = (order.indexOf(s.workoutId) + 1) % order.length;
        }
      } else if (days.includes(weekday(iso)) && iso >= track) {
        push(iso, { workoutId: null, status: 'missed' });
      }
    } else if (iso === today) {
      if (done.length) {
        for (const s of done) {
          push(iso, { workoutId: s.workoutId, status: sessionStatus(s), sessionId: s.id });
          if (s.status === 'done') next = (order.indexOf(s.workoutId) + 1) % order.length;
        }
      } else if (days.includes(weekday(iso))) {
        push(iso, { workoutId: order[next], status: 'today' });
        next = (next + 1) % order.length;
      }
    } else if (days.includes(weekday(iso))) {
      push(iso, { workoutId: order[next], status: 'planned' });
      next = (next + 1) % order.length;
    }
  }
  return map;
}

// Próximo treino sugerido no modo rodízio, independentemente do dia da semana
export function nextRotationWorkout(plan, sessions) {
  const order = plan.workouts.map((w) => w.id);
  const last = sessions
    .filter((s) => s.planId === plan.id && s.status === 'done')
    .sort((a, b) => (a.date + (a.startedAt || '')).localeCompare(b.date + (b.startedAt || '')))
    .pop();
  if (!last) return order[0];
  return order[(order.indexOf(last.workoutId) + 1) % order.length];
}

// ---------- histórico ----------
export function lastLogFor(data, exerciseId, excludeSessionId) {
  const ss = data.sessions
    .filter((s) => s.id !== excludeSessionId && s.log)
    .sort((a, b) => (b.date + (b.startedAt || '')).localeCompare(a.date + (a.startedAt || '')));
  for (const s of ss) {
    for (const k of Object.keys(s.log)) {
      const e = s.log[k];
      if (e.exerciseId === exerciseId && e.sets.some((x) => x.done)) return { session: s, sets: e.sets };
    }
  }
  return null;
}

export function exerciseHistory(data, exerciseId) {
  const out = [];
  for (const s of data.sessions) {
    if (!s.log) continue;
    for (const k of Object.keys(s.log)) {
      const e = s.log[k];
      if (e.exerciseId !== exerciseId) continue;
      const done = e.sets.filter((x) => x.done);
      if (!done.length) continue;
      const kgs = done.map((x) => parseFloat(String(x.kg).replace(',', '.')) || 0);
      const reps = done.map((x) => parseFloat(String(x.reps).replace(',', '.')) || 0);
      const best = Math.max(...kgs);
      const volume = done.reduce((a, x, i) => a + kgs[i] * reps[i], 0);
      out.push({ date: s.date, sessionId: s.id, sets: done, best, volume, maxReps: Math.max(...reps) });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function sessionVolume(s) {
  let v = 0;
  for (const k of Object.keys(s.log || {}))
    for (const x of s.log[k].sets)
      if (x.done) v += (parseFloat(String(x.kg).replace(',', '.')) || 0) * (parseFloat(String(x.reps).replace(',', '.')) || 0);
  return Math.round(v);
}

// Encontra o treino de uma sessão (planilha ou avulso)
export function findWorkout(data, s) {
  if (s.planId) {
    const plan = data.plans.find((p) => p.id === s.planId);
    return { plan, workout: plan?.workouts.find((w) => w.id === s.workoutId) };
  }
  return { plan: null, workout: (data.workouts || []).find((w) => w.id === s.workoutId) };
}
export const workoutAny = (data, plan, id) => plan?.workouts.find((w) => w.id === id) || (data.workouts || []).find((w) => w.id === id);

export const fmtTime = (sec) => {
  if (sec == null || sec === '' || isNaN(sec)) return '';
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ':' + pad(m) : m) + ':' + pad(s);
};
export const parseTime = (v) => {
  const p = String(v || '').trim().split(':').map(Number);
  if (p.some(isNaN) || !p.length || String(v).trim() === '') return null;
  return p.reduce((a, x) => a * 60 + x, 0);
};

export function scoreLabel(w, s) {
  const sc = s?.score;
  if (!sc) return '';
  const t = w?.format?.type;
  if ((t === 'fortime' || t === 'rft') && sc.time != null) return fmtTime(sc.time) + (sc.text ? ` · ${sc.text}` : '');
  if (t === 'amrap' && (sc.rounds || sc.reps)) return `${sc.rounds || 0} voltas${sc.reps ? ` + ${sc.reps} reps` : ''}`;
  return sc.text || '';
}
// Melhor resultado: menor tempo (for time/RFT) ou mais voltas+reps (AMRAP)
export function bestSession(w, sessions) {
  const t = w?.format?.type;
  const ss = sessions.filter((s) => s.workoutId === w.id && s.status === 'done' && s.score);
  if (t === 'fortime' || t === 'rft') return ss.filter((s) => s.score.time != null).sort((a, b) => a.score.time - b.score.time)[0];
  if (t === 'amrap') return ss.sort((a, b) => (b.score.rounds || 0) * 1000 + (b.score.reps || 0) - ((a.score.rounds || 0) * 1000 + (a.score.reps || 0)))[0];
  return null;
}

// Tempo ativo do treino em segundos (desconta pausas)
export function activeSeconds(s, now = Date.now()) {
  if (!s?.startedAt) return 0;
  if (s.finishedAt && s.duration != null) return s.duration;
  const end = s.finishedAt ? new Date(s.finishedAt).getTime() : now;
  const paused = (s.pausedMs || 0) + (s.pausedAt && !s.finishedAt ? now - s.pausedAt : 0);
  return Math.max(0, (end - new Date(s.startedAt).getTime() - paused) / 1000);
}

export function newSession(plan, workout, date) {
  const log = {};
  for (const b of workout.blocks)
    for (const it of b.items) {
      const n = Math.max(1, parseInt(it.sets, 10) || 1);
      log[it.id] = {
        exerciseId: it.exerciseId,
        sets: Array.from({ length: n }, () => ({ kg: '', reps: '', done: false }))
      };
    }
  return {
    id: uid(),
    planId: plan ? plan.id : null,
    workoutId: workout.id,
    date,
    createdAt: new Date().toISOString(),
    startedAt: null, // o relógio só começa ao tocar em "Iniciar"
    pausedMs: 0,
    pausedAt: null,
    finishedAt: null,
    status: 'in_progress',
    notes: '',
    log
  };
}

// ---------- atividades (corrida, bike, natação…) ----------
// distância sempre guardada em km; natação é exibida em metros
export const SPORTS = [
  { id: 'corrida', name: 'Corrida', icon: '🏃', color: '#4cc9f0', pace: 'km', dist: true, elev: true },
  { id: 'bike', name: 'Bike', icon: '🚴', color: '#f7b801', pace: 'speed', dist: true, elev: true, power: true },
  { id: 'natacao', name: 'Natação', icon: '🏊', color: '#b388ff', pace: '100m', dist: true, meters: true },
  { id: 'trilha', name: 'Trilha', icon: '🥾', color: '#38d39f', pace: 'km', dist: true, elev: true },
  { id: 'caminhada', name: 'Caminhada', icon: '🚶', color: '#60a5fa', pace: 'km', dist: true, elev: true },
  { id: 'outro', name: 'Outro', icon: '⚡', color: '#ff5d73', named: true }
];
export const STRENGTH = { id: 'musculacao', name: 'Musculação', icon: '🏋️', color: '#c6f432' };
export const ACTIVITY_KINDS = ['Leve', 'Intervalado', 'Longo', 'Prova'];
export const sportOf = (id) => SPORTS.find((x) => x.id === id) || SPORTS[SPORTS.length - 1];
export const activityName = (a) => (a.sport === 'outro' && a.name ? a.name : sportOf(a.sport).name);

// pace: segundos por km (ou por 100 m na natação); bike: km/h
export function paceOf(a) {
  const sp = sportOf(a.sport);
  const d = Number(a.distance) || 0;
  if (!d || !a.duration) return null;
  if (sp.pace === 'speed') return { v: (d / (a.duration / 3600)).toFixed(1).replace('.', ','), u: 'km/h' };
  if (sp.pace === '100m') return { v: fmtTime(a.duration / (d * 10)), u: '/100 m' };
  if (sp.pace === 'km') return { v: fmtTime(a.duration / d), u: '/km' };
  return null;
}
export const fmtDist = (a) => {
  const d = Number(a.distance) || 0;
  if (!d) return '';
  return sportOf(a.sport).meters ? `${Math.round(d * 1000).toLocaleString('pt-BR')} m` : `${d.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} km`;
};
export const fmtDur = (sec) => {
  sec = Math.round(sec || 0);
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? `${h}h${pad(m)}` : `${m} min`;
};

// ---------- carga (sRPE = minutos × esforço percebido) ----------
export const DEFAULT_RPE = 6; // usado quando o treino não tem RPE registrado
export function sessionMinutes(s) {
  if (s.duration != null) return s.duration / 60;
  if (s.startedAt && s.finishedAt) return activeSeconds(s) / 60;
  let sets = 0;
  for (const k of Object.keys(s.log || {})) sets += s.log[k].sets.filter((x) => x.done).length;
  return sets * 2.5;
}
export const sessionLoad = (s) => Math.round(sessionMinutes(s) * (Number(s.rpe) || DEFAULT_RPE));
export const activityLoad = (a) => Math.round(((a.duration || 0) / 60) * (Number(a.rpe) || 5));

// Todas as sessões concluídas e atividades como "eventos de treino" comparáveis
export function trainingEvents(data) {
  const out = [];
  for (const s of data.sessions) {
    if (s.status !== 'done') continue;
    out.push({ kind: 'session', id: s.id, date: s.date, sport: 'musculacao', min: sessionMinutes(s), load: sessionLoad(s), km: 0, ref: s });
  }
  for (const a of data.activities || [])
    out.push({ kind: 'activity', id: a.id, date: a.date, sport: a.sport, min: (a.duration || 0) / 60, load: activityLoad(a), km: Number(a.distance) || 0, ref: a });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export function weekTotals(events, from, to) {
  const ev = events.filter((e) => e.date >= from && e.date <= to);
  return {
    count: ev.length,
    min: ev.reduce((a, e) => a + e.min, 0),
    load: ev.reduce((a, e) => a + e.load, 0),
    km: ev.filter((e) => e.sport !== 'natacao').reduce((a, e) => a + e.km, 0)
  };
}

// relação aguda:crônica — carga dos últimos 7 dias ÷ média semanal dos últimos 28
export function acwr(events, today = todayISO()) {
  const a = weekTotals(events, addDays(today, -6), today).load;
  const c = weekTotals(events, addDays(today, -27), today).load / 4;
  if (!c) return null;
  return { ratio: a / c, acute: a, chronic: c };
}

// ---------- força ----------
export const toNum = (v) => parseFloat(String(v ?? '').replace(',', '.')) || 0;
// 1RM estimado (Epley); só faz sentido para cargas com até ~12 repetições
export function e1rm(kg, reps) {
  kg = toNum(kg);
  reps = toNum(reps);
  if (!kg || !reps) return 0;
  if (reps === 1) return kg;
  return kg * (1 + Math.min(reps, 12) / 30);
}
export const bestE1rm = (sets) => Math.max(0, ...sets.filter((x) => x.done).map((x) => e1rm(x.kg, x.reps)));

// Recordes de uma sessão comparados ao histórico anterior a ela
export function sessionRecords(data, s) {
  const recs = [];
  const prior = data.sessions.filter((x) => x.id !== s.id && x.log && (x.date < s.date || (x.date === s.date && (x.startedAt || '') < (s.startedAt || ''))));
  for (const k of Object.keys(s.log || {})) {
    const e = s.log[k];
    const cur = bestE1rm(e.sets);
    if (!cur) continue;
    let prev = 0;
    for (const p of prior) for (const kk of Object.keys(p.log)) if (p.log[kk].exerciseId === e.exerciseId) prev = Math.max(prev, bestE1rm(p.log[kk].sets));
    if (prev && cur > prev + 0.01) recs.push({ exerciseId: e.exerciseId, value: cur, prev });
  }
  return recs;
}

// Sessão anterior do mesmo treino (para comparar)
export function previousSession(data, s) {
  return data.sessions
    .filter((x) => x.id !== s.id && x.workoutId === s.workoutId && x.status === 'done' && (x.date + (x.startedAt || '')) < (s.date + (s.startedAt || 'z')))
    .sort((a, b) => (b.date + (b.startedAt || '')).localeCompare(a.date + (a.startedAt || '')))[0];
}

// Parse de arquivo GPX (Strava, Garmin…): distância, duração, elevação e FC média
export function parseGPX(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const pts = [...doc.getElementsByTagName('trkpt')];
  if (!pts.length) throw new Error('nenhum ponto de trajeto encontrado');
  const R = 6371;
  const rad = (x) => (x * Math.PI) / 180;
  let dist = 0, up = 0, hrSum = 0, hrN = 0, prev = null;
  const times = [];
  for (const p of pts) {
    const lat = Number(p.getAttribute('lat')), lon = Number(p.getAttribute('lon'));
    const ele = Number(p.getElementsByTagName('ele')[0]?.textContent);
    const t = p.getElementsByTagName('time')[0]?.textContent;
    if (t) times.push(new Date(t).getTime());
    const hrEl = [...p.getElementsByTagName('*')].find((n) => n.localName === 'hr');
    if (hrEl) { hrSum += Number(hrEl.textContent) || 0; hrN++; }
    if (prev) {
      const dLat = rad(lat - prev.lat), dLon = rad(lon - prev.lon);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(prev.lat)) * Math.cos(rad(lat)) * Math.sin(dLon / 2) ** 2;
      dist += 2 * R * Math.asin(Math.sqrt(a));
      if (!isNaN(ele) && !isNaN(prev.ele) && ele > prev.ele) up += ele - prev.ele;
    }
    prev = { lat, lon, ele };
  }
  const type = (doc.getElementsByTagName('type')[0]?.textContent || '').toLowerCase();
  const sport = /bik|cycl|ride/.test(type) ? 'bike' : /swim/.test(type) ? 'natacao' : /hik/.test(type) ? 'trilha' : /walk/.test(type) ? 'caminhada' : /run/.test(type) ? 'corrida' : '';
  const start = times.length ? new Date(times[0]) : null;
  return {
    sport,
    distance: Math.round(dist * 100) / 100,
    duration: times.length > 1 ? Math.round((times[times.length - 1] - times[0]) / 1000) : null,
    elevation: Math.round(up) || '',
    hr: hrN ? Math.round(hrSum / hrN) : '',
    date: start ? toISO(start) : null,
    time: start ? `${pad(start.getHours())}:${pad(start.getMinutes())}` : null
  };
}
