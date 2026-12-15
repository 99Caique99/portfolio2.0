/* ==========================================================================
   Órbita: abertura (olho-relógio) -> globo + hero, e o globo como fundo do site.
   Um canvas, um renderer, um loop (ticker do GSAP). ?capture desliga o loop
   e expõe window.__orbita para gravar quadro a quadro; ?debug abre o lil-gui.
   Usado pelo site (js/main.js) e pelo protótipo (prototype/orbita.js).
   ========================================================================== */
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import { ORBITA } from './config.js';
import { Eye } from './scene/Eye.js';
import { Globe } from './scene/Globe.js';
import { Palco } from './scene/Renderer.js';
import { mascararLinhas, prepararGlitch } from './hero/titulo.js';

gsap.registerPlugin(ScrollTrigger);

const q = new URLSearchParams(location.search);
const CAPTURA = q.has('capture');
const DEBUG = q.has('debug');
const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const celular = matchMedia('(max-width: 767px)').matches;
const CHAVE = 'orbita:abertura-vista';
const sessao = {
    ler: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
    gravar: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* ok */ } }
};
const $ = (s) => document.querySelector(s);
const ui = {
    abertura: $('[data-abertura]'), hora: $('[data-hora]'), barra: $('[data-progresso]'),
    pular: $('[data-pular]'), anuncio: $('[data-anuncio]'),
    marco: $('[data-marco]'), marcoHora: $('[data-marco-hora]'), hero: $('[data-hero]'),
    foto: $('[data-sobre-foto]'), texto: $('[data-hero-texto]'), nav: $('[data-nav]')
};
const pularAbertura = reduzido || (sessao.ler(CHAVE) && !q.has('intro') && !CAPTURA);

/* Hero: só o texto e o globo (a foto mora na seção Sobre). O texto tem entrada e
   saída com GSAP. */
function montarHero() {
    const titulo = ui.hero.querySelector('[data-glitch]');
    const entram = [...ui.hero.querySelectorAll('[data-entra]')];
    const marcar = () => ui.nav.classList.toggle('nav--solida', scrollY > 40);
    marcar();
    addEventListener('scroll', marcar, { passive: true });
    const linhas = mascararLinhas(titulo);
    const [vermelho, ciano] = prepararGlitch(titulo);
    const hero = { intro: null };
    if (reduzido) return hero;

    gsap.set([...linhas, ...entram], { autoAlpha: 0 });
    hero.intro = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } })
        .to(entram[0], { autoAlpha: 1, y: 0, duration: 0.9, startAt: { y: 16 } }, 0.2)
        .to(linhas, { autoAlpha: 1, yPercent: 0, duration: 1.1, stagger: 0.08, startAt: { yPercent: 110 } }, 0.3)
        .to(entram.slice(1), { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.08, startAt: { y: 16 } }, 0.65);

    // a foto do Sobre sobe e aparece quando a seção entra
    if (ui.foto) gsap.from(ui.foto, {
        y: 60, autoAlpha: 0, duration: 1.2, ease: 'expo.out',
        scrollTrigger: { trigger: ui.foto, start: 'top 85%', toggleActions: 'play none none reverse' }
    });

    // saída por scroll (reversível): o texto sobe e some, glitch rápido no título
    gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: ui.hero, start: 'top top', end: 'bottom 20%', scrub: celular ? true : 0.6 }
    })
        .to(ui.texto, { yPercent: -15, autoAlpha: 0, duration: 0.5 }, 0.1)
        .to(vermelho, { keyframes: [{ x: 6, opacity: 0.85 }, { x: -3, opacity: 0.25 }, { x: 5, opacity: 0.9 }, { x: 0, opacity: 0 }], ease: 'steps(3)', duration: 0.2 }, 0.05)
        .to(ciano, { keyframes: [{ x: -6, opacity: 0.6 }, { x: 3, opacity: 0.2 }, { x: -5, opacity: 0.7 }, { x: 0, opacity: 0 }], ease: 'steps(3)', duration: 0.2 }, 0.05);
    return hero;
}

export const temWebGL2 = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

/* Monta tudo e devolve { palco, globo }. Sem WebGL2: sem abertura, só o texto. */
export async function montarOrbita({ fundos = [] } = {}) {
    if (!temWebGL2()) {
        document.body.classList.remove('com-abertura');
        ui.abertura?.remove();
        document.documentElement.classList.add('sem-webgl');
        montarHero().intro?.play(0);
        return null;
    }
    return iniciar(fundos);
}

async function iniciar(fundos) {
    window.__orbitaOk = true;
    const palco = new Palco({
        canvas: $('[data-palco]'), celular, reduzido,
        paleta: ORBITA.paleta, globoParams: ORBITA.globo
    });

    // ---------- carregamento real (a pupila abre com ele)
    let progresso = 0, olho = null;
    const gerente = new THREE.LoadingManager();
    gerente.onProgress = (_u, feitos, total) => { progresso = feitos / total; if (olho) olho.setProgresso(progresso); };
    gerente.onLoad = () => { progresso = 1; if (olho) olho.setProgresso(1); };
    const texturas = new THREE.TextureLoader(gerente);
    const imagens = new THREE.ImageLoader(gerente);
    const carregar = (loader, url) => new Promise((ok, erro) => loader.load(url, ok, undefined, erro));

    const fotoOlho = pularAbertura ? null : carregar(texturas, ORBITA.fotoOlho.src);
    const mascara = carregar(imagens, new URL('../assets/terra-mascara.png', import.meta.url).href);

    if (fotoOlho) {
        fotoOlho.then((textura) => {
            olho = new Eye({ paleta: ORBITA.paleta, params: ORBITA.olho, foto: ORBITA.fotoOlho, textura, reduzido });
            olho.setProgresso(progresso);
            palco.usarOlho(olho);
            olho.aoTravar = () => {
                ui.anuncio.textContent = 'Pronto. Entrando no site.';
                if (!CAPTURA) setTimeout(() => olho.entrar(), 700);
            };
            olho.aoTerminar = () => entrarNoSite(false);
        });
    }

    const globo = new Globe({ paleta: ORBITA.paleta, params: ORBITA.globo, mascara: await mascara, celular });
    palco.usarGlobo(globo);
    const hero = montarHero();

    // ---------- entrada no site (depois da pupila, ou pulando)
    let entrou = false;
    function entrarNoSite(instantaneo) {
        if (entrou) return;
        entrou = true;
        sessao.gravar(CHAVE, '1');
        ui.abertura.classList.add('saindo');
        setTimeout(() => document.body.classList.remove('com-abertura'), instantaneo ? 0 : 700);
        const tl = palco.chegar({ instantaneo });
        if (hero.intro) tl.add(() => hero.intro.play(0), instantaneo ? 0 : 0.9);
        setTimeout(() => ui.abertura.classList.add('saiu'), instantaneo ? 0 : 600);
        document.querySelector('#conteudo').focus({ preventScroll: true });
    }
    ui.pular.addEventListener('click', () => entrarNoSite(false));
    if (pularAbertura || !olho && !fotoOlho) entrarNoSite(true);

    // ---------- UI da abertura e rótulo de Brasília
    let ultimo = -1;
    // o rótulo some quando Brasília passa por trás da foto (lê o alfa do recorte)
    let alfaFoto = null;
    const lerAlfa = () => {
        const img = ui.foto;
        if (!img.complete || !img.naturalWidth) return null;
        const c = document.createElement('canvas');
        c.width = 96; c.height = Math.round(96 * (img.naturalHeight || 710) / (img.naturalWidth || 700));
        const g = c.getContext('2d', { willReadFrequently: true });
        try { g.drawImage(img, 0, 0, c.width, c.height); return { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data }; }
        catch { return null; }
    };
    const atrasDaFoto = (x, y) => {
        if (!ui.foto) return 0;
        if (!alfaFoto) alfaFoto = lerAlfa();
        if (!alfaFoto) return 0;
        const r = ui.foto.getBoundingClientRect();
        const u = (x - r.left) / r.width, v = (y - r.top) / r.height;
        if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
        const i = (Math.floor(v * (alfaFoto.h - 1)) * alfaFoto.w + Math.floor(u * (alfaFoto.w - 1))) * 4 + 3;
        return (alfaFoto.d[i] / 255) * (parseFloat(getComputedStyle(ui.foto).opacity) || 0);
    };
    let alfaMarco = 0;
    palco.aoMarcador = ({ x, y, frente }) => {
        const alvo = Math.max(0, Math.min(1, (frente - 0.15) / 0.25)) * globo.uAlpha.value * Math.max(0, 1 - palco.v.fundo * 1.6) * (1 - Math.min(1, Math.max(atrasDaFoto(x + 30, y), atrasDaFoto(x + 110, y)) * 1.5));
        alfaMarco += (alvo - alfaMarco) * 0.15;
        const a = alfaMarco;
        ui.marco.style.opacity = a.toFixed(3);
        ui.marco.style.transform = `translate(${(x + 16).toFixed(1)}px, ${(y - 8).toFixed(1)}px)`;
    };
    const fmt = new Intl.DateTimeFormat('pt-BR', { timeZone: ORBITA.olho.fusoHorario, hour: '2-digit', minute: '2-digit' });
    const relogio = (d) => {
        const h = fmt.format(d);
        ui.hora.textContent = h;
        ui.marcoHora.textContent = h;
        document.querySelectorAll('[data-relogio]').forEach((t) => { t.textContent = h; });
    };
    relogio(new Date());
    setInterval(() => relogio(new Date()), 10000);
    const progressoUI = () => {
        const v = Math.round((olho ? olho.progresso : progresso) * 100);
        ui.barra.setAttribute('aria-valuenow', String(v));
        const m = Math.floor(v / 25) * 25;
        if (m !== ultimo) { ultimo = m; ui.anuncio.textContent = `Carregando ${m}%`; }
    };

    // ---------- scroll: o globo encolhe e vira fundo (o ScrollTrigger move a câmera)
    ScrollTrigger.create({
        trigger: ui.hero, start: 'top top', end: 'bottom top', scrub: celular ? true : 0.8,
        onUpdate: (st) => { palco.v.fundo = st.progress; }
    });

    // ---------- seções: o globo de fundo some atrás de conteúdo denso e volta no Sobre/final
    for (const { alvo, visivel } of fundos) {
        const el = document.querySelector(alvo);
        if (!el) continue;
        ScrollTrigger.create({
            trigger: el, start: 'top 55%', end: 'bottom 45%',
            onToggle: (st) => { if (st.isActive) gsap.to(palco.v, { visivel, duration: reduzido ? 0 : 0.9, ease: 'power2.inOut', overwrite: 'auto' }); }
        });
    }

    // ---------- arrastar o globo (no hero, fora de links e botões)
    let arrasto = null;
    ui.hero.addEventListener('pointerdown', (e) => {
        if (e.target.closest('a, button')) return;
        arrasto = { x: e.clientX };
        ui.hero.classList.add('arrastando');
    });
    addEventListener('pointermove', (e) => {
        if (!arrasto) return;
        globo.arrastar(e.clientX - arrasto.x);
        arrasto.x = e.clientX;
    }, { passive: true });
    addEventListener('pointerup', () => { arrasto = null; ui.hero.classList.remove('arrastando'); });
    // o cursor levanta e faz ondular os pontos sob ele
    addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' || palco.estado === 'intro') return;
        palco.apontar((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
    }, { passive: true });
    document.addEventListener('pointerleave', () => palco.apontar(null));
    addEventListener('pointermove', (e) => {
        if (olho) olho.olharPara((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
    }, { passive: true });

    // ---------- loop
    if (!CAPTURA) {
        palco.iniciar();
        gsap.ticker.add(progressoUI);
    } else {
        let t = new Date('2026-12-15T13:10:08Z').getTime();
        // relógio simulado também para o GSAP (timelines e scrub andam junto com os quadros)
        gsap.ticker.sleep();
        let tg = gsap.ticker.time;
        window.__orbita = {
            get pronto() { return !!(olho || pularAbertura) && !!hero; },
            apontar: (x, y) => palco.apontar(x, y),
            passo(ms, mx, my) {
                if (olho && mx !== undefined) olho.olharPara(mx, my);
                if (mx !== undefined && palco.estado !== 'intro') palco.apontar(mx, my);
                t += ms;
                tg += ms / 1000;
                gsap.updateRoot(tg);
                palco.passo(ms / 1000, new Date(t));
                (window.__quadros || []).forEach((q) => q());
                progressoUI();
            },
            entrar: () => olho && olho.entrar(),
            rolar: (y) => { scrollTo(0, y); ScrollTrigger.update(); palco.v.fundo = Math.min(1, scrollY / ui.hero.offsetHeight); },
            palco
        };
    }

    if (DEBUG) {
        const { default: GUI } = await import('lil-gui');
        const gui = new GUI({ title: 'Órbita' });
        const g = globo.p;
        gui.add(g, 'voltaSegundos', 20, 200, 1).name('volta do globo (s)');
        gui.add(globo.uPontos.uSize, 'value', 0.003, 0.02, 0.0005).name('tamanho dos pontos');
        gui.add(palco.v, 'fundo', 0, 1, 0.01).name('fundo (scroll)').listen();
        gui.add(palco.v, 'chegada', 0, 1, 0.01).name('chegada').listen();
        gui.add(palco.v, 'visivel', 0, 1, 0.01).name('visibilidade').listen();
    }
    return { palco, globo };
}
