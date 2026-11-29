import { useEffect, useState } from 'react';
import { useData } from '../store.jsx';
import { blockLabel, FORMATS, formatOf, methodForCount, norm, uid, UNITS, WORKOUT_COLORS, workoutStats } from '../model.js';
import { ExerciseModal, Field, Icon, WeekdayPicker, hasMedia } from './ui.jsx';

const AUTO = ['simples', 'biset', 'triset', 'circuito'];
export const newItem = (exerciseId = '') => ({ id: uid(), exerciseId, sets: 3, reps: '10', unit: 'reps', load: '', cadence: '', rir: '', rest: '', notes: '' });

export function relabel(w) {
  w.blocks = w.blocks.filter((b) => b.items.length);
  w.blocks.forEach((b, i) => {
    b.label = blockLabel(i);
    if (AUTO.includes(b.methodId)) b.methodId = methodForCount(b.items.length);
  });
}

// escolhe exercício pelo nome; cria na biblioteca se não existir
export function pickExercise(d, name) {
  let ex = d.exercises.find((e) => norm(e.name) === norm(name));
  if (!ex) {
    ex = { id: uid(), name: name.trim(), typeIds: [], region: '', notes: '', media: {} };
    d.exercises.push(ex);
  }
  return ex.id;
}

function ExercisePicker({ value, onPick }) {
  const { data } = useData();
  const ex = data.exercises.find((e) => e.id === value);
  const [text, setText] = useState(ex?.name || '');
  useEffect(() => setText(ex?.name || ''), [ex?.name]);
  const commit = () => {
    const t = text.trim();
    if (!t) return setText(ex?.name || '');
    if (ex && norm(ex.name) === norm(t)) return;
    onPick(t);
  };
  return (
    <input
      className="expick"
      list="ex-names"
      value={text}
      placeholder="Nome do exercício"
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}

function FormatFields({ w, muW }) {
  const f = w.format || {};
  const setF = (k, v) => muW((ww) => (ww.format = { ...(ww.format || {}), [k]: v }));
  const num = (k, label, ph, hint) => (
    <Field label={label} hint={hint}>
      <input inputMode="numeric" value={f[k] ?? ''} placeholder={ph} onChange={(e) => setF(k, e.target.value.replace(/[^\d]/g, ''))} />
    </Field>
  );
  return (
    <div className="card stack">
      <div className="grid-w">
        <Field label="Formato do treino" hint={formatOf(w).desc}>
          <select value={f.type || ''} onChange={(e) => setF('type', e.target.value)}>
            {FORMATS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
        {f.type === 'amrap' && num('cap', 'Duração (min)', '20')}
        {f.type === 'emom' && <>{num('cap', 'Duração (min)', '10')}{num('interval', 'Intervalo (s)', '60', 'Normalmente 60s. Os exercícios se alternam a cada intervalo.')}</>}
        {f.type === 'fortime' && num('cap', 'Time cap (min)', 'opcional')}
        {f.type === 'rft' && <>{num('rounds', 'Voltas', '3')}{num('cap', 'Time cap (min)', 'opcional')}</>}
        {(f.type === 'tabata' || f.type === 'intervalado') && (
          <>
            {num('rounds', 'Rounds', f.type === 'tabata' ? '8' : '5')}
            {num('work', 'Esforço (s)', f.type === 'tabata' ? '20' : '40')}
            {num('rest', 'Pausa (s)', f.type === 'tabata' ? '10' : '20')}
          </>
        )}
      </div>
      <Field label="Descrição / instruções">
        <textarea rows={2} value={w.description || ''} placeholder="ex.: 21-15-9 reps de cada; colete de 9 kg; escalas…" onChange={(e) => muW((ww) => (ww.description = e.target.value))} />
      </Field>
    </div>
  );
}

// Editor de um treino: dados gerais, formato e blocos de exercícios
export default function WorkoutBody({ w, muW, weekdays, category, actions }) {
  const { data } = useData();
  const [open, setOpen] = useState(null);
  const st = workoutStats(w);
  return (
    <>
      <datalist id="ex-names">{data.exercises.map((e) => <option key={e.id} value={e.name} />)}</datalist>
      <div className="card wset">
        <div className="grid-w">
          <Field label="Nome do treino"><input value={w.name} onChange={(e) => muW((ww) => (ww.name = e.target.value))} /></Field>
          <Field label="Foco / descrição"><input value={w.subtitle || ''} placeholder="ex.: Força, Potência…" onChange={(e) => muW((ww) => (ww.subtitle = e.target.value))} /></Field>
          {category && (
            <Field label="Categoria">
              <input list="w-cats" value={w.category || ''} placeholder="ex.: Benchmark, Hero, Cardio…" onChange={(e) => muW((ww) => (ww.category = e.target.value))} />
              <datalist id="w-cats">{['Benchmark', 'Hero', 'Girls', 'Cardio', 'Força', 'Mobilidade', 'Core'].map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
          )}
          <Field label="Cor">
            <div className="swatches">
              {WORKOUT_COLORS.map((c) => <button key={c} className={w.color === c ? 'on' : ''} style={{ background: c }} onClick={() => muW((ww) => (ww.color = c))} aria-label={c} />)}
            </div>
          </Field>
          {weekdays && <Field label="Dias da semana"><WeekdayPicker value={w.weekdays || []} onChange={(v) => muW((ww) => (ww.weekdays = v))} /></Field>}
        </div>
        <div className="row gap6 wrap" style={{ marginTop: 10 }}>
          <span className="sub" style={{ marginRight: 'auto' }}>{st.ex} exercícios · {st.sets} séries · {w.blocks.length} blocos</span>
          {actions}
        </div>
      </div>

      <FormatFields w={w} muW={muW} />

      <div className="ihead hide-m">
        <span>Exercício</span><span>Séries</span><span>Reps/tempo</span><span>Unid.</span><span>Carga</span><span>Cadência</span><span>RIR/RPE</span><span>Desc.</span><span>Obs.</span><span />
      </div>
      {w.blocks.map((b, bi) => {
        const m = data.methods.find((x) => x.id === b.methodId);
        const grouped = b.items.length > 1;
        return (
          <section key={b.id} className={'eblk' + (grouped ? ' grouped' : '')} style={{ '--g': grouped ? m?.color : 'var(--line)' }}>
            <div className="eblk-h">
              <span className="blk-l">{b.label}</span>
              <select value={b.methodId} onChange={(e) => muW((ww) => (ww.blocks[bi].methodId = e.target.value))} title={m?.desc}>
                {data.methods.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
              <input className="sm-in" placeholder="Descanso" value={b.rest || ''} onChange={(e) => muW((ww) => (ww.blocks[bi].rest = e.target.value))} title="Descanso do bloco (ex.: 60s, 1:30, 2min)" />
              <span className="grow" />
              {bi > 0 && <button className="btn xs ghost" title="Juntar com o bloco de cima (ex.: formar biset)" onClick={() => muW((ww) => {
                ww.blocks[bi - 1].items.push(...ww.blocks[bi].items);
                ww.blocks[bi].items = [];
              })}><Icon name="up" size={13} /> Juntar acima</button>}
              <button className="icon-btn sm" title="Mover bloco para cima" onClick={() => muW((ww) => bi > 0 && ([ww.blocks[bi - 1], ww.blocks[bi]] = [ww.blocks[bi], ww.blocks[bi - 1]]))}><Icon name="up" size={16} /></button>
              <button className="icon-btn sm" title="Mover bloco para baixo" onClick={() => muW((ww) => bi < ww.blocks.length - 1 && ([ww.blocks[bi + 1], ww.blocks[bi]] = [ww.blocks[bi], ww.blocks[bi + 1]]))}><Icon name="down" size={16} /></button>
              <button className="icon-btn sm danger" title="Excluir bloco" onClick={() => confirm('Excluir este bloco?') && muW((ww) => (ww.blocks[bi].items = []))}><Icon name="trash" size={16} /></button>
            </div>
            {b.items.map((it, ii) => {
              const ex = data.exercises.find((e) => e.id === it.exerciseId);
              const set = (k, v) => muW((ww) => (ww.blocks[bi].items[ii][k] = v));
              return (
                <div key={it.id} className="irow">
                  <div className="ic-ex">
                    <button className={'thumb' + (hasMedia(ex) ? ' has' : '')} onClick={() => ex && setOpen(ex.id)} title="Ver execução"><Icon name="play" size={13} fill="currentColor" stroke={0} /></button>
                    <ExercisePicker value={it.exerciseId} onPick={(name) => muW((ww, d) => (ww.blocks[bi].items[ii].exerciseId = pickExercise(d, name)))} />
                  </div>
                  <label><span className="ml">Séries</span><input inputMode="numeric" value={it.sets} onChange={(e) => set('sets', e.target.value)} /></label>
                  <label><span className="ml">Reps/tempo</span><input value={it.reps} onChange={(e) => set('reps', e.target.value)} placeholder="8-10" /></label>
                  <label><span className="ml">Unid.</span>
                    <select value={it.unit} onChange={(e) => set('unit', e.target.value)}>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}</select>
                  </label>
                  <label><span className="ml">Carga</span><input value={it.load} onChange={(e) => set('load', e.target.value)} placeholder="—" /></label>
                  <label><span className="ml">Cadência</span><input value={it.cadence} onChange={(e) => set('cadence', e.target.value)} placeholder="—" /></label>
                  <label><span className="ml">RIR/RPE</span><input value={it.rir} onChange={(e) => set('rir', e.target.value)} placeholder="—" /></label>
                  <label><span className="ml">Desc.</span><input value={it.rest} onChange={(e) => set('rest', e.target.value)} placeholder={b.rest || '—'} /></label>
                  <label className="ic-obs"><span className="ml">Observações</span><input value={it.notes} onChange={(e) => set('notes', e.target.value)} /></label>
                  <div className="ic-act">
                    <button className="icon-btn sm" title="Subir" onClick={() => muW((ww) => {
                      const its = ww.blocks[bi].items;
                      if (ii > 0) [its[ii - 1], its[ii]] = [its[ii], its[ii - 1]];
                    })}><Icon name="up" size={15} /></button>
                    <button className="icon-btn sm" title="Descer" onClick={() => muW((ww) => {
                      const its = ww.blocks[bi].items;
                      if (ii < its.length - 1) [its[ii + 1], its[ii]] = [its[ii], its[ii + 1]];
                    })}><Icon name="down" size={15} /></button>
                    {grouped && <button className="icon-btn sm" title="Separar em bloco próprio" onClick={() => muW((ww) => {
                      const [moved] = ww.blocks[bi].items.splice(ii, 1);
                      ww.blocks.splice(bi + 1, 0, { id: uid(), label: '', methodId: 'simples', rest: '', items: [moved] });
                    })}><Icon name="link2" size={15} /></button>}
                    <button className="icon-btn sm danger" title="Remover" onClick={() => muW((ww) => ww.blocks[bi].items.splice(ii, 1))}><Icon name="x" size={15} /></button>
                  </div>
                </div>
              );
            })}
            <button className="btn xs ghost addin" onClick={() => muW((ww) => ww.blocks[bi].items.push(newItem()))}><Icon name="plus" size={14} /> Exercício neste bloco ({grouped ? m?.name : 'vira biset'})</button>
          </section>
        );
      })}
      <button className="btn add-block" onClick={() => muW((ww) => ww.blocks.push({ id: uid(), label: '', methodId: 'simples', rest: '', items: [newItem()] }))}>
        <Icon name="plus" size={18} /> Novo bloco
      </button>
      <p className="sub" style={{ textAlign: 'center' }}>Dica: blocos com 2 exercícios viram biset, 3 viram triset, 4+ circuito — ou escolha outro método na lista. Tudo é salvo automaticamente.</p>
      {open && <ExerciseModal exerciseId={open} onClose={() => setOpen(null)} />}
    </>
  );
}
