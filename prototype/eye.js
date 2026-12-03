import { EyeRenderer, IRIS_FIBERS } from '../js/eye/renderer.js';
import { Gaze, Pupil, Blink, screenToGaze } from '../js/eye/behavior.js';

const params = new URLSearchParams(location.search);
const CAPTURE = params.has('capture');          // modo determinístico para gravar capturas/vídeo
const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const toque = window.matchMedia('(pointer: coarse)').matches;

const canvas = document.getElementById('olho');
const renderer = new EyeRenderer(canvas, { preserve: CAPTURE });

const $ = (s) => document.querySelector(s);
const leituras = Object.fromEntries([...document.querySelectorAll('[data-r]')].map((el) => [el.dataset.r, el]));

if (!renderer.supported) {
    document.body.insertAdjacentHTML('beforeend', '<p class="sem-webgl">Este navegador não tem WebGL2. No site, aqui entra a imagem estática do olho.</p>');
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
document.querySelectorAll('[data-c]').forEach((el) => el.addEventListener('input', () => { lerAjustes(); if (reduzido && renderer.ready) passo(0); }));
lerAjustes();
if (!toque && !CAPTURE) $('[data-painel]').open = true;

// ---------- Layout ----------
const vista = { w: 1, h: 1, aspect: 1, radius: 0.3, offset: [0, 0] };
function medir() {
    vista.w = window.innerWidth;
    vista.h = window.innerHeight;
    vista.aspect = vista.w / vista.h;
    if (vista.aspect < 0.9) {
        // celular: íris com ~45 % da largura da tela
        vista.radius = Math.min(0.40 * vista.aspect, 0.42);
        vista.offset = [0, 0.04];
    } else {
        // desktop: levemente à direita, deixando espaço para o nome
        vista.radius = 0.36;
        vista.offset = [Math.min(vista.aspect * 0.18, 0.32), 0];
    }
    const dpr = Math.min(window.devicePixelRatio || 1, toque ? 1.5 : 2);
    renderer.resize(vista.w, vista.h, dpr, toque ? 0.7 : 0.85);
}
window.addEventListener('resize', () => { medir(); if (reduzido && renderer.ready) passo(0); });

// Ponto da tela (px) -> unidades do shader (altura = 1, relativo ao centro do olho)
function paraOlho(x, y) {
    return [(x - vista.w / 2) / vista.h - vista.offset[0], (vista.h / 2 - y) / vista.h - vista.offset[1]];
}

// ---------- Estado ----------
const gaze = new Gaze();
const pupil = new Pupil();
const blink = new Blink();
// saccades grandes às vezes vêm com uma piscada
gaze.onSaccade = (amp) => { if (amp > 18 && Math.random() < 0.35) blink.trigger(); };
const estado = {
    luz: [-0.35, 0.25],          // ponto de luz (cursor/dedo)
    alvo: [-0.35, 0.25],
    ultimoGesto: -10,
    ocioso: { proximo: 0 },
    tempo: 0,
    abertura: reduzido ? 1 : 0
};
if (reduzido) {
    gaze.enabled = false;
    pupil.hippusOn = false;
    blink.enabled = false;
}
// Abertura: o olho começa olhando para o lado e dá a primeira saccade para quem visita
gaze.pos.x = gaze.target.x = reduzido ? -6 : 24;
gaze.pos.y = gaze.target.y = reduzido ? 3 : -8;

function aoMover(x, y) {
    estado.luz = paraOlho(x, y);
    estado.alvo = estado.luz;
    estado.ultimoGesto = estado.tempo;
}
window.addEventListener('pointermove', (e) => aoMover(e.clientX, e.clientY));
window.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas) return;
    aoMover(e.clientX, e.clientY);
    pedirGiroscopio();
});

// Giroscópio no celular (no iOS só depois de um toque)
let giroPedido = false;
function pedirGiroscopio() {
    if (!toque || giroPedido || !window.DeviceOrientationEvent) return;
    giroPedido = true;
    const ligar = () => window.addEventListener('deviceorientation', (e) => {
        if (e.beta == null) return;
        const gx = Math.max(-1, Math.min(1, (e.gamma || 0) / 30));
        const gy = Math.max(-1, Math.min(1, ((e.beta || 0) - 45) / 30));
        estado.alvo = [gx * 0.5 * vista.aspect, -gy * 0.4];
        estado.ultimoGesto = estado.tempo;
    });
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then((r) => { if (r === 'granted') ligar(); }).catch(() => {});
    } else ligar();
}

// Pontos de interesse para quando ninguém interage (o nome e o botão, no site)
const interesses = () => [
    paraOlho(vista.w * 0.18, vista.h * 0.78),
    paraOlho(vista.w * 0.22, vista.h * 0.9),
    paraOlho(vista.w * 0.5, vista.h * 0.5),
    paraOlho(vista.w * 0.8, vista.h * 0.2)
];

$('[data-abertura]').addEventListener('click', () => {
    estado.abertura = 0;
    gaze.pos.x = gaze.target.x = 24;
    gaze.pos.y = gaze.target.y = -8;
    gaze.state = 'fix';
});

// ---------- Tela de projeto para o reflexo (cena 03) ----------
function telaExemplo() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 640;
    const g = c.getContext('2d');
    g.fillStyle = '#F2F1ED'; g.fillRect(0, 0, 1024, 640);
    g.fillStyle = '#1d1d1b'; g.fillRect(0, 0, 1024, 56);
    g.fillStyle = '#2E6B5E'; g.fillRect(64, 120, 420, 70); g.fillRect(64, 210, 340, 70);
    g.fillStyle = '#C9A66B'; g.fillRect(560, 110, 400, 400);
    g.fillStyle = '#1d1d1b'; g.fillRect(64, 330, 160, 48);
    return c;
}
let telaCarregada = false;
function carregarTela() {
    if (telaCarregada) return;
    telaCarregada = true;
    renderer.setScreen(telaExemplo());
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => renderer.setScreen(img);
    img.src = 'https://i.ibb.co/HT0hfPRK/Captura-de-tela-2026-03-28-212042.png';
}

// ---------- Loop ----------
const ease = (t) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
let fpsAcc = 0, fpsN = 0, fps = 0;
let telaMix = 0;

function passo(dt, desenhar = true) {
    estado.tempo += dt;
    const t = estado.tempo;

    // abertura (cena 01): ruído assenta, foco fecha, e a primeira saccade vai até quem visita
    if (estado.abertura < 1) estado.abertura = Math.min(1, estado.abertura + dt / 3.2);
    const ab = estado.abertura;
    const ruido = reduzido ? 0 : 1 - ease(ab * 1.15);
    const desfoque = reduzido ? 0 : 1 - ease(ab * 1.3);

    // alvo do olhar: o visitante; ocioso há 4 s passeia pelos pontos de interesse
    let alvo = estado.alvo;
    if (ab < 0.55) {
        alvo = [vista.radius * 1.2, -0.15];
    } else if (t - estado.ultimoGesto > 4 && !reduzido) {
        if (t > estado.ocioso.proximo) {
            const lista = interesses();
            estado.ocioso.ponto = lista[Math.floor(Math.random() * lista.length)];
            estado.ocioso.proximo = t + 1.2 + Math.random() * 1.8;
        }
        alvo = estado.ocioso.ponto || alvo;
    } else if (ab < 1 && t - estado.ultimoGesto > 4) {
        alvo = [0, 0];
    }
    const [gx, gy] = screenToGaze(alvo[0], alvo[1], vista.radius);
    gaze.setTarget(gx, gy);
    gaze.update(dt);

    // pupila: estímulo = quão perto a luz está do centro do olho
    const d = Math.hypot(estado.luz[0], estado.luz[1]) / vista.radius;
    const estimulo = 0.08 + 0.85 * Math.exp(-d * d / 2.4);
    let r = pupil.update(dt, ajustes.auto ? estimulo : 0, 0);
    if (!ajustes.auto) r = ajustes.pupila;
    if (reduzido && ajustes.auto) r = 0.17;

    telaMix += ((ajustes.tela ? 0.85 : 0) - telaMix) * (1 - Math.exp(-dt / 0.25));
    if (ajustes.tela) carregarTela();

    const pisc = Math.max(blink.update(dt), reduzido ? 0 : 1 - ease(ab * 2.2));
    if (!desenhar) return;
    renderer.render({
        time: t,
        offset: vista.offset,
        radius: vista.radius,
        rot: gaze.matrix(),
        light: estado.luz,
        lightI: 1.25,
        pupil: r,
        ior: ajustes.ior,
        hue: ajustes.cor * Math.PI / 180,
        vessels: ajustes.vasos,
        corneaR: ajustes.cornea,
        screenMix: telaMix,
        grain: ajustes.grao,
        blur: Math.max(ajustes.foco, desfoque),
        noise: ruido,
        blink: pisc,
        lidLook: Math.max(-1, Math.min(1, gaze.out.y / 20))
    });

    // leituras medidas de verdade
    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 1) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
    leituras.fps.textContent = fps ? fps.toFixed(0) : '—';
    leituras.buffer.textContent = renderer.bufferSize.join(' × ');
    leituras.sacc.textContent = gaze.saccades;
    leituras.micro.textContent = gaze.micro;
    leituras.pupila.textContent = r.toFixed(3);
    leituras.fibras.textContent = IRIS_FIBERS;
    leituras.piscadas.textContent = blink.count;
}

let ultimo = 0, rodando = false;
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
document.addEventListener('visibilitychange', () => {
    if (document.hidden) rodando = false; else iniciar();
});

await renderer.init();
medir();

if (CAPTURE) {
    // Interface para o gravador headless: avança o tempo em passos fixos
    window.__olho = {
        passo: (dt, d = true) => passo(dt, d),
        mover: (x, y) => aoMover(x, y),
        gaze, pupil, blink, estado, ajustes,
        definir: (nome, valor) => { const el = document.querySelector(`[data-c="${nome}"]`); if (el.type === 'checkbox') el.checked = valor; else el.value = valor; lerAjustes(); }
    };
    window.__pronto = true;
} else {
    iniciar();
}
