import { PhotoEyeRenderer } from '../js/eye/photo.js';
import { Gaze, Pupil, Blink, screenToGaze } from '../js/eye/behavior.js';
import { FOTO } from './photo-config.js';

const params = new URLSearchParams(location.search);
const CAPTURE = params.has('capture');
const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const toque = window.matchMedia('(pointer: coarse)').matches;

const canvas = document.getElementById('olho');
const renderer = new PhotoEyeRenderer(canvas, { preserve: CAPTURE });
const $ = (s) => document.querySelector(s);
const leituras = Object.fromEntries([...document.querySelectorAll('[data-r]')].map((el) => [el.dataset.r, el]));

if (!renderer.supported) {
    document.body.insertAdjacentHTML('beforeend', '<p class="sem-webgl">Este navegador não tem WebGL2.</p>');
    throw new Error('sem WebGL2');
}

// ---------- Ajustes ----------
const ajustes = {};
function lerAjustes() {
    document.querySelectorAll('[data-c]').forEach((el) => {
        ajustes[el.dataset.c] = el.type === 'checkbox' ? el.checked : parseFloat(el.value);
        const out = document.querySelector(`[data-o="${el.dataset.c}"]`);
        if (out) out.textContent = el.value;
    });
    $('#c-pupila').disabled = ajustes.auto;
}
document.querySelectorAll('[data-c]').forEach((el) => el.addEventListener('input', () => { lerAjustes(); if (reduzido && pronto) passo(0); }));
lerAjustes();
if (!toque && !CAPTURE) $('[data-painel]').open = true;

// ---------- Layout ----------
// O "raio" usado para converter o cursor em ângulo de olhar é o raio do globo na tela (~2,1 × íris).
const vista = { w: 1, h: 1, aspect: 1, iris: 0.1, offset: [0, 0] };
function medir() {
    vista.w = window.innerWidth;
    vista.h = window.innerHeight;
    vista.aspect = vista.w / vista.h;
    if (vista.aspect < 0.9) {
        vista.iris = 0.225 * vista.aspect;              // íris com ~45 % da largura
        vista.offset = [0, 0.04];
    } else {
        vista.iris = 0.13;
        vista.offset = [Math.min(vista.aspect * 0.18, 0.32), 0];
    }
    const dpr = Math.min(window.devicePixelRatio || 1, toque ? 1.5 : 2);
    renderer.resize(vista.w, vista.h, dpr, toque ? 0.75 : 0.9);
}
window.addEventListener('resize', () => { medir(); if (reduzido && pronto) passo(0); });

function paraOlho(x, y) {
    return [(x - vista.w / 2) / vista.h - vista.offset[0], (vista.h / 2 - y) / vista.h - vista.offset[1]];
}

// ---------- Estado ----------
const gaze = new Gaze();
const pupil = new Pupil();
const blink = new Blink();
gaze.onSaccade = (amp) => { if (amp > 18 && Math.random() < 0.35) blink.trigger(); };
const estado = { luz: [-0.3, 0.2], alvo: [-0.3, 0.2], ultimoGesto: -10, ocioso: { proximo: 0 }, tempo: 0, abertura: reduzido ? 1 : 0 };
if (reduzido) { gaze.enabled = false; pupil.hippusOn = false; blink.enabled = false; }
gaze.pos.x = gaze.target.x = reduzido ? 0 : 22;
gaze.pos.y = gaze.target.y = reduzido ? 0 : -6;

function aoMover(x, y) {
    estado.luz = paraOlho(x, y);
    estado.alvo = estado.luz;
    estado.ultimoGesto = estado.tempo;
}
window.addEventListener('pointermove', (e) => aoMover(e.clientX, e.clientY));
window.addEventListener('pointerdown', (e) => { if (e.target === canvas) aoMover(e.clientX, e.clientY); });

const interesses = () => [
    paraOlho(vista.w * 0.18, vista.h * 0.78),
    paraOlho(vista.w * 0.22, vista.h * 0.9),
    paraOlho(vista.w * 0.5, vista.h * 0.5),
    paraOlho(vista.w * 0.8, vista.h * 0.2)
];

$('[data-abertura]').addEventListener('click', () => {
    estado.abertura = 0;
    gaze.pos.x = gaze.target.x = 22;
    gaze.pos.y = gaze.target.y = -6;
    gaze.state = 'fix';
});
$('[data-piscar]').addEventListener('click', () => blink.trigger());

// ---------- Loop ----------
const ease = (t) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
let fpsAcc = 0, fpsN = 0, fps = 0;

function passo(dt, desenhar = true) {
    estado.tempo += dt;
    const t = estado.tempo;
    if (estado.abertura < 1) estado.abertura = Math.min(1, estado.abertura + dt / 3.2);
    const ab = estado.abertura;
    const ruido = reduzido ? 0 : 1 - ease(ab * 1.15);
    const desfoque = reduzido ? 0 : 1 - ease(ab * 1.3);
    const raioGlobo = vista.iris * 2.1;

    let alvo = estado.alvo;
    if (ab < 0.55) alvo = [raioGlobo * 1.2, -0.12];
    else if (t - estado.ultimoGesto > 4 && !reduzido) {
        if (t > estado.ocioso.proximo) {
            const lista = interesses();
            estado.ocioso.ponto = lista[Math.floor(Math.random() * lista.length)];
            estado.ocioso.proximo = t + 1.2 + Math.random() * 1.8;
        }
        alvo = estado.ocioso.ponto || alvo;
    }
    const [gx, gy] = screenToGaze(alvo[0], alvo[1], raioGlobo);
    gaze.setTarget(gx, gy);
    gaze.update(dt);

    const d = Math.hypot(estado.luz[0], estado.luz[1]) / raioGlobo;
    const estimulo = 0.08 + 0.85 * Math.exp(-d * d / 2.4);
    let r = pupil.update(dt, ajustes.auto ? estimulo : 0, 0);
    if (!ajustes.auto) r = ajustes.pupila;
    if (reduzido && ajustes.auto) r = 0.17;

    const pisc = Math.max(blink.update(dt), reduzido ? 0 : 1 - ease(ab * 2.2));

    // ângulos -> deslocamento da íris na foto (px): olhar para cima move a íris para cima (y da imagem diminui)
    const R = FOTO.iris.r;
    const amp = ajustes.olhar;
    const gazePx = [Math.tanh(gaze.out.x / 28) * R * 0.95 * amp, -Math.tanh(gaze.out.y / 22) * R * 0.28 * amp];

    if (desenhar) {
        renderer.render({
            time: t,
            offset: vista.offset,
            scale: R / vista.iris,
            pupilPx: Math.min(r / 0.48 * R, R * 0.62),
            gazePx,
            blink: pisc,
            light: estado.luz,
            lightI: 1.0,
            grain: ajustes.grao,
            blur: desfoque,
            noise: ruido,
            debug: ajustes.debug
        });
    }

    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 1) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
    leituras.fps.textContent = fps ? fps.toFixed(0) : '—';
    leituras.buffer.textContent = renderer.bufferSize.join(' × ');
    leituras.sacc.textContent = gaze.saccades;
    leituras.micro.textContent = gaze.micro;
    leituras.pupila.textContent = r.toFixed(3);
    leituras.piscadas.textContent = blink.count;
}

let ultimo = 0, rodando = false, pronto = false;
function quadro(agora) {
    if (!rodando) return;
    const dt = ultimo ? Math.min((agora - ultimo) / 1000, 1 / 20) : 1 / 60;
    ultimo = agora;
    passo(dt);
    if (!reduzido) requestAnimationFrame(quadro);
}
function iniciar() {
    if (rodando) return;
    rodando = true; ultimo = 0;
    requestAnimationFrame(quadro);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) rodando = false; else iniciar(); });

const img = new Image();
img.src = new URL(FOTO.src, import.meta.url).href;
await img.decode();
await renderer.init(img, FOTO);
medir();
pronto = true;

if (CAPTURE) {
    window.__olho = { passo: (dt, d = true) => passo(dt, d), mover: aoMover, gaze, pupil, blink, estado, ajustes,
        definir: (nome, valor) => { const el = document.querySelector(`[data-c="${nome}"]`); if (el.type === 'checkbox') el.checked = valor; else el.value = valor; lerAjustes(); } };
    window.__pronto = true;
} else {
    iniciar();
}
