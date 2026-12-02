import { useEffect } from 'react';
import { useData } from './store.jsx';
import { applyTheme } from './themes.js';
import { Icon, useHashRoute } from './components/ui.jsx';
import Today from './pages/Today.jsx';
import CalendarPage from './pages/CalendarPage.jsx';
import Workouts from './pages/Workouts.jsx';
import WorkoutEditor from './pages/WorkoutEditor.jsx';
import { setAlertSettings } from './alerts.js';
import PlanEditor from './pages/PlanEditor.jsx';
import Session from './pages/Session.jsx';
import ExerciseEditor from './pages/ExerciseEditor.jsx';
import Progress from './pages/Progress.jsx';
import Settings from './pages/Settings.jsx';
import History from './pages/History.jsx';
import ActivityForm from './pages/ActivityForm.jsx';
import ExerciseDetail from './pages/ExerciseDetail.jsx';

const NAV = [
  ['hoje', 'Hoje', 'home'],
  ['treinos', 'Treinos', 'list'],
  ['historico', 'Histórico', 'cal'],
  ['evolucao', 'Evolução', 'chart'],
  ['config', 'Mais', 'dots']
];
const SECTION = {
  planilha: 'treinos', planilhas: 'treinos', avulso: 'treinos', exercicio: 'treinos', exercicios: 'treinos', treino: 'hoje',
  calendario: 'historico', atividade: 'historico'
};

export function SyncBadge({ compact }) {
  const { sync, syncNow } = useData();
  const color = { saved: 'var(--ok)', saving: 'var(--warn)', pending: 'var(--warn)', pulling: 'var(--warn)', error: 'var(--bad)', offline: 'var(--mut)', local: 'var(--mut)', idle: 'var(--mut)' }[sync.state];
  const when = sync.lastSync ? new Date(sync.lastSync).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : null;
  if (compact)
    return (
      <button className="sync-dot" onClick={syncNow} title={sync.msg}>
        <i style={{ background: color }} />
        <span>{sync.state === 'saved' ? 'Salvo' : sync.state === 'local' ? 'Local' : sync.state === 'error' ? 'Erro' : sync.state === 'offline' ? 'Offline' : 'Salvando'}</span>
      </button>
    );
  return (
    <button className="sync-box" onClick={syncNow} title="Sincronizar agora">
      <b style={{ color }}>● {sync.msg || 'Pronto'}</b>
      {sync.state === 'local' ? <span>Conecte o GitHub em Ajustes para salvar na nuvem</span> : when && <span>Última sincronização às {when}</span>}
    </button>
  );
}

export default function App() {
  const { data } = useData();
  const route = useHashRoute();
  const { theme, mode } = data.settings;
  setAlertSettings(data.settings);

  useEffect(() => {
    applyTheme(theme, mode);
    if (mode !== 'auto') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const f = () => applyTheme(theme, mode);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [theme, mode]);

  const section = SECTION[route.page] || route.page;
  const inSession = route.page === 'treino' || route.page === 'atividade';
  let page;
  switch (route.page) {
    case 'calendario': page = <CalendarPage />; break;
    case 'historico': page = <History />; break;
    case 'atividade': page = <ActivityForm id={route.id} sport={route.sub} />; break;
    case 'treinos':
    case 'exercicios':
    case 'planilhas': page = <Workouts />; break;
    case 'avulso': page = <WorkoutEditor id={route.id} />; break;
    case 'planilha': page = <PlanEditor id={route.id} />; break;
    case 'treino': page = <Session id={route.id} />; break;
    case 'exercicio': page = route.sub === 'editar' ? <ExerciseEditor id={route.id} /> : <ExerciseDetail id={route.id} />; break;
    case 'evolucao': page = <Progress />; break;
    case 'config': page = <Settings />; break;
    default: page = <Today />;
  }

  return (
    <div className={'app' + (inSession ? ' in-session' : '')}>
      <aside className="side">
        <a className="logo" href="#/hoje">Meus <b>Treinos</b></a>
        <nav>
          {NAV.map(([id, label, icon]) => (
            <a key={id} href={'#/' + id} className={'nav' + (section === id ? ' on' : '')}>
              <Icon name={icon} size={19} /> {label}
            </a>
          ))}
        </nav>
        <SyncBadge />
      </aside>
      <header className="mtop">
        <a className="logo" href="#/hoje">Meus <b>Treinos</b></a>
        <div className="row gap6">
          <SyncBadge compact />
          <a className="icon-btn" href="#/config" aria-label="Ajustes"><Icon name="gear" /></a>
        </div>
      </header>
      <main className="main">{page}</main>
      {!inSession && (
        <nav className="tabbar">
          {NAV.map(([id, label, icon]) => (
            <a key={id} href={'#/' + id} className={section === id ? 'on' : ''}>
              <Icon name={icon} size={22} />
              <span>{label}</span>
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}
