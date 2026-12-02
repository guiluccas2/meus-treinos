import { useMemo, useState } from 'react';
import { useData } from '../store.jsx';
import { bestSession, fmtDate, formatLabel, scoreLabel, todayISO, uid, WORKOUT_COLORS, workoutStats } from '../model.js';
import { TEMPLATES, buildFromTemplate } from '../benchmarks.js';
import { Empty, Icon, Modal, go, useHashRoute } from '../components/ui.jsx';
import Plans from './Plans.jsx';
import Library from './Library.jsx';
import { useStartWorkout } from './Today.jsx';

const LS_TAB = 'mt:wtab';

export function cloneWorkout(w) {
  const c = structuredClone(w);
  c.id = uid();
  c.blocks.forEach((b) => {
    b.id = uid();
    b.items.forEach((it) => (it.id = uid()));
  });
  return c;
}

function TemplatesModal({ onClose }) {
  const { data, update } = useData();
  const [added, setAdded] = useState({});
  const cats = [...new Set(TEMPLATES.map((t) => t.category))];
  const add = (t, i) => {
    let id;
    update((d) => {
      if (!d.workouts) d.workouts = [];
      const w = buildFromTemplate(d, t, d.workouts.length + i);
      d.workouts.push(w);
      id = w.id;
    });
    setAdded((a) => ({ ...a, [t.name]: id }));
  };
  return (
    <Modal title="Modelos de treinos" onClose={onClose} wide>
      <p className="sub" style={{ marginTop: 0 }}>Benchmarks clássicos e formatos prontos. Depois de adicionar, você pode ajustar cargas, reps e exercícios.</p>
      {cats.map((c) => (
        <div key={c} className="stack" style={{ marginBottom: 16 }}>
          <div className="kl">{c}</div>
          {TEMPLATES.filter((t) => t.category === c).map((t, i) => {
            const exists = (data.workouts || []).some((w) => w.name === t.name);
            return (
              <div key={t.name} className="tpl">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b>{t.name}</b> <span className="fbadge">{formatLabel(t)}</span>
                  <div className="sub">{t.description}</div>
                  <div className="sub">{t.blocks.flat().map((x) => `${x[2].replace(/\//g, '-')}${x[3] === 'm' ? 'm' : x[3] === 's' ? 's' : ''} ${x[0]}`).join(' · ')}</div>
                </div>
                {added[t.name] ? (
                  <a className="btn sm ghost" href={'#/avulso/' + added[t.name]} onClick={onClose}>✓ Abrir</a>
                ) : (
                  <button className="btn sm" onClick={() => add(t, i)}>{exists ? '+ Outra cópia' : '+ Adicionar'}</button>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </Modal>
  );
}

function Standalone() {
  const { data, update } = useData();
  const route = useHashRoute();
  const start = useStartWorkout();
  const [filter, setFilter] = useState('');
  const [q, setQ] = useState('');
  const list = data.workouts || [];
  const tags = useMemo(() => [...new Set(list.map((w) => w.category || formatLabel(w).split(' ')[0]).filter(Boolean))], [list]);
  const shown = list.filter((w) => (!filter || w.category === filter || formatLabel(w).startsWith(filter)) && (!q || w.name.toLowerCase().includes(q.toLowerCase())));

  const create = () => {
    const w = { id: uid(), name: 'Novo treino', subtitle: '', category: '', description: '', color: WORKOUT_COLORS[list.length % WORKOUT_COLORS.length], format: { type: '' }, blocks: [] };
    update((d) => {
      if (!d.workouts) d.workouts = [];
      d.workouts.push(w);
    });
    go('#/avulso/' + w.id);
  };

  return (
    <>
      <div className="ph">
        <div><div className="sub">Treinos avulsos não têm data: faça quando quiser (AMRAP, EMOM, For Time, Tabata, benchmarks…)</div></div>
        <div className="row gap8 wrap">
          <a className="btn ghost" href="#/treinos/avulsos/modelos"><Icon name="fire" size={18} /> Modelos e benchmarks</a>
          <button className="btn" onClick={create}><Icon name="plus" size={18} /> Novo treino avulso</button>
        </div>
      </div>
      {list.length > 0 && (
        <div className="row gap6 wrap">
          {list.length > 6 && <input className="search" placeholder="Buscar treino…" value={q} onChange={(e) => setQ(e.target.value)} />}
          {tags.length > 1 && (
            <div className="chips-f">
              <button className={'chip' + (!filter ? ' on' : '')} onClick={() => setFilter('')}>Todos</button>
              {tags.map((t) => <button key={t} className={'chip' + (filter === t ? ' on' : '')} onClick={() => setFilter(filter === t ? '' : t)}>{t}</button>)}
            </div>
          )}
        </div>
      )}
      {!list.length && (
        <Empty title="Nenhum treino avulso" icon="fire">
          <p>Crie um treino do zero ou comece por um benchmark (Fran, Murph, Cindy…).</p>
          <div className="row gap8 center wrap">
            <a className="btn" href="#/treinos/avulsos/modelos">Ver modelos</a>
            <button className="btn ghost" onClick={create}>Criar do zero</button>
          </div>
        </Empty>
      )}
      <div className="wgrid">
        {shown.map((w) => {
          const ss = data.sessions.filter((s) => s.workoutId === w.id && s.status === 'done').sort((a, b) => b.date.localeCompare(a.date));
          const best = bestSession(w, data.sessions);
          const st = workoutStats(w);
          const exNames = w.blocks.flatMap((b) => b.items.map((it) => data.exercises.find((e) => e.id === it.exerciseId)?.name)).filter(Boolean);
          return (
            <div key={w.id} className="card acard" style={{ '--w': w.color }}>
              <a href={'#/avulso/' + w.id} className="acard-t">
                <div className="row gap6 wrap">
                  {formatLabel(w) && <span className="fbadge">{formatLabel(w)}</span>}
                  {w.category && <span className="tag neutral sm">{w.category}</span>}
                </div>
                <h2 style={{ margin: '6px 0 2px' }}>{w.name}</h2>
                {w.description && <div className="sub clamp2">{w.description}</div>}
                <div className="sub clamp2">{exNames.join(' · ') || 'Sem exercícios'} · {st.ex} ex.</div>
              </a>
              <div className="sub" style={{ marginTop: 8 }}>
                {ss.length ? `Feito ${ss.length}× · última vez ${fmtDate(ss[0].date)}` : 'Ainda não realizado'}
                {best && <> · <b className="ac-tx">Melhor: {scoreLabel(w, best)}</b></>}
              </div>
              <div className="row gap6 wrap" style={{ marginTop: 10 }}>
                <button className="btn sm" onClick={() => start(null, w, todayISO())} disabled={!st.ex}><Icon name="play" size={14} fill="currentColor" stroke={0} /> Fazer agora</button>
                <a className="btn sm ghost" href={'#/avulso/' + w.id}><Icon name="edit" size={15} /> Editar</a>
                <button className="btn sm ghost" title="Duplicar" onClick={() => {
                  const c = cloneWorkout(w);
                  c.name = w.name + ' (cópia)';
                  update((d) => d.workouts.push(c));
                }}><Icon name="copy" size={15} /></button>
                <button className="btn sm ghost danger" title="Excluir" onClick={() => {
                  if (!confirm(`Excluir o treino "${w.name}"${ss.length ? ` e seus ${ss.length} registros` : ''}?`)) return;
                  update((d) => {
                    d.workouts = d.workouts.filter((x) => x.id !== w.id);
                    d.sessions = d.sessions.filter((s) => !(s.workoutId === w.id && !s.planId));
                  });
                }}><Icon name="trash" size={15} /></button>
              </div>
            </div>
          );
        })}
      </div>
      {route.sub === 'modelos' && <TemplatesModal onClose={() => go('#/treinos/avulsos')} />}
    </>
  );
}

export default function Workouts() {
  const route = useHashRoute();
  const TABS = ['planilhas', 'avulsos', 'exercicios'];
  let tab = route.page === 'planilhas' ? 'planilhas' : route.page === 'exercicios' ? 'exercicios' : route.id;
  if (!TABS.includes(tab)) {
    try { tab = localStorage.getItem(LS_TAB) || 'planilhas'; } catch { tab = 'planilhas'; }
    if (!TABS.includes(tab)) tab = 'planilhas';
  }
  const setTab = (t) => {
    try { localStorage.setItem(LS_TAB, t); } catch {}
    go('#/treinos/' + t);
  };
  return (
    <div className="page">
      <h1>Treinos</h1>
      <div className="seg big">
        <button className={tab === 'planilhas' ? 'on' : ''} onClick={() => setTab('planilhas')}>Planilhas</button>
        <button className={tab === 'avulsos' ? 'on' : ''} onClick={() => setTab('avulsos')}>Avulsos</button>
        <button className={tab === 'exercicios' ? 'on' : ''} onClick={() => setTab('exercicios')}>Exercícios</button>
      </div>
      {tab === 'planilhas' ? <Plans /> : tab === 'exercicios' ? <Library embedded /> : <Standalone />}
    </div>
  );
}
