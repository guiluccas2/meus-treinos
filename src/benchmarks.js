// Modelos de treinos avulsos (benchmarks clássicos e formatos comuns).
import { methodForCount, uid, WORKOUT_COLORS } from './model.js';
import { pickExercise, relabel } from './components/WorkoutBody.jsx';

// item: [exercício, séries, reps, unidade?, carga?, obs?]
export const TEMPLATES = [
  { name: 'Fran', category: 'Benchmark', format: { type: 'fortime' }, description: '21-15-9 de thruster e barra fixa.', blocks: [[['Thruster', 3, '21/15/9', 'reps', '43/29 kg'], ['Barra fixa (pull-up)', 3, '21/15/9']]] },
  { name: 'Grace', category: 'Benchmark', format: { type: 'fortime' }, description: '30 clean and jerk pelo menor tempo.', blocks: [[['Clean and jerk', 1, '30', 'reps', '61/43 kg']]] },
  { name: 'Isabel', category: 'Benchmark', format: { type: 'fortime' }, description: '30 snatch pelo menor tempo.', blocks: [[['Snatch', 1, '30', 'reps', '61/43 kg']]] },
  { name: 'Diane', category: 'Benchmark', format: { type: 'fortime' }, description: '21-15-9 de levantamento terra e flexão de braço invertida (HSPU).', blocks: [[['Levantamento terra', 3, '21/15/9', 'reps', '102/70 kg'], ['Handstand push-up', 3, '21/15/9']]] },
  { name: 'Elizabeth', category: 'Benchmark', format: { type: 'fortime' }, description: '21-15-9 de clean e mergulho nas argolas.', blocks: [[['Clean', 3, '21/15/9', 'reps', '61/43 kg'], ['Ring dip', 3, '21/15/9']]] },
  { name: 'Helen', category: 'Benchmark', format: { type: 'rft', rounds: 3 }, description: '3 voltas pelo menor tempo.', blocks: [[['Corrida', 3, '400', 'm'], ['Kettlebell swing', 3, '21', 'reps', '24/16 kg'], ['Barra fixa (pull-up)', 3, '12']]] },
  { name: 'Cindy', category: 'Benchmark', format: { type: 'amrap', cap: 20 }, description: 'Máximo de voltas em 20 minutos.', blocks: [[['Barra fixa (pull-up)', 1, '5'], ['Flexão de braço', 1, '10'], ['Agachamento livre', 1, '15']]] },
  { name: 'Annie', category: 'Benchmark', format: { type: 'fortime' }, description: '50-40-30-20-10 de double-unders e abdominais.', blocks: [[['Double-under', 5, '50/40/30/20/10'], ['Abdominal (sit-up)', 5, '50/40/30/20/10']]] },
  { name: 'Karen', category: 'Benchmark', format: { type: 'fortime' }, description: '150 wall balls pelo menor tempo.', blocks: [[['Wall ball', 1, '150', 'reps', '9/6 kg']]] },
  { name: 'Jackie', category: 'Benchmark', format: { type: 'fortime' }, description: 'Remo, thruster e barra fixa, em sequência.', blocks: [[['Remo (ergômetro)', 1, '1000', 'm']], [['Thruster', 1, '50', 'reps', '20/15 kg']], [['Barra fixa (pull-up)', 1, '30']]] },
  { name: 'Chelsea', category: 'Benchmark', format: { type: 'emom', cap: 30, interval: 60 }, description: 'A cada minuto, por 30 minutos: 5 barras, 10 flexões e 15 agachamentos.', blocks: [[['Barra fixa (pull-up)', 1, '5'], ['Flexão de braço', 1, '10'], ['Agachamento livre', 1, '15']]] },
  { name: 'Murph', category: 'Hero', format: { type: 'fortime' }, description: 'Com colete de 9/6 kg. As barras, flexões e agachamentos podem ser divididos (ex.: 20 voltas de 5-10-15).', blocks: [[['Corrida', 1, '1600', 'm']], [['Barra fixa (pull-up)', 1, '100'], ['Flexão de braço', 1, '200'], ['Agachamento livre', 1, '300']], [['Corrida', 1, '1600', 'm']]] },
  { name: 'DT', category: 'Hero', format: { type: 'rft', rounds: 5 }, description: '5 voltas pelo menor tempo.', blocks: [[['Levantamento terra', 5, '12', 'reps', '70/47 kg'], ['Hang power clean', 5, '9', 'reps', '70/47 kg'], ['Push jerk', 5, '6', 'reps', '70/47 kg']]] },
  { name: 'Tabata Agachamento', category: 'Tabata', format: { type: 'tabata', rounds: 8, work: 20, rest: 10 }, description: '8 rounds de 20s de agachamento e 10s de pausa. Resultado = menor nº de reps num round.', blocks: [[['Agachamento livre', 1, '20', 's']]] },
  { name: 'EMOM 12 — Força', category: 'EMOM', format: { type: 'emom', cap: 12, interval: 60 }, description: 'Minutos ímpares: swing; pares: burpee.', blocks: [[['Kettlebell swing', 1, '15', 'reps', '24/16 kg'], ['Burpee', 1, '10']]] },
  { name: 'AMRAP 15 — Corpo inteiro', category: 'AMRAP', format: { type: 'amrap', cap: 15 }, description: 'Máximo de voltas em 15 minutos.', blocks: [[['Burpee', 1, '10'], ['Kettlebell swing', 1, '15', 'reps', '24/16 kg'], ['Abdominal (sit-up)', 1, '20']]] }
];

export function buildFromTemplate(d, t, idx = 0) {
  const w = {
    id: uid(),
    name: t.name,
    subtitle: '',
    category: t.category || '',
    description: t.description || '',
    color: WORKOUT_COLORS[idx % WORKOUT_COLORS.length],
    format: { ...t.format },
    blocks: t.blocks.map((items) => ({
      id: uid(),
      label: '',
      methodId: methodForCount(items.length),
      rest: '',
      items: items.map(([name, sets, reps, unit = 'reps', load = '', notes = '']) => ({
        id: uid(), exerciseId: pickExercise(d, name), sets, reps, unit, load, cadence: '', rir: '', rest: '', notes
      }))
    }))
  };
  relabel(w);
  return w;
}
