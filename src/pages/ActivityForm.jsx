import { useState } from 'react';
import { useData } from '../store.jsx';
import { ACTIVITY_KINDS, activityLoad, activityName, fmtTime, paceOf, parseGPX, parseTime, sportOf, SPORTS, todayISO, uid } from '../model.js';
import { Empty, Icon, go } from '../components/ui.jsx';

const nowHM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const RPE_HINT = ['', 'muito leve', 'leve', 'leve', 'moderado', 'moderado', 'um pouco forte', 'forte', 'muito forte', 'quase máximo', 'máximo'];

export default function ActivityForm({ id, sport }) {
  const { data, update } = useData();
  const existing = id !== 'nova' ? (data.activities || []).find((a) => a.id === id) : null;
  const [sp0, date0] = (sport || '').split(/-(.+)/);
  const [a, setA] = useState(() =>
    existing
      ? { ...existing, durTxt: existing.duration ? fmtTime(existing.duration) : '', distTxt: existing.distance ? String(sportOf(existing.sport).meters ? Math.round(existing.distance * 1000) : existing.distance).replace('.', ',') : '' }
      : { id: uid(), sport: SPORTS.some((x) => x.id === sp0) ? sp0 : 'corrida', name: '', kind: '', date: date0 || todayISO(), time: date0 ? '' : nowHM(), durTxt: '', distTxt: '', hr: '', elevation: '', power: '', rpe: null, notes: '' }
  );
  const [err, setErr] = useState('');
  if (id !== 'nova' && !existing) return <div className="page"><Empty title="Atividade não encontrada"><a className="btn" href="#/historico">Voltar</a></Empty></div>;

  const sp = sportOf(a.sport);
  const set = (k, v) => setA((x) => ({ ...x, [k]: v }));
  const dist = parseFloat(String(a.distTxt).replace(',', '.')) || 0;
  const built = {
    id: a.id, sport: a.sport, name: a.sport === 'outro' ? a.name : '', kind: a.kind, date: a.date, time: a.time,
    duration: parseTime(a.durTxt) || 0,
    distance: sp.dist ? (sp.meters ? dist / 1000 : dist) : 0,
    hr: a.hr, elevation: sp.elev ? a.elevation : '', power: sp.power ? a.power : '', rpe: a.rpe, notes: a.notes, source: a.source || ''
  };
  // duração digitada só em minutos ("42") vira 42:00
  if (/^\d+$/.test(String(a.durTxt).trim())) built.duration = Number(a.durTxt) * 60;
  const pace = paceOf(built);
  const load = activityLoad(built);

  const save = () => {
    if (!built.duration) return setErr('Informe a duração (ex.: 42:30 ou 1:05:00).');
    update((d) => {
      if (!d.activities) d.activities = [];
      const i = d.activities.findIndex((x) => x.id === built.id);
      if (i >= 0) d.activities[i] = built;
      else d.activities.push(built);
    });
    history.length > 1 ? history.back() : go('#/historico');
  };
  const remove = () => {
    if (!confirm('Excluir esta atividade?')) return;
    update((d) => (d.activities = (d.activities || []).filter((x) => x.id !== a.id)));
    go('#/historico');
  };
  const onGPX = async (f) => {
    if (!f) return;
    try {
      const g = parseGPX(await f.text());
      const s2 = g.sport || a.sport;
      setA((x) => ({
        ...x,
        sport: s2,
        date: g.date || x.date,
        time: g.time || x.time,
        durTxt: g.duration ? fmtTime(g.duration) : x.durTxt,
        distTxt: g.distance ? String(sportOf(s2).meters ? Math.round(g.distance * 1000) : g.distance).replace('.', ',') : x.distTxt,
        hr: g.hr || x.hr,
        elevation: g.elevation || x.elevation,
        source: 'gpx'
      }));
      setErr('');
    } catch (e) {
      setErr('Não consegui ler o arquivo GPX: ' + e.message);
    }
  };

  return (
    <div className="page actform">
      <div className="row between">
        <button className="lnk mut" onClick={() => (history.length > 1 ? history.back() : go('#/hoje'))}>Cancelar</button>
        <b>{existing ? activityName(existing) : 'Nova atividade'}</b>
        <button className="lnk strong" onClick={save}>Salvar</button>
      </div>
      <div className="row gap6 wrap">
        {SPORTS.map((x) => (
          <button key={x.id} className={'chip big' + (a.sport === x.id ? ' on' : '')} style={{ '--c': x.color }} onClick={() => set('sport', x.id)}>{x.icon} {x.name}</button>
        ))}
      </div>
      {a.sport === 'outro' && <input placeholder="Qual atividade? (ex.: futebol, yoga, remo)" value={a.name} onChange={(e) => set('name', e.target.value)} />}
      <div className="seg">
        {ACTIVITY_KINDS.map((k) => <button key={k} className={a.kind === k ? 'on' : ''} onClick={() => set('kind', a.kind === k ? '' : k)}>{k}</button>)}
      </div>
      <div className="fgrid">
        <label className="fbox"><small>Duração</small><input inputMode="numeric" placeholder="mm:ss" value={a.durTxt} onChange={(e) => set('durTxt', e.target.value)} /></label>
        {sp.dist && <label className="fbox"><small>Distância</small><span className="row"><input inputMode="decimal" placeholder="0" value={a.distTxt} onChange={(e) => set('distTxt', e.target.value)} /><em>{sp.meters ? 'm' : 'km'}</em></span></label>}
        {sp.dist && (
          <div className="fbox">
            <small>{sp.pace === 'speed' ? 'Velocidade média' : 'Pace médio'}</small>
            <div className="fv" style={{ color: sp.color }}>{pace ? pace.v : '—'}<em>{pace ? ' ' + pace.u : ''}</em></div>
          </div>
        )}
        <label className="fbox"><small>FC média</small><span className="row"><input inputMode="numeric" placeholder="—" value={a.hr} onChange={(e) => set('hr', e.target.value)} /><em>bpm</em></span></label>
        {sp.elev && <label className="fbox"><small>Elevação</small><span className="row"><input inputMode="numeric" placeholder="—" value={a.elevation} onChange={(e) => set('elevation', e.target.value)} /><em>m</em></span></label>}
        {sp.power && <label className="fbox"><small>Potência média</small><span className="row"><input inputMode="numeric" placeholder="—" value={a.power} onChange={(e) => set('power', e.target.value)} /><em>W</em></span></label>}
        <label className="fbox"><small>Data</small><input type="date" value={a.date} onChange={(e) => set('date', e.target.value)} /></label>
        <label className="fbox"><small>Hora</small><input type="time" value={a.time || ''} onChange={(e) => set('time', e.target.value)} /></label>
      </div>
      <div>
        <h2 className="sec">Esforço percebido (RPE)</h2>
        <div className="rpe">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <button key={n} className={Number(a.rpe) === n ? 'on' : ''} onClick={() => set('rpe', n)}>{n}</button>)}
        </div>
        <div className="row between sub" style={{ marginTop: 4 }}><span>muito leve</span><span>{a.rpe ? RPE_HINT[a.rpe] : ''}</span><span>máximo</span></div>
      </div>
      <div className="card loadc">
        <div className="grow"><div className="kl ac-tx">Carga da sessão</div><div className="sub">{Math.round(built.duration / 60 * 10) / 10} min × RPE {a.rpe || '5 (estimado)'}</div></div>
        <b>{load} <small className="mut">UA</small></b>
      </div>
      <label className="fbox"><small>Anotações</small><textarea rows={3} placeholder="Ex.: 6 × 800 m a 4:30, rec. 2 min trote" value={a.notes} onChange={(e) => set('notes', e.target.value)} /></label>
      {err && <div className="note err">{err}</div>}
      <label className="lnk mut" style={{ textAlign: 'center', cursor: 'pointer' }}>
        <Icon name="upload" size={15} /> Importar de arquivo .GPX (Strava, Garmin…)
        <input type="file" accept=".gpx,application/gpx+xml" hidden onChange={(e) => onGPX(e.target.files[0])} />
      </label>
      <button className="btn lg block" onClick={save}>Salvar atividade</button>
      {existing && <button className="btn ghost danger" onClick={remove}><Icon name="trash" size={16} /> Excluir</button>}
    </div>
  );
}
