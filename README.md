# Meus Treinos

App (PWA) para controlar treinos de academia: planilhas com período, calendário com o dia certo de cada treino, registro de cargas e repetições por série, tipos de exercício, formas de execução (biset, triset, circuito…) e vídeos/animações de execução.

Funciona no computador e no celular (instalável na tela inicial), inclusive offline. Os dados são salvos automaticamente num **repositório privado** do GitHub.

## Funcionalidades

- **Navegação**: Hoje · Treinos (planilhas, avulsos, exercícios) · Histórico · Evolução · Mais.
- **Hoje**: treino do dia da planilha ativa com botão *Iniciar*, semana com marcações, atalhos para treino avulso, corrida, bike e natação, e resumo da semana (sessões, tempo, carga e km).
- **Treino em andamento** numa tela só: feito / em andamento / falta, coluna "anterior" em cada série, campos já sugeridos com a carga da última vez (basta tocar em ✓). Biset em tabela por volta (A1/A2 lado a lado, sem descanso entre eles), triset com bolinhas por volta e circuito por estações. Descanso automático com barra e modo tela cheia.
- **Resumo pós-treino**: duração, volume comparado com a última vez, recordes (1RM estimado) e esforço percebido (RPE).
- **Atividades** (corrida, bike, natação, trilha, caminhada, outras): duração, distância, pace/velocidade, FC, elevação, potência, RPE e importação de arquivo GPX.
- **Carga de treino** (minutos × RPE) somando todas as modalidades, com relação aguda:crônica e recordes automáticos.

- **Importar planilha do Word (.docx)** — uma linha por exercício: `E. Força MMII – Step-up alto carregado – 4x6-8`. Exercícios com a mesma letra formam um bloco (2 = biset, 3 = triset, 4+ = circuito). Títulos como `Treino 1 – FORÇA` iniciam um novo treino. Datas são lidas do nome do arquivo (`… 12.10 a 29.11`).
- **Planilhas** com data de início e fim, em **dias fixos** da semana ou em **rodízio** (A→B→C; faltar não pula treino).
- **Editor** de treinos, blocos e exercícios: séries, reps/tempo/distância, carga, cadência, RIR/RPE, descanso e observações; juntar/separar blocos, reordenar, duplicar treinos e planilhas.
- **Treinos avulsos** (aba *Treinos → Avulsos*): sem data de início/fim, para fazer quando quiser. Formatos AMRAP, EMOM, For Time, RFT, Tabata e Intervalado, com modelos prontos de benchmarks (Fran, Grace, Helen, Cindy, Murph, DT…) e registro do melhor resultado.
- **Execução do treino**: o cronômetro só começa ao tocar em *Iniciar treino* (com pausa). A tela mostra um resumo; ao tocar num exercício abre a tela de execução com vídeo/animação, séries, reps, carga, descanso e método. Em biset/triset/circuito, concluir a série leva ao próximo exercício da volta e, no fim da volta, volta ao primeiro. O peso digitado na 1ª série é usado nas seguintes.
- **Temporizadores**: descanso automático e relógio de WOD (AMRAP, EMOM, Tabata…) com contagem 3-2-1, som, vibração, notificação com o app em segundo plano e tela sempre ligada durante o treino.
- **Calendário** mensal com treinos previstos, feitos e não realizados.
- **Biblioteca de exercícios** com tipos editáveis e mídia:
  - **Animação padronizada por IA**: a partir de um vídeo seu (ou um trecho baixado do YouTube), o app detecta a pose quadro a quadro (MediaPipe, no próprio aparelho) e gera um boneco animado no estilo do app.
  - Link do YouTube com início/fim.
  - Vídeo próprio (até 40 MB), guardado no repositório privado.
- **Evolução**: treinos por semana, maior carga, volume e histórico por exercício.
- **Temas**: Lima, Oceano, Brasa, Violeta, Rosa e Grafite — cada um em versão clara e escura (ou automática).
- **Tipos de exercício e formas de execução editáveis** em Ajustes.

## Como os dados são salvos

- Toda alteração é gravada no aparelho na hora e enviada ao GitHub ~3 s depois (cada envio é um commit — o histórico funciona como backup).
- Arquivos no repositório de dados: `dados/meus-treinos.json`, `animacoes/*.json`, `videos/*`.
- Sem internet, o app continua funcionando e envia quando a conexão voltar.
- Se o mesmo dado for alterado em dois aparelhos ao mesmo tempo, vale a última alteração (a versão anterior fica no histórico de commits).

## Configuração

### 1. App (este repositório) no GitHub Pages
1. Em **Settings → Pages**, em *Build and deployment → Source*, escolha **GitHub Actions**.
2. Cada push na branch `main` publica o app em `https://<seu-usuario>.github.io/meus-treinos/`.

> No plano gratuito, o GitHub Pages exige que este repositório seja **público**. Ele contém só o código — seus dados ficam no repositório privado abaixo.

### 2. Repositório de dados (privado)
1. Crie um repositório **privado** `meus-treinos-dados` em https://github.com/new (marque *Add a README*).
2. Crie um token *fine-grained* em https://github.com/settings/personal-access-tokens/new:
   - *Repository access*: **Only select repositories** → `meus-treinos-dados`
   - *Permissions → Repository permissions → Contents*: **Read and write**
3. No app, abra **Ajustes → Salvamento no GitHub**, cole o token e conecte. Faça isso em cada aparelho.

O token fica guardado apenas no aparelho e só é enviado para `api.github.com`.

## Desenvolvimento

```bash
npm install
npm run dev
```

Stack: React 18 + Vite + vite-plugin-pwa, mammoth (leitura de .docx), MediaPipe Tasks Vision (pose), idb-keyval (cache local).
