import { useState } from 'react';
import { useData } from '../store.jsx';
import { formatLabel, prescription, workoutStats } from '../model.js';
import { ExerciseModal, Icon, MethodBadge, TypeTags, hasMedia } from './ui.jsx';

// Lista dos blocos/exercícios de um treino (somente leitura)
export default function WorkoutPreview({ workout, compact }) {
  const { data } = useData();
  const [open, setOpen] = useState(null);
  const exName = (id) => data.exercises.find((e) => e.id === id);
  return (
    <div className="wprev">
      {workout.blocks.map((b) => {
        const grouped = b.items.length > 1;
        const m = data.methods.find((x) => x.id === b.methodId);
        return (
          <div key={b.id} className={'blk' + (grouped ? ' grouped' : '')} style={grouped ? { '--g': m?.color || 'var(--line)' } : undefined}>
            <div className="blk-h">
              <span className="blk-l">{b.label}</span>
              <MethodBadge id={b.methodId} extra={b.rest ? `desc. ${b.rest}` : ''} />
            </div>
            {b.items.map((it) => {
              const ex = exName(it.exerciseId);
              return (
                <button key={it.id} className="exrow" onClick={() => setOpen(it.exerciseId)}>
                  <span className={'thumb' + (hasMedia(ex) ? ' has' : '')}><Icon name="play" size={14} fill="currentColor" stroke={0} /></span>
                  <span className="exrow-t">
                    <b>{ex?.name || '—'}</b>
                    <small>
                      {prescription(it)}
                      {it.load ? ` · ${it.load}` : ''}
                      {it.notes ? ` · ${it.notes}` : ''}
                    </small>
                  </span>
                  {!compact && <span className="exrow-tags"><TypeTags ids={ex?.typeIds} small /></span>}
                </button>
              );
            })}
          </div>
        );
      })}
      {open && <ExerciseModal exerciseId={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

// Prévia resumida de um treino: formato, métodos, tipos e números; lista completa sob demanda
export function WorkoutSummary({ workout }) {
  const { data } = useData();
  const [show, setShow] = useState(false);
  const st = workoutStats(workout);
  const methods = new Map();
  const types = new Map();
  for (const b of workout.blocks) {
    if (b.methodId && b.methodId !== 'simples') methods.set(b.methodId, (methods.get(b.methodId) || 0) + 1);
    for (const it of b.items) {
      const ex = data.exercises.find((e) => e.id === it.exerciseId);
      for (const t of ex?.typeIds || []) types.set(t, (types.get(t) || 0) + 1);
    }
  }
  const topTypes = [...types.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id]) => id);
  return (
    <div className="wsum">
      {workout.description && <div className="sub clamp2">{workout.description}</div>}
      <div className="row gap6 wrap">
        {formatLabel(workout) && <span className="fbadge">{formatLabel(workout)}</span>}
        {[...methods.entries()].map(([id, n]) => {
          const m = data.methods.find((x) => x.id === id);
          return m ? <span key={id} className="mbadge" style={{ background: m.color }}>{m.name.toUpperCase()}{n > 1 ? ` ×${n}` : ''}</span> : null;
        })}
        <TypeTags ids={topTypes} small />
      </div>
      <div className="row between gap8 wrap">
        <span className="sub">{st.ex} exercícios · {st.sets} séries · {st.blocks} blocos</span>
        <button className="btn xs ghost" onClick={() => setShow((v) => !v)}>{show ? 'Ocultar exercícios' : 'Ver exercícios'}</button>
      </div>
      {show && <WorkoutPreview workout={workout} compact />}
    </div>
  );
}
