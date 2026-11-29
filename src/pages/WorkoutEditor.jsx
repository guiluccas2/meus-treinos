import { useData } from '../store.jsx';
import { formatLabel, todayISO } from '../model.js';
import { Empty, Icon, go } from '../components/ui.jsx';
import WorkoutBody, { relabel } from '../components/WorkoutBody.jsx';
import { useStartWorkout } from './Today.jsx';
import { cloneWorkout } from './Workouts.jsx';

// Editor de treino avulso (sem período)
export default function WorkoutEditor({ id }) {
  const { data, update } = useData();
  const start = useStartWorkout();
  const w = (data.workouts || []).find((x) => x.id === id);
  if (!w) return <div className="page"><Empty title="Treino não encontrado"><a className="btn" href="#/treinos/avulsos">Voltar</a></Empty></div>;
  const muW = (fn) => update((d) => {
    const ww = d.workouts.find((x) => x.id === id);
    fn(ww, d);
    relabel(ww);
  });
  const done = data.sessions.filter((s) => s.workoutId === id && !s.planId && s.status === 'done').length;
  return (
    <div className="page">
      <div className="ph">
        <div style={{ flex: 1, minWidth: 0 }}>
          <a className="sub backlink" href="#/treinos/avulsos">‹ Treinos avulsos</a>
          <h1 className="ellipsis">{w.name}</h1>
          <div className="sub">{formatLabel(w) || 'Tradicional'}{w.category ? ` · ${w.category}` : ''} · feito {done}×</div>
        </div>
        <button className="btn" onClick={() => start(null, w, todayISO())} disabled={!w.blocks.length}>
          <Icon name="play" size={16} fill="currentColor" stroke={0} /> Fazer agora
        </button>
      </div>
      <WorkoutBody
        w={w}
        muW={muW}
        category
        actions={
          <>
            <button className="btn xs ghost" onClick={() => {
              const c = cloneWorkout(w);
              c.name = w.name + ' (cópia)';
              update((d) => d.workouts.push(c));
              go('#/avulso/' + c.id);
            }}><Icon name="copy" size={14} /> Duplicar</button>
            <button className="btn xs ghost danger" onClick={() => {
              if (!confirm(`Excluir "${w.name}"${done ? ` e seus ${done} registros` : ''}?`)) return;
              update((d) => {
                d.workouts = d.workouts.filter((x) => x.id !== id);
                d.sessions = d.sessions.filter((s) => !(s.workoutId === id && !s.planId));
              });
              go('#/treinos/avulsos');
            }}><Icon name="trash" size={14} /> Excluir</button>
          </>
        }
      />
    </div>
  );
}
