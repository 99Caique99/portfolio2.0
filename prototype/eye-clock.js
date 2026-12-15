/* ==========================================================================
   Protótipo isolado do olho-relógio (etapa ★1 do "Órbita").
   - um renderer, uma cena, o ticker do GSAP como único requestAnimationFrame
   - progresso real dos assets via THREE.LoadingManager
   - ?debug abre o painel lil-gui; ?intro força a abertura mesmo já vista;
     ?lento simula rede lenta; ?capture desliga o loop (gravação quadro a quadro)
   ========================================================================== */
import * as THREE from 'three';
import { gsap } from 'gsap';
import { Eye } from '../js/scene/Eye.js';
import { ORBITA } from '../js/config.js';

const q = new URLSearchParams(location.search);
const DEBUG = q.has('debug');
const CAPTURA = q.has('capture');
const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CHAVE = 'orbita:abertura-vista';
// sessionStorage pode faltar (modo privado, iframe): sem ele, a abertura só aparece sempre
const sessao = {
    ler: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
    gravar: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* ok */ } },
    tirar: (k) => { try { sessionStorage.removeItem(k); } catch { /* ok */ } }
};

const $ = (s) => document.querySelector(s);
const ui = {
    abertura: $('[data-abertura]'),
    canvas: $('[data-palco]'),
    hora: $('[data-hora]'),
    pct: $('[data-pct]'),
    barra: $('[data-progresso]'),
    entrar: $('[data-entrar]'),
    pular: $('[data-pular]'),
    anuncio: $('[data-anuncio]'),
    depois: $('[data-depois]'),
    rever: $('[data-rever]')
};

function irParaConteudo() {
    sessao.gravar(CHAVE, '1');
    ui.abertura.hidden = true;
    ui.depois.hidden = false;
    ui.depois.querySelector('h1').setAttribute('tabindex', '-1');
    ui.depois.querySelector('h1').focus({ preventScroll: true });
}

// visitas seguintes na mesma sessão: pula direto (a não ser com ?intro)
const jaViu = sessao.ler(CHAVE) && !q.has('intro') && !CAPTURA;
const gl2 = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();

ui.rever.addEventListener('click', () => {
    sessao.tirar(CHAVE);
    location.reload();
});

if (jaViu || !gl2 || (reduzido && !q.has('intro'))) {
    // sem WebGL2 ou movimento reduzido: sem abertura, conteúdo direto
    irParaConteudo();
} else {
    iniciar();
}

function iniciar() {
    const celular = matchMedia('(pointer: coarse)').matches;
    const dprMax = celular ? 1.5 : 2;
    const renderer = new THREE.WebGLRenderer({
        canvas: ui.canvas, antialias: false, alpha: false, powerPreference: 'high-performance',
        preserveDrawingBuffer: CAPTURA
    });
    renderer.setClearColor(ORBITA.paleta.noite);
    const cena = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    let olho = null;
    let dpr = Math.min(devicePixelRatio || 1, dprMax);
    function resize() {
        const w = innerWidth, h = innerHeight;
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        if (olho) olho.resize(w, h, dpr);
    }
    resize();
    addEventListener('resize', resize);

    // ---------- carregamento real
    // A foto do olho vem primeiro (o olho acorda quando ela chega); depois os assets do hero.
    let progresso = 0;
    const gerente = new THREE.LoadingManager();
    gerente.onProgress = (_url, feitos, total) => { progresso = feitos / total; if (olho) olho.setProgresso(progresso); };
    gerente.onLoad = () => { progresso = 1; if (olho) olho.setProgresso(1); };
    gerente.onError = (url) => console.warn('[abertura] falhou:', url);
    const tex = new THREE.TextureLoader(gerente);
    const arquivo = new THREE.FileLoader(gerente);
    let pronto;
    const fotoPronta = new Promise((r) => { pronto = r; });
    tex.load(ORBITA.fotoOlho.src, (t) => pronto(t));
    tex.load(new URL('../assets/caique-hero.webp', import.meta.url).href);
    arquivo.load(new URL('../assets/placeholder-busto.png', import.meta.url).href);
    if (q.has('lento')) {
        // rede lenta simulada: 6 itens de 0,6 s em sequência (útil para ver a pupila abrir devagar)
        for (let i = 0; i < 6; i++) {
            const id = 'lento-' + i;
            gerente.itemStart(id);
            setTimeout(() => gerente.itemEnd(id), 600 * (i + 1));
        }
    }

    // ---------- cursor
    addEventListener('pointermove', (e) => {
        if (olho) olho.olharPara((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
    }, { passive: true });
    addEventListener('pointerleave', () => olho && olho.olharPara(0, 0));

    // ---------- UI
    let ultimoAnuncio = -1;
    function atualizarUI() {
        const v = Math.round((olho ? olho.progresso : 0) * 100);
        ui.pct.textContent = String(v).padStart(3, '0');
        ui.barra.setAttribute('aria-valuenow', String(v));
        const marco = Math.floor(v / 25) * 25;
        if (marco !== ultimoAnuncio) { ultimoAnuncio = marco; ui.anuncio.textContent = `Carregando ${marco}%`; }
        if (olho) ui.hora.textContent = olho.horaTexto;
    }

    let autoEntrar = null;
    const aoTravar = () => {
        ui.entrar.hidden = false;
        ui.anuncio.textContent = 'Pronto. Entrando no site.';
        // sem clique, entra sozinho logo depois do travamento (a abertura não segura o conteúdo)
        if (!CAPTURA) autoEntrar = setTimeout(() => entrar(), 900);
    };
    function entrar() {
        clearTimeout(autoEntrar);
        ui.abertura.classList.add('saindo');
        if (olho) olho.entrar();
    }
    ui.entrar.addEventListener('click', entrar);
    ui.pular.addEventListener('click', () => {
        clearTimeout(autoEntrar);
        sessao.gravar(CHAVE, '1');
        parar();
        irParaConteudo();
    });
    const aoTerminar = () => {
        gsap.to(ui.canvas, {
            opacity: 0, duration: 0.45, ease: 'power2.out',
            onComplete: () => { if (!CAPTURA) { parar(); irParaConteudo(); } }
        });
    };

    fotoPronta.then((textura) => {
        olho = new Eye({ paleta: ORBITA.paleta, params: ORBITA.olho, foto: ORBITA.fotoOlho, textura, reduzido });
        olho.aoTravar = aoTravar;
        olho.aoTerminar = aoTerminar;
        olho.setProgresso(progresso);
        cena.add(olho.mesh);
        resize();
        if (DEBUG) montarPainel();
    });

    // ---------- loop único: ticker do GSAP, pausa com a aba oculta
    let anterior = performance.now();
    function quadro() {
        const agora = performance.now();
        const dt = (agora - anterior) / 1000;
        anterior = agora;
        if (olho) { olho.update(dt, new Date()); renderer.render(cena, camera); }
        atualizarUI();
    }
    function parar() { gsap.ticker.remove(quadro); }
    if (!CAPTURA) {
        gsap.ticker.add(quadro);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) gsap.ticker.remove(quadro);
            else { anterior = performance.now(); gsap.ticker.add(quadro); }
        });
    }

    // ---------- gravação quadro a quadro (?capture): relógio controlado por fora
    if (CAPTURA) {
        let relogio = new Date('2026-12-15T13:10:08Z').getTime();
        window.__olho = {
            get pronto() { return !!olho; },
            passo(ms, mx, my) {
                if (!olho) return;
                if (mx !== undefined) olho.olharPara(mx, my);
                relogio += ms;
                olho.update(ms / 1000, new Date(relogio));
                renderer.render(cena, camera);
                atualizarUI();
            },
            entrar,
            quadro: () => ui.canvas.toDataURL('image/jpeg', 0.92)
        };
    }

    // ---------- painel ?debug
    function montarPainel() {
        import('lil-gui').then(({ default: GUI }) => {
            const gui = new GUI({ title: 'Olho-relógio' });
            const u = olho.uniforms;
            const p = olho.p;
            gui.add(p, 'seguir', 0.01, 0.3, 0.01).name('atraso do olhar (lerp)');
            gui.add(p, 'saccadeAmplitude', 0, 0.1, 0.005).name('micro-saccade');
            gui.add(p, 'voltaAnelExterno', 10, 240, 1).name('volta anel externo (s)');
            gui.add(p, 'voltaAnelMedio', 10, 240, 1).name('volta anel médio (s)');
            gui.add(u.uBlades, 'value', 5, 12, 1).name('lâminas');
            gui.add(u.uExposure, 'value', 0.5, 2, 0.01).name('exposição');
            gui.add(u.uGrain, 'value', 0, 0.06, 0.001).name('grão');
            gui.add(u.uMech, 'value', 0, 1, 0.01).name('mecanismo (0 = olho puro)');
            gui.add(u.uLightI, 'value', 0, 1.5, 0.01).name('luz do cursor');
            gui.add({ dpr }, 'dpr', 0.5, 2, 0.25).name('DPR').onChange((v) => { dpr = v; resize(); });
            gui.add({ piscar: () => { olho.piscar.prox = 0; } }, 'piscar');
            gui.add({ entrar }, 'entrar').name('travar e entrar');
        });
    }
}
