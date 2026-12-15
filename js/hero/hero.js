/* ==========================================================================
   Hero: liga a cena WebGL ao DOM (entrada, dissolução por scroll, glitch)
   Usado pelo protótipo e, depois, pelo site.
   ========================================================================== */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import { HeroScene } from './HeroScene.js';
import { prepararGlitch, mascararLinhas } from './titulo.js';

gsap.registerPlugin(ScrollTrigger);

export function temWebGL() {
    try {
        const c = document.createElement('canvas');
        return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch { return false; }
}

export async function montarHero({ config, reduzido = false, params = {}, onInfo, renderer = null, paleta = null, semEstrelas = false, entradaPausada = false } = {}) {
    const canvas = document.querySelector('[data-palco]');
    const hero = document.querySelector('[data-hero]');
    const foto = document.querySelector('[data-hero-foto]');
    const texto = document.querySelector('[data-hero-texto]');
    const titulo = hero.querySelector('[data-glitch]');
    const entram = [...hero.querySelectorAll('[data-entra]')];

    const nav = document.querySelector('[data-nav]');
    if (nav) {
        const marcar = () => nav.classList.toggle('nav--solida', window.scrollY > 40);
        marcar();
        window.addEventListener('scroll', marcar, { passive: true });
    }

    if (!temWebGL()) return null; // fallback em CSS entra na etapa 7

    const linhas = mascararLinhas(titulo);
    const fantasmas = prepararGlitch(titulo);
    if (!reduzido) gsap.set([...linhas, ...entram], { autoAlpha: 0 });

    const cena = new HeroScene({
        canvas, hero, config, params, reduzido, onInfo, renderer, paleta, semEstrelas,
        onPrimeiroQuadro: () => {
            // crossfade de 300 ms: a <img> some, mas continua no DOM para leitores de tela
            foto.classList.add('is-oculta');
        }
    });
    try {
        await cena.init();
    } catch (e) {
        console.warn('[hero] WebGL indisponível, usando a foto estática', e);
        gsap.set([...linhas, ...entram], { autoAlpha: 1 });
        return null;
    }

    // a <img> de LCP fica no mesmo lugar que os pontos
    const alinharFoto = () => {
        const r = cena.rect;
        foto.style.setProperty('--fx', r.x + 'px');
        foto.style.setProperty('--fy', r.y + 'px');
        foto.style.setProperty('--fw', r.w + 'px');
    };
    alinharFoto();
    window.addEventListener('resize', () => setTimeout(alinharFoto, 200));

    const e = cena.estado;

    if (reduzido) {
        e.entrada = 0;
        e.escalaLente = 1;
        cena.iniciar();
        return cena;
    }

    /* ---------- Entrada (≤ 2,4 s) ---------- */
    e.alfaEstrelas = 0;
    e.entrada = 1;
    e.escalaLente = 0;
    const intro = gsap.timeline({ defaults: { ease: 'expo.out' } });
    intro
        .to(e, { alfaEstrelas: 1, duration: 0.4, ease: 'none' }, 0)
        .to(e, { entrada: 0, duration: 1.8 }, 0.1)
        .to(e, { escalaLente: 1, duration: 0.9, ease: 'back.out(1.6)' }, 1.0)
        .to(entram[0], { autoAlpha: 1, y: 0, duration: 0.9, startAt: { y: 16 } }, 0.5)
        .to(linhas, { autoAlpha: 1, yPercent: 0, duration: 1.1, stagger: 0.08, startAt: { yPercent: 110 } }, 0.6)
        .to(entram.slice(1), { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.08, startAt: { y: 16 } }, 0.95);
    cena.intro = intro;
    if (entradaPausada) intro.pause(0);

    /* ---------- Saída por scroll (reversível) ---------- */
    const celular = window.matchMedia('(max-width: 767px)').matches;
    const saida = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
            trigger: hero,
            start: 'top top',
            end: 'bottom 20%',
            scrub: celular ? true : 0.6,
            onUpdate: () => { e.scrollY = window.scrollY; }
        }
    });
    saida
        .to(e, { progresso: 1, duration: 1 }, 0)
        .to(e, { alfaLente: 0, duration: 0.3 }, 0.25)
        .to(texto, { yPercent: -15, autoAlpha: 0, duration: 0.5 }, 0.1);
    // glitch RGB entre 5 % e 25 %
    const [vermelho, ciano] = fantasmas;
    saida
        .to(vermelho, {
            keyframes: [{ x: 6, opacity: 0.85 }, { x: -3, opacity: 0.25 }, { x: 5, opacity: 0.9 }, { x: 0, opacity: 0 }],
            ease: 'steps(3)', duration: 0.2
        }, 0.05)
        .to(ciano, {
            keyframes: [{ x: -6, opacity: 0.6 }, { x: 3, opacity: 0.2 }, { x: -5, opacity: 0.7 }, { x: 0, opacity: 0 }],
            ease: 'steps(3)', duration: 0.2
        }, 0.05);
    cena.saida = saida;

    cena.iniciar();
    return cena;
}
