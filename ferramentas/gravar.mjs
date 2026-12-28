// Grava a LP como vídeo, quadro a quadro, com tempo virtual (rolagem e animações sem engasgo).
// Uso: node ferramentas/gravar.mjs desktop|celular [saida.mp4]
// Precisa do servidor de teste no ar (python ferramentas/servidor_teste.py) e do ffmpeg no PATH.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const MODO = process.argv[2] || 'desktop';
const SAIDA = process.argv[3] || `previa/CR Logistics - LP ${MODO}.mp4`;
const URL = 'http://localhost:8765/';
const FPS = 30, PASSO = 1000 / FPS;
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PERFIL = 'D:/ferramentas/tmp/chrome-gravar-' + MODO;
const PORTA = MODO === 'desktop' ? 9333 : 9334;
const TELA = MODO === 'desktop'
  ? { width: 1440, height: 810, deviceScaleFactor: 4 / 3, mobile: false }   // → 1920×1080
  : { width: 360, height: 640, deviceScaleFactor: 3, mobile: true };         // → 1080×1920

mkdirSync(PERFIL, { recursive: true });
mkdirSync(path.dirname(SAIDA), { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORTA}`, `--user-data-dir=${PERFIL}`,
  '--hide-scrollbars', '--force-color-profile=srgb', '--disable-gpu-vsync', '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });

const espera = ms => new Promise(r => setTimeout(r, ms));
let alvo;
for (let i = 0; i < 50 && !alvo; i++) {
  try { alvo = (await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()).find(t => t.type === 'page'); } catch {}
  if (!alvo) await espera(200);
}
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let seq = 0; const pend = new Map(); const ouvintes = new Map();
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { const { ok, ko } = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); }
  else if (m.method && ouvintes.has(m.method)) { ouvintes.get(m.method)(m.params); }
});
const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++seq; pend.set(id, { ok, ko }); ws.send(JSON.stringify({ id, method, params })); });
const umaVez = method => new Promise(r => ouvintes.set(method, p => { ouvintes.delete(method); r(p); }));
const js = async expr => {
  const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};


// Relógio próprio: timers, rAF e animações CSS andam só quando o script manda (sem engasgo, sem tempo virtual do Chrome)
const RELOGIO = `(() => {
  let agora = 0, seq = 1; const t0 = Date.now(), fila = [], rafs = [], vistas = new WeakMap();
  performance.now = () => agora; Date.now = () => t0 + agora;
  const agenda = (fn, ms, a, rep) => { const id = seq++; fila.push({ id, quando: agora + Math.max(0, +ms || 0), fn: typeof fn === 'function' ? () => fn(...a) : () => {}, rep: rep ? Math.max(1, +ms || 1) : 0 }); return id; };
  const tira = id => { const i = fila.findIndex(t => t.id === id); if (i >= 0) fila.splice(i, 1); };
  window.setTimeout = (fn, ms, ...a) => agenda(fn, ms, a, false); window.clearTimeout = tira;
  window.setInterval = (fn, ms, ...a) => agenda(fn, ms, a, true); window.clearInterval = tira;
  window.requestAnimationFrame = fn => { const id = seq++; rafs.push({ id, fn }); return id; };
  window.cancelAnimationFrame = id => { const i = rafs.findIndex(r => r.id === id); if (i >= 0) rafs.splice(i, 1); };
  Element.prototype.scrollIntoView = function () {
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    window.__alvo = this.getBoundingClientRect().top + scrollY - pad;
  };
  const anima = antes => {
    for (const an of document.getAnimations()) {
      if (!vistas.has(an)) { vistas.set(an, antes); an.pause(); }
      const t = agora - vistas.get(an), fim = an.effect.getComputedTiming().endTime;
      if (fim !== Infinity && t >= fim) { try { an.finish(); } catch (e) { an.currentTime = fim; } }
      else an.currentTime = t;
    }
  };
  window.__tick = ms => {
    const antes = agora, alvo = agora + ms;
    anima(antes);
    for (;;) {
      fila.sort((a, b) => a.quando - b.quando); const t = fila[0];
      if (!t || t.quando > alvo) break;
      agora = t.quando;
      if (t.rep) t.quando += t.rep; else fila.shift();
      try { t.fn(); } catch (e) { console.error(e); }
    }
    agora = alvo;
    rafs.splice(0).forEach(r => { try { r.fn(agora); } catch (e) { console.error(e); } });
    anima(antes);
  };
  const css = () => { const s = document.createElement('style'); s.textContent = 'html{scroll-behavior:auto!important}'; document.head.appendChild(s); };
  document.head ? css() : addEventListener('DOMContentLoaded', css);
})()`;

await cdp('Page.enable'); await cdp('Runtime.enable');
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: RELOGIO });
await cdp('Page.setBypassCSP', { enabled: true });
await cdp('Emulation.setDeviceMetricsOverride', TELA);
if (TELA.mobile) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
const carregou = umaVez('Page.loadEventFired');
await cdp('Page.navigate', { url: URL });
// deixa a página carregar (fontes, foto do hero) em tempo virtual
await Promise.race([carregou, espera(20000)]);
await js(`document.fonts.ready.then(() => Promise.all([...document.images].filter(i => i.loading !== 'lazy').map(i => i.decode().catch(() => {}))))`);
await espera(500);
await avancar(1500);

// ffmpeg recebe JPEG pelo stdin
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p', '-r', String(FPS),
  '-movflags', '+faststart', '-map_metadata', '-1', SAIDA], { stdio: ['pipe', 'inherit', 'inherit'] });
let quadros = 0;

async function avancar(ms) { await js(`__tick(${ms})`); }
async function quadro() {
  await avancar(PASSO);
  const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 94, captureBeyondViewport: false });
  const buf = Buffer.from(data, 'base64');
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  quadros++; if (quadros % 150 === 0) console.log(`${quadros} quadros (${(quadros / FPS).toFixed(0)} s)`);
}
async function seguirAlvo(ms = 1400) {
  const y = await js('(() => { const y = window.__alvo; window.__alvo = undefined; return y; })()');
  if (typeof y === 'number') await rolarAte(y, ms);
}
const segurar = async ms => { for (let t = 0; t < ms; t += PASSO) await quadro(); };
const suave = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;   // ease-in-out cúbico

// ---------- ferramentas de cena ----------
await js(`(() => {
  const s = document.createElement('style');
  s.textContent = \`
    #cursor{position:fixed;left:0;top:0;z-index:9999;pointer-events:none;width:22px;height:22px;transform:translate(-100px,-100px);transition:none}
    #cursor svg{display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))}
    .toque{position:fixed;z-index:9999;pointer-events:none;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;
      border:2px solid rgba(255,255,255,.95);background:rgba(255,255,255,.28);box-shadow:0 0 0 1px rgba(0,0,0,.25);
      animation:toque .55s ease-out forwards}
    @keyframes toque{from{transform:scale(.4);opacity:1}to{transform:scale(1.25);opacity:0}}\`;
  document.head.appendChild(s);
  ${MODO === 'desktop' ? `const c = document.createElement('div'); c.id = 'cursor';
  c.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2l14 9.5-6.2 1.2L14.5 20l-2.9 1.3-3.6-7.4L3 18.2z" fill="#fff" stroke="#111" stroke-width="1.2" stroke-linejoin="round"/></svg>';
  document.body.appendChild(c);` : ''}
  window.__cur = {x: innerWidth * .62, y: innerHeight * .55};
})()`);

const topoH = () => js(`parseFloat(getComputedStyle(document.querySelector('.topo')).height)`);
async function rolarAte(y, ms = 1300) {
  const y0 = await js('scrollY');
  const max = await js('document.documentElement.scrollHeight - innerHeight');
  y = Math.max(0, Math.min(max, y));
  const n = Math.max(1, Math.round(ms / PASSO));
  for (let i = 1; i <= n; i++) {
    await js(`scrollTo({top:${y0 + (y - y0) * suave(i / n)},behavior:'instant'})`);
    await quadro();
  }
}
async function rolarPara(sel, ajuste = 0, ms) {
  const h = await topoH();
  const y = await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e.getBoundingClientRect().top + scrollY; })()`);
  await rolarAte(y - h + ajuste, ms);
}
async function centro(sel) {
  // se o alvo está fora da tela, rola com suavidade até ele antes de clicar
  const [topo, base, alturaTela, h] = await js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.top, r.bottom, innerHeight, parseFloat(getComputedStyle(document.querySelector('.topo')).height)]; })()`);
  if (topo < h + 16 || base > alturaTela - 24) {
    const y = await js('scrollY');
    await rolarAte(y + topo - alturaTela * .5, 800);
  }
  return js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + Math.min(r.width/2, 120), r.top + r.height/2]; })()`);
}
async function moverCursor(x, y, ms = 650) {
  if (MODO !== 'desktop') return;
  const [x0, y0] = await js('[__cur.x, __cur.y]');
  const n = Math.max(1, Math.round(ms / PASSO));
  for (let i = 1; i <= n; i++) {
    const t = suave(i / n);
    await js(`__cur.x=${x0 + (x - x0) * t};__cur.y=${y0 + (y - y0) * t};document.getElementById('cursor').style.transform='translate('+__cur.x+'px,'+__cur.y+'px)'`);
    await quadro();
  }
}
async function clicar(sel, { mover = 650 } = {}) {
  const [x, y] = await centro(sel);
  await moverCursor(x, y, mover);
  await segurar(120);
  await js(`(() => { const t = document.createElement('div'); t.className = 'toque'; t.style.left = '${x}px'; t.style.top = '${y}px';
    document.body.appendChild(t); setTimeout(() => t.remove(), 700);
    const e = document.querySelector(${JSON.stringify(sel)}); e.focus({preventScroll:true}); e.click(); })()`);
}
async function digitar(sel, texto, porLetra = 55) {
  await clicar(sel, { mover: 450 });
  for (const ch of texto) {
    await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value += ${JSON.stringify(ch)}; e.dispatchEvent(new Event('input', {bubbles:true})); })()`);
    await segurar(porLetra);
  }
  await js(`document.querySelector(${JSON.stringify(sel)}).blur()`);
}
async function escolher(sel, valor) {
  await clicar(sel, { mover: 450 });
  await segurar(250);
  await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(valor)}; e.dispatchEvent(new Event('change', {bubbles:true})); e.blur(); })()`);
  await segurar(250);
}

// ---------- roteiro ----------
if (MODO === 'desktop') {
  await segurar(2600);                                   // hero, a rota se desenha
  await moverCursor(330, 690, 900); await segurar(500);  // passa pelo botão
  await rolarPara('#sobre', 0, 1500); await segurar(2600);
  await rolarPara('.manifesto', 0, 1500); await segurar(3200);
  await rolarPara('#o-que-fazemos', 0, 1500); await segurar(1800);
  await rolarPara('#o-que-fazemos dl', -60, 1200); await segurar(2200);
  await rolarPara('.valores', 0, 1400); await segurar(2400);
  await rolarPara('#para-onde-vamos', 0, 1400); await segurar(2800);
  await rolarPara('.publicos', 0, 1400); await segurar(2000);
  await clicar('.publicos .lado-papel .botao');         // "Falar com o comercial" leva ao formulário
  await segurar(200); await seguirAlvo(1500); await segurar(900);
  await digitar('#e-nome', 'Mariana Costa');
  await digitar('#e-empresa', 'Loja Exemplo');
  await digitar('#e-email', 'mariana@lojaexemplo.com.br', 40);
  await digitar('#e-tel', '11987654321', 80);
  await escolher('#e-volume', 'De 5.000 a 20.000');
  await clicar('#e-lgpd', { mover: 500 }); await segurar(500);
  await clicar('#fale-com-o-comercial button[type=submit]'); await segurar(700);
  await rolarPara('#ok-empresa', -48, 900); await segurar(2400);
  await rolarAte(1e6, 1600); await segurar(2400);       // rodapé
  await rolarAte(0, 2200); await segurar(1800);         // volta ao topo
} else {
  await segurar(2600);
  await clicar('.abre-menu'); await segurar(1700);
  await clicar('.abre-menu'); await segurar(700);       // fecha o menu
  await rolarPara('#sobre', 0, 1400); await segurar(1800);
  await rolarPara('#sobre .lado-papel', 0, 1300); await segurar(2000);
  await rolarPara('.manifesto', 0, 1300); await segurar(1600);
  await rolarPara('.manifesto .conteudo p:nth-of-type(3)', -80, 1300); await segurar(2200);
  await rolarPara('#o-que-fazemos', 0, 1300); await segurar(1800);
  await rolarPara('#o-que-fazemos dl', -40, 1300); await segurar(2000);
  await rolarPara('.valores', 0, 1300); await segurar(1600);
  await rolarPara('.valores .claro', 0, 1100); await segurar(1400);
  await rolarPara('#para-onde-vamos', 0, 1300); await segurar(2600);
  await rolarPara('.publicos', 0, 1300); await segurar(1500);
  await rolarPara('.publicos .lado-foto', 0, 1100); await segurar(1000);
  await clicar('.publicos .lado-foto .botao'); await segurar(200); await seguirAlvo(1400); await segurar(900);   // "Quero rodar com a CR"
  await digitar('#r-nome', 'Rafael Souza');
  await digitar('#r-tel', '19991234567', 80);
  await digitar('#r-cidade', 'Campinas');
  await escolher('#r-veiculo', 'Moto');
  await escolher('#r-exp', 'Já faço entregas por aplicativo');
  await clicar('#r-lgpd'); await segurar(500);
  await clicar('#seja-entregador button[type=submit]'); await segurar(700);
  await rolarPara('#ok-entregador', -32, 900); await segurar(2400);
  await rolarAte(1e6, 1500); await segurar(2200);
  await rolarAte(0, 2400); await segurar(1600);
}

ff.stdin.end();
await new Promise(r => ff.on('close', r));
ws.close(); chrome.kill();
console.log(`${SAIDA}: ${quadros} quadros (${(quadros / FPS).toFixed(1)} s)`);
process.exit(0);
