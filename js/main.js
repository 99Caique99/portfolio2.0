/* ==========================================================================
   Boot do site: nav, menu do celular, Lenis (só pointer: fine), Órbita (abertura + globo)
   ========================================================================== */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import { LINKS } from './config.js';
import { montarOrbita } from './orbita.js';
import { initVitrine } from './sections/vitrine.js';
import { initProjetos } from './sections/projetos.js';
import { initServicos } from './sections/servicos.js';
import { initFaixa, initManifesto, initSobre, initScores, initDepoimentos, initRodape } from './sections/secoes.js';

gsap.registerPlugin(ScrollTrigger);

const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fino = window.matchMedia('(pointer: fine)').matches;
let lenis = null;

/* ---------- Links das redes ---------- */
function initLinks() {
    document.querySelectorAll('[data-link]').forEach((link) => {
        const url = LINKS[link.dataset.link];
        if (!url) return;
        link.href = url;
        if (url !== '#') { link.target = '_blank'; link.rel = 'noopener'; }
    });
}

/* ---------- Lenis: só com mouse; no toque, scroll nativo ---------- */
async function initLenis() {
    if (reduzido || !fino || new URLSearchParams(location.search).has('capture')) return;
    try {
        const { default: Lenis } = await import('lenis');
        lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1 });
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add((t) => lenis.raf(t * 1000));
        gsap.ticker.lagSmoothing(0);
    } catch (e) {
        console.warn('[lenis] indisponível, seguindo com scroll nativo', e);
    }
}

/* ---------- Menu do celular: foco preso, Esc fecha ---------- */
function initMenu() {
    const menu = document.querySelector('[data-menu]');
    const abrir = document.querySelector('[data-menu-abrir]');
    const fechar = document.querySelector('[data-menu-fechar]');
    if (!menu || !abrir) return;

    const focaveis = () => [...menu.querySelectorAll('a[href], button')];
    function aoTeclar(e) {
        if (e.key === 'Escape') { fecharMenu(true); return; }
        if (e.key !== 'Tab') return;
        const itens = focaveis();
        const primeiro = itens[0], ultimo = itens[itens.length - 1];
        if (!menu.contains(document.activeElement)) { e.preventDefault(); primeiro.focus(); }
        else if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
    }
    function abrirMenu() {
        menu.hidden = false;
        abrir.setAttribute('aria-expanded', 'true');
        document.body.style.overflow = 'hidden';
        lenis?.stop();
        if (!reduzido) gsap.fromTo(menu.querySelectorAll('.menu__link, .menu__cta'), { yPercent: 60, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.7, stagger: 0.05, ease: 'expo.out' });
        fechar.focus();
        document.addEventListener('keydown', aoTeclar);
    }
    function fecharMenu(devolverFoco) {
        if (menu.hidden) return;
        menu.hidden = true;
        abrir.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
        lenis?.start();
        document.removeEventListener('keydown', aoTeclar);
        if (devolverFoco) abrir.focus();
    }
    abrir.addEventListener('click', abrirMenu);
    fechar.addEventListener('click', () => fecharMenu(true));
    menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => fecharMenu(false)));
    window.matchMedia('(min-width: 1024px)').addEventListener('change', (e) => { if (e.matches) fecharMenu(false); });
}

/* ---------- Âncoras: rolagem suave e foco no destino ---------- */
function initAncoras() {
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a[href^="#"]');
        if (!link) return;
        const hash = link.getAttribute('href');
        if (hash === '#') { e.preventDefault(); return; }
        const alvo = document.querySelector(hash);
        if (!alvo) return;
        e.preventDefault();
        if (lenis) lenis.scrollTo(alvo, { duration: 1.4 });
        else alvo.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth' });
        if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1');
        alvo.focus({ preventScroll: true });
        history.replaceState(null, '', hash);
    });
}

async function iniciar() {
    initLinks();
    initMenu();
    initAncoras();
    await initLenis();
    const ctx = { reduzido };
    // o globo começa a carregar já (a abertura espera por ele)
    const orbita = montarOrbita({
        // visibilidade do globo de fundo em cada trecho do site
        fundos: [
            { alvo: '#inicio', visivel: 1 },
            { alvo: '.manifesto', visivel: 0.7 },
            { alvo: '#projetos', visivel: 0.35 },
            { alvo: '#vitrine', visivel: 0.15 },
            { alvo: '#servicos', visivel: 0.2 },
            { alvo: '#metodo', visivel: 0.35 },
            { alvo: '#sobre', visivel: 1 },
            { alvo: '#contato', visivel: 0.3 },
            { alvo: '.final', visivel: 0.55 }
        ]
    });
    ctx.orbita = orbita;
    for (const init of [initFaixa, initManifesto, initProjetos, initVitrine, initServicos, initScores, initSobre, initDepoimentos, initRodape]) {
        try { init(ctx); } catch (e) { console.error('[secao]', init.name, e); }
    }
    window.__site = await orbita;
    ScrollTrigger.refresh();
}

iniciar();
