/* ==========================================================================
   Caíque Alonso — portfólio
   ========================================================================== */

/* Links das redes sociais: troque '#' pelos endereços reais. */
const LINKS = {
    whatsapp: '#',
    instagram: '#',
    linkedin: '#'
};

const raiz = document.documentElement;
const MQ_REDUZIDO = '(prefers-reduced-motion: reduce)';
const reduzido = () => window.matchMedia(MQ_REDUZIDO).matches;
let lenis = null;

const esperarFontes = () => Promise.race([
    document.fonts ? document.fonts.ready : Promise.resolve(),
    new Promise((resolver) => setTimeout(resolver, 1200))
]);

/* ---------- Links das redes ---------- */
function initLinks() {
    document.querySelectorAll('[data-link]').forEach((link) => {
        const url = LINKS[link.dataset.link];
        if (!url) return;
        link.href = url;
        if (url !== '#') {
            link.target = '_blank';
            link.rel = 'noopener';
        }
    });
}

/* ---------- Relógio (horário de Brasília) ---------- */
function initRelogio() {
    const alvo = document.querySelector('[data-relogio]');
    if (!alvo) return;
    const formato = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
    const atualizar = () => { alvo.textContent = formato.format(new Date()); };
    atualizar();
    setInterval(atualizar, 15000);
}

/* ---------- Navegação ---------- */
function initNav() {
    const topo = document.querySelector('[data-topo]');
    const menu = document.querySelector('[data-menu]');
    const abrir = document.querySelector('[data-menu-abrir]');
    const fechar = document.querySelector('[data-menu-fechar]');

    // Some ao descer, volta ao subir
    let ultimoY = window.scrollY;
    let agendado = false;
    window.addEventListener('scroll', () => {
        if (agendado) return;
        agendado = true;
        requestAnimationFrame(() => {
            const y = window.scrollY;
            if (Math.abs(y - ultimoY) > 4) {
                topo.classList.toggle('topo--oculto', y > ultimoY && y > 160 && menu.hidden && !topo.contains(document.activeElement));
                ultimoY = y;
            }
            agendado = false;
        });
    }, { passive: true });
    topo.addEventListener('focusin', () => topo.classList.remove('topo--oculto'));

    // Menu do celular com foco preso
    const focaveis = () => [...menu.querySelectorAll('a[href], button')];
    function aoTeclar(e) {
        if (e.key === 'Escape') { fecharMenu(true); return; }
        if (e.key !== 'Tab') return;
        const itens = focaveis();
        const primeiro = itens[0];
        const ultimo = itens[itens.length - 1];
        if (!menu.contains(document.activeElement)) {
            e.preventDefault();
            primeiro.focus();
        } else if (e.shiftKey && document.activeElement === primeiro) {
            e.preventDefault();
            ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
            e.preventDefault();
            primeiro.focus();
        }
    }
    function abrirMenu() {
        menu.hidden = false;
        abrir.setAttribute('aria-expanded', 'true');
        document.body.style.overflow = 'hidden';
        if (lenis) lenis.stop();
        fechar.focus();
        document.addEventListener('keydown', aoTeclar);
    }
    function fecharMenu(devolverFoco) {
        if (menu.hidden) return;
        menu.hidden = true;
        abrir.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
        if (lenis) lenis.start();
        document.removeEventListener('keydown', aoTeclar);
        if (devolverFoco) abrir.focus();
    }
    abrir.addEventListener('click', abrirMenu);
    fechar.addEventListener('click', () => fecharMenu(true));
    menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => fecharMenu(false)));
    window.matchMedia('(min-width: 900px)').addEventListener('change', (e) => { if (e.matches) fecharMenu(false); });

    // Âncoras: rolagem suave e foco no destino
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a[href^="#"]');
        if (!link) return;
        const hash = link.getAttribute('href');
        if (hash === '#') { e.preventDefault(); return; }
        const alvo = document.querySelector(hash);
        if (!alvo) return;
        e.preventDefault();
        if (lenis) lenis.scrollTo(alvo, { duration: 1.4 });
        else alvo.scrollIntoView({ behavior: reduzido() ? 'auto' : 'smooth' });
        if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1');
        alvo.focus({ preventScroll: true });
        history.replaceState(null, '', hash);
    });
}

/* ---------- Texto quebrado em palavras (para as máscaras) ---------- */
function separarPalavras(el, comMascara) {
    const palavras = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    return palavras.map((palavra, i) => {
        const externa = document.createElement('span');
        externa.className = comMascara ? 'palavra' : 'palavra-solta';
        const interna = document.createElement('span');
        interna.className = 'palavra__interna';
        interna.textContent = palavra;
        externa.appendChild(interna);
        el.appendChild(externa);
        if (i < palavras.length - 1) el.appendChild(document.createTextNode(' '));
        return interna;
    });
}

/* ---------- Lenis ---------- */
function initLenis(mm) {
    if (!window.Lenis) return;
    mm.add('(pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
        lenis = new window.Lenis({ lerp: 0.1 });
        lenis.on('scroll', ScrollTrigger.update);
        const tique = (tempo) => lenis.raf(tempo * 1000);
        gsap.ticker.add(tique);
        gsap.ticker.lagSmoothing(0);
        return () => {
            gsap.ticker.remove(tique);
            gsap.ticker.lagSmoothing(500, 33);
            lenis.destroy();
            lenis = null;
        };
    });
}

/* ---------- Abertura ---------- */
function initAbertura(mm) {
    const titulo = document.querySelector('.abertura__titulo');
    const palavras = separarPalavras(titulo, true);
    const retrato = document.querySelector('[data-retrato]');
    const foto = document.querySelector('[data-retrato-img]');
    const extras = [...document.querySelectorAll('.abertura [data-entra]')];

    mm.add(MQ_REDUZIDO, () => { raiz.classList.remove('carregando'); });

    mm.add('(prefers-reduced-motion: no-preference)', (contexto) => {
        gsap.set(palavras, { yPercent: 110 });
        gsap.set(retrato, { clipPath: 'inset(100% 0% 0% 0%)' });
        gsap.set(foto, { scale: 1.25, yPercent: 8 });
        gsap.set(extras, { autoAlpha: 0, y: 20 });
        raiz.classList.remove('carregando');

        esperarFontes().then(() => contexto.add(() => {
            gsap.timeline({ defaults: { ease: 'expo.out' } })
                .to(palavras, { yPercent: 0, duration: 1.3, stagger: 0.045 }, 0.1)
                .to(retrato, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'expo.inOut' }, 0)
                .to(foto, { scale: 1, yPercent: 0, duration: 1.8 }, 0.3)
                .to(extras, { autoAlpha: 1, y: 0, duration: 1, stagger: 0.08 }, 0.7);
        }));
    });
}

/* ---------- Entradas ao rolar ---------- */
function initEntradas(mm) {
    const titulos = [...document.querySelectorAll('[data-linhas]')].filter((el) => !el.closest('.abertura'));
    const palavrasTitulos = titulos.map((el) => separarPalavras(el, true));
    const frase = document.querySelector('[data-palavras]');
    const palavrasFrase = separarPalavras(frase, false);

    mm.add('(prefers-reduced-motion: no-preference)', () => {
        // Títulos das seções sobem por máscara
        titulos.forEach((titulo, i) => {
            gsap.from(palavrasTitulos[i], {
                yPercent: 110,
                duration: 1.2,
                ease: 'expo.out',
                stagger: 0.06,
                scrollTrigger: { trigger: titulo, start: 'top 88%', once: true }
            });
        });

        // Imagens abrem de baixo para cima e assentam
        document.querySelectorAll('[data-revela-img]').forEach((quadro) => {
            const img = quadro.querySelector('img');
            const tl = gsap.timeline({ scrollTrigger: { trigger: quadro, start: 'top 85%', once: true } });
            tl.fromTo(quadro, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'expo.inOut' })
              .fromTo(img, { scale: 1.3 }, { scale: img.hasAttribute('data-paralaxe') ? 1.15 : 1, duration: 1.8, ease: 'expo.out', clearProps: img.hasAttribute('data-paralaxe') ? '' : 'transform' }, 0.1);
        });

        // Elementos de apoio sobem levemente
        document.querySelectorAll('[data-entra]').forEach((el) => {
            if (el.closest('.abertura')) return;
            gsap.from(el, {
                y: 32,
                autoAlpha: 0,
                duration: 1.1,
                ease: 'expo.out',
                scrollTrigger: { trigger: el, start: 'top 92%', once: true }
            });
        });

        // A frase do "Sobre" acende palavra por palavra conforme a rolagem
        gsap.fromTo(palavrasFrase, { opacity: 0.18 }, {
            opacity: 1,
            ease: 'none',
            stagger: 0.1,
            scrollTrigger: { trigger: frase, start: 'top 80%', end: 'bottom 55%', scrub: true }
        });

        // Paralaxe suave nas fotos grandes
        document.querySelectorAll('[data-paralaxe]').forEach((img) => {
            gsap.fromTo(img, { yPercent: -6 }, {
                yPercent: 6,
                ease: 'none',
                scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true }
            });
        });

        // O nome do rodapé desliza de lado conforme chega ao fim
        gsap.fromTo('.rodape__nome', { xPercent: 8 }, {
            xPercent: 0,
            ease: 'none',
            scrollTrigger: { trigger: '.rodape', start: 'top bottom', end: 'bottom bottom', scrub: true }
        });
    });
}

/* ---------- Cursor "Ver site" e botões magnéticos (só mouse) ---------- */
function initCursor(mm) {
    mm.add('(pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
        const cursor = document.querySelector('[data-cursor]');
        const irX = gsap.quickTo(cursor, 'x', { duration: 0.45, ease: 'expo.out' });
        const irY = gsap.quickTo(cursor, 'y', { duration: 0.45, ease: 'expo.out' });
        const mover = (e) => { irX(e.clientX); irY(e.clientY); };
        const alvos = [...document.querySelectorAll('[data-cursor-alvo] .projeto__quadro')];
        const entrar = (e) => {
            gsap.set(cursor, { x: e.clientX, y: e.clientY });
            gsap.to(cursor, { scale: 1, duration: 0.5, ease: 'expo.out' });
        };
        const sair = () => gsap.to(cursor, { scale: 0, duration: 0.4, ease: 'expo.out' });
        window.addEventListener('pointermove', mover);
        alvos.forEach((alvo) => {
            alvo.addEventListener('pointerenter', entrar);
            alvo.addEventListener('pointerleave', sair);
        });

        const magneticos = [...document.querySelectorAll('[data-magnetico]')].map((botao) => {
            const bx = gsap.quickTo(botao, 'x', { duration: 0.6, ease: 'expo.out' });
            const by = gsap.quickTo(botao, 'y', { duration: 0.6, ease: 'expo.out' });
            const aoMover = (e) => {
                const r = botao.getBoundingClientRect();
                bx((e.clientX - (r.left + r.width / 2)) * 0.25);
                by((e.clientY - (r.top + r.height / 2)) * 0.25);
            };
            const aoSair = () => gsap.to(botao, { x: 0, y: 0, duration: 0.8, ease: 'elastic.out(1, 0.45)' });
            botao.addEventListener('pointermove', aoMover);
            botao.addEventListener('pointerleave', aoSair);
            return [botao, aoMover, aoSair];
        });

        return () => {
            window.removeEventListener('pointermove', mover);
            alvos.forEach((alvo) => {
                alvo.removeEventListener('pointerenter', entrar);
                alvo.removeEventListener('pointerleave', sair);
            });
            magneticos.forEach(([botao, aoMover, aoSair]) => {
                botao.removeEventListener('pointermove', aoMover);
                botao.removeEventListener('pointerleave', aoSair);
            });
        };
    });
}

/* ---------- Início ---------- */
initLinks();
initRelogio();
initNav();

if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    initLenis(mm);
    initAbertura(mm);
    initEntradas(mm);
    initCursor(mm);
    if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
} else {
    raiz.classList.remove('carregando');
}
