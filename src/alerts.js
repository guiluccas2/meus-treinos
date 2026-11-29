// Sons, vibração, notificações e tela sempre ligada durante o treino.

let ctx;
let settings = { sound: true, vibrate: true, notify: false };
export const setAlertSettings = (s) => (settings = { ...settings, ...s });

// Navegadores só liberam áudio depois de um toque do usuário: chame em um clique.
export function unlockAudio() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    // toca um som mudo para destravar no iOS
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.01);
  } catch {}
}

function tone(freq, start, dur, vol = 0.3) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, ctx.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur + 0.02);
}

// kind: tick (contagem 3-2-1) | go (início de esforço) | rest (início de pausa) | end (fim do descanso/treino)
export function beep(kind = 'end') {
  if (!settings.sound) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    if (kind === 'tick') tone(660, 0, 0.12, 0.25);
    else if (kind === 'go') tone(990, 0, 0.45, 0.35);
    else if (kind === 'rest') { tone(520, 0, 0.18); tone(390, 0.2, 0.3); }
    else [0, 0.22, 0.44].forEach((t, i) => tone(i === 2 ? 1180 : 880, t, i === 2 ? 0.5 : 0.18, 0.32));
  } catch {}
}

export function vibrate(pattern) {
  if (!settings.vibrate) return;
  try { navigator.vibrate?.(pattern); } catch {}
}

export const notifySupported = () => 'Notification' in window;
export async function requestNotify() {
  if (!notifySupported()) return 'unsupported';
  if (Notification.permission === 'default') return Notification.requestPermission();
  return Notification.permission;
}

// Notificação só quando o app não está visível (tela bloqueada / outro app)
export async function notify(title, body) {
  if (!settings.notify || !notifySupported() || Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return;
  const opts = { body, tag: 'mt-timer', renotify: true, vibrate: settings.vibrate ? [300, 120, 300, 120, 500] : undefined, icon: 'icon-192.png', badge: 'icon-192.png', silent: false };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return reg.showNotification(title, opts);
    new Notification(title, opts);
  } catch {}
}

// Fim de um período: som + vibração + notificação
export function alarm(title, body) {
  beep('end');
  vibrate([350, 120, 350, 120, 600]);
  notify(title, body);
}

// Mantém a tela ligada enquanto o treino está rolando
let lock = null;
let wantLock = false;
async function acquire() {
  try {
    if (wantLock && 'wakeLock' in navigator && document.visibilityState === 'visible' && !lock) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => (lock = null));
    }
  } catch {}
}
document.addEventListener('visibilitychange', acquire);
export function keepAwake(on) {
  wantLock = on;
  if (on) acquire();
  else if (lock) {
    lock.release().catch(() => {});
    lock = null;
  }
}
