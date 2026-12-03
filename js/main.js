/* Caíque Alonso — "O olho"
   Zero dependências em runtime: HTML, CSS, JavaScript (ES modules) e WebGL2 + GLSL escritos à mão. */

/* Links das redes sociais: troque '#' pelos endereços reais. */
const LINKS = {
    whatsapp: '#',
    instagram: '#',
    linkedin: '#'
};

import { initLinks, initRelogio, initNav, initEntradas, initPalavras, initRevela, initLuzFoto, initCursor } from './ui.js';
import { initCenas } from './scroll.js';
import { initLeituras } from './readouts.js';
import { Mola, clamp, easeOut, reduzido as rm } from './util.js';
import { Gaze, Pupil, Blink, screenToGaze } from './eye/behavior.js';
import { PhotoEyeRenderer } from './eye/photo.js';
import { FOTO } from './eye/foto.js';

const reduzido = rm();
const toque = window.matchMedia('(pointer: coarse)').matches;

initLinks(LINKS);
initRelogio();
initNav();
initEntradas();
initCursor();
const atualizarPalavras = initPalavras();
const atualizarRevela = initRevela();
const luzFoto = initLuzFoto();
const medirCenas = initCenas();
const leituras = initLeituras();

// ---------- Rolagem (para o que não depende do olho) ----------
let rolagemPendente = true;
window.addEventListener('scroll', () => { rolagemPendente = true; }, { passive: true });
window.addEventListener('resize', () => { rolagemPendente = true; });
function aoRolar() {
    if (!rolagemPendente) return;
    rolagemPendente = false;
    atualizarPalavras();
    atualizarRevela();
}

// ---------- O olho ----------
const canvas = document.getElementById('olho');
const poster = document.querySelector('[data-poster]');
const renderer = new PhotoEyeRenderer(canvas);

if (!renderer.supported) {
    // Sem WebGL2: imagem estática do olho, renderizada pelo próprio shader
    poster.hidden = false;
    const loopSimples = () => { aoRolar(); requestAnimationFrame(loopSimples); };
    requestAnimationFrame(loopSimples);
} else {
    iniciarOlho().catch((erro) => {
        console.warn("olho: usando a imagem estática", erro);
        poster.hidden = false;
        const loopSimples = () => { aoRolar(); requestAnimationFrame(loopSimples); };
        requestAnimationFrame(loopSimples);
    });
}

async function iniciarOlho() {
    // ---------- Enquadramento por cena (unidades de altura da tela; x relativo ao centro) ----------
    const vista = { w: 1, h: 1, aspect: 1 };
    function medir() {
        vista.w = window.innerWidth;
        vista.h = window.innerHeight;
        vista.aspect = vista.w / vista.h;
        const dpr = Math.min(window.devicePixelRatio || 1, toque ? 1.5 : 2);
        renderer.resize(vista.w, vista.h, dpr, toque ? 0.7 : 0.85);
        leituras.resolucao(...renderer.bufferSize);
    }
    function enquadramento(cena) {
        const a = vista.aspect;
        if (a < 0.9) {
            // celular: na abertura a íris ocupa ~45 % da largura; depois o olho recua para o canto
            switch (cena) {
                case 1: return { x: 0.02 * a, y: 0.2, iris: 0.18 * a, op: 1 };
                case 2: return { x: a * 0.28, y: 0.38, iris: 0.07 * a, op: 0.32 };
                case 3: return { x: a * 0.28, y: 0.38, iris: 0.07 * a, op: 0.45 };
                default: return { x: 0, y: 0.25, iris: 0.16 * a, op: 0.2 };
            }
        }
        // desktop: levemente fora do centro, à direita; nas cenas 02 e 03 menor, na coluna da direita
        switch (cena) {
            case 1: return { x: Math.min(a * 0.27, 0.56), y: 0.07, iris: 0.105, op: 1 };
            case 2: return { x: a * 0.33, y: 0.06, iris: 0.075, op: 1 };
            case 3: return { x: a * 0.33, y: 0.0, iris: 0.08, op: 1 };
            default: return { x: a * 0.33, y: 0.04, iris: 0.1, op: 1 };
        }
    }

    // ---------- Comportamento ----------
    const gaze = new Gaze();
    const pupil = new Pupil();
    const blink = new Blink();
    gaze.onSaccade = (amp) => { if (amp > 18 && Math.random() < 0.3) blink.trigger(); };
    if (reduzido) { gaze.enabled = false; pupil.hippusOn = false; blink.enabled = false; }

    const mx = new Mola(0, 0.9), my = new Mola(0, 0.9), mi = new Mola(0.1, 0.9), mo = new Mola(1, 0.9), mScreen = new Mola(0, 0.35), mFoco = new Mola(0, 0.6);
    const estado = {
        luz: null,              // último ponto do cursor/dedo (px)
        ultimoGesto: -10,
        ocioso: { proximo: 0, ponto: null },
        tempo: 0,
        abertura: reduzido ? 1 : 0,
        cena: 1,
        olharTopoAte: 0,
        acomodacao: 0
    };
    // A abertura começa com o olho desviado; a primeira saccade vai até quem visita
    gaze.pos.x = gaze.target.x = reduzido ? 0 : 20;
    gaze.pos.y = gaze.target.y = reduzido ? 0 : -5;

    const aoMover = (x, y) => { estado.luz = [x, y]; estado.ultimoGesto = estado.tempo; luzFoto(x, y); };
    window.addEventListener('pointermove', (e) => aoMover(e.clientX, e.clientY), { passive: true });
    window.addEventListener('pointerdown', (e) => { aoMover(e.clientX, e.clientY); pedirGiroscopio(); }, { passive: true });

    // Giroscópio (no iOS a permissão só pode ser pedida depois de um toque)
    let giroPedido = false, giro = null;
    function pedirGiroscopio() {
        if (!toque || giroPedido || reduzido || !window.DeviceOrientationEvent) return;
        giroPedido = true;
        const ligar = () => window.addEventListener('deviceorientation', (e) => {
            if (e.beta == null) return;
            giro = [clamp((e.gamma || 0) / 30, -1, 1), clamp(((e.beta || 0) - 45) / 30, -1, 1)];
        });
        if (typeof DeviceOrientationEvent.requestPermission === 'function') {
            DeviceOrientationEvent.requestPermission().then((r) => { if (r === 'granted') ligar(); }).catch(() => {});
        } else ligar();
    }

    // "Voltar ao olho": o olho dá uma saccade para o topo
    const linkOlho = document.querySelector('[data-olhar-topo]');
    ['pointerenter', 'focus'].forEach((ev) => linkOlho.addEventListener(ev, () => { estado.olharTopoAte = estado.tempo + 1.6; }));
    // No celular, tocar em "Enviar pedido" faz o olho pulsar
    document.querySelector('[data-enviar]').addEventListener('pointerdown', () => { pupil.r = Math.max(0.1, pupil.r * 0.7); blink.trigger(); });

    // Pontos de interesse quando ninguém interage há 4 s
    const centro = (sel) => {
        const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vista.h) return null;
        return [r.left + r.width / 2, r.top + r.height / 2];
    };
    const interesses = () => [centro('.hero__nome'), centro('[data-olhar-alvo]'), centro('.secao-titulo'), centro('.projeto__quadro'), centro('.contato__titulo'), [vista.w * 0.5, vista.h * 0.5]].filter(Boolean);

    // ---------- Capturas dos projetos para o reflexo na córnea (cena 03) ----------
    const telas = [];
    document.querySelectorAll('[data-projeto] img').forEach((src, i) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.decoding = 'async';
        img.onload = () => { telas[i] = img; };
        img.src = src.currentSrc || src.src;
    });
    let telaAtual = -1;

    // ---------- Carrega a foto e compila os shaders (sem travar o primeiro quadro) ----------
    const foto = new Image();
    foto.src = FOTO.src;
    await foto.decode();
    await renderer.init(foto, FOTO);
    medir();
    window.addEventListener('resize', medir);

    // posição inicial sem animação
    const e0 = enquadramento(1);
    mx.set(e0.x); my.set(e0.y); mi.set(e0.iris); mo.set(e0.op);

    function paraOlho(px, py) {
        return [(px - vista.w / 2) / vista.h - mx.v, (vista.h / 2 - py) / vista.h - my.v];
    }

    function passo(dt) {
        estado.tempo += dt;
        const t = estado.tempo;
        aoRolar();
        const cenaInfo = medirCenas();
        if (cenaInfo.cena !== estado.cena) {
            // entrar na cena 02 é acomodar o foco: desfoca e fecha no nítido
            if (cenaInfo.cena === 2 && !reduzido) { mFoco.set(0.55); estado.acomodacao = 1; }
            estado.cena = cenaInfo.cena;
        }
        const alvoQ = enquadramento(estado.cena);
        if (reduzido) { mx.set(alvoQ.x); my.set(alvoQ.y); mi.set(alvoQ.iris); mo.set(alvoQ.op); }
        else { mx.passo(alvoQ.x, dt); my.passo(alvoQ.y, dt); mi.passo(alvoQ.iris, dt); mo.passo(alvoQ.op, dt); }
        const raioGlobo = mi.v * 2.1;

        // abertura (cena 01): ruído pesado e desfoque que assentam
        if (estado.abertura < 1) estado.abertura = Math.min(1, estado.abertura + dt / 3.2);
        const ab = estado.abertura;
        const ruido = reduzido ? 0 : 1 - easeOut(ab * 1.15);
        const desfoque = reduzido ? 0 : 1 - easeOut(ab * 1.3);

        // alvo do olhar
        let alvo = estado.luz ? paraOlho(...estado.luz) : [0, 0];
        if (giro && t - estado.ultimoGesto > 1) alvo = [giro[0] * 0.5 * vista.aspect, -giro[1] * 0.4];
        if (ab < 0.55) alvo = [raioGlobo * 1.3, -0.1];
        else if (t < estado.olharTopoAte) alvo = [0, 0.5 - my.v + 0.3];
        else if (t - estado.ultimoGesto > 4 && !reduzido) {
            if (t > estado.ocioso.proximo) {
                const lista = interesses();
                estado.ocioso.ponto = lista[Math.floor(Math.random() * lista.length)];
                estado.ocioso.proximo = t + 1.2 + Math.random() * 1.8;
            }
            if (estado.ocioso.ponto) alvo = paraOlho(...estado.ocioso.ponto);
        }
        const [gx, gy] = screenToGaze(alvo[0], alvo[1], raioGlobo);
        gaze.setTarget(gx, gy);
        gaze.update(dt);

        // pupila: luz perto do olho contrai; na cena 02 a acomodação também
        const luz = estado.luz ? paraOlho(...estado.luz) : [0.6, 0.4];
        const d = Math.hypot(luz[0], luz[1]) / raioGlobo;
        estado.acomodacao = Math.max(0, estado.acomodacao - dt * 0.4);
        const r = reduzido ? 0.17 : pupil.update(dt, 0.08 + 0.85 * Math.exp(-d * d / 2.4), estado.cena === 2 ? 0.6 + estado.acomodacao * 0.4 : 0);
        const pisc = Math.max(blink.update(dt), reduzido ? 0 : 1 - easeOut(ab * 2.2));

        // reflexo da captura do projeto ativo, com crossfade
        let alvoTela = 0;
        if (cenaInfo.projeto >= 0 && telas[cenaInfo.projeto]) {
            if (telaAtual !== cenaInfo.projeto) {
                if (mScreen.v < 0.04) {
                    try { renderer.setScreen(telas[cenaInfo.projeto]); telaAtual = cenaInfo.projeto; } catch { telas[cenaInfo.projeto] = null; }
                }
            } else alvoTela = 1;
        }
        mScreen.passo(alvoTela, dt);
        mFoco.passo(0, dt);

        const R = FOTO.iris.r;
        renderer.render({
            time: t,
            offset: [mx.v, my.v],
            scale: R / mi.v,
            pupilPx: Math.min(r / 0.48 * R, R * 0.46),
            gazePx: [Math.tanh(gaze.out.x / 28) * R * 0.7, -Math.tanh(gaze.out.y / 22) * R * 0.22],
            blink: pisc,
            light: estado.luz ? [(estado.luz[0] - vista.w / 2) / vista.h, (vista.h / 2 - estado.luz[1]) / vista.h] : [mx.v - 0.4, my.v + 0.3],
            lightI: 1.0,
            grain: 0.025,
            blur: Math.max(desfoque, mFoco.v),
            noise: ruido,
            opacity: mo.v,
            screenMix: mScreen.v * 0.9
        });
        leituras.quadro(dt);
        leituras.olho(gaze.saccades, blink.count);
    }

    // ---------- Loop: pausa com a aba escondida ----------
    let ultimo = 0, rodando = false;
    function quadro(agora) {
        if (!rodando) return;
        const dt = ultimo ? Math.min((agora - ultimo) / 1000, 1 / 20) : 1 / 60;
        ultimo = agora;
        passo(dt);
        requestAnimationFrame(quadro);
    }
    function iniciar() {
        if (rodando) return;
        rodando = true; ultimo = 0;
        requestAnimationFrame(quadro);
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) rodando = false; else iniciar(); });

    if (reduzido) {
        // olho estático num quadro bonito; redesenha só quando a cena ou o tamanho mudam
        const desenhar = () => passo(0);
        desenhar();
        window.addEventListener('scroll', () => requestAnimationFrame(desenhar), { passive: true });
        window.addEventListener('resize', () => requestAnimationFrame(desenhar));
    } else {
        iniciar();
    }
    requestAnimationFrame(() => canvas.classList.add('olho--pronto'));

    // interface para testes automatizados
    window.__olho = { gaze, blink, pupil, estado, passo };
}
