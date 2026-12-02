/* ==========================================================================
   Caíque Alonso — "Tipografia viva"
   ========================================================================== */

/* Links das redes sociais: troque '#' pelos endereços reais. */
const LINKS = {
    whatsapp: '#',
    instagram: '#',
    linkedin: '#'
};

const raiz = document.documentElement;
const MQ_REDUZIDO = '(prefers-reduced-motion: reduce)';
const MQ_DESKTOP = '(min-width: 1024px)';
const MQ_MOBILE = '(max-width: 1023.98px)'; // gsap.matchMedia só chama a função se ao menos uma condição casar
const reduzido = () => window.matchMedia(MQ_REDUZIDO).matches;
let lenis = null;

const LARGURA_BASE = 80;   // eixo wdth de repouso das letras
const ALTURA_LINHA = 0.84; // line-height dos títulos ajustados

const limitar = (valor, min, max) => Math.min(max, Math.max(min, valor));

function debounce(fn, espera) {
    let id;
    return (...args) => {
        clearTimeout(id);
        id = setTimeout(() => fn(...args), espera);
    };
}

const esperarFontes = () => Promise.race([
    document.fonts ? document.fonts.ready : Promise.resolve(),
    new Promise((resolver) => setTimeout(resolver, 1500))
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

/* ---------- Navegação ---------- */
function initNav() {
    const cabecalho = document.querySelector('[data-cabecalho]');
    const menu = document.querySelector('[data-menu]');
    const botaoAbrir = document.querySelector('[data-menu-abrir]');
    const botaoFechar = document.querySelector('[data-menu-fechar]');

    // Some ao rolar para baixo, volta ao rolar para cima
    let ultimoY = window.scrollY;
    let agendado = false;
    window.addEventListener('scroll', () => {
        if (agendado) return;
        agendado = true;
        requestAnimationFrame(() => {
            const y = window.scrollY;
            if (Math.abs(y - ultimoY) > 4) {
                const ocultar = y > ultimoY && y > 120 && menu.hidden && !cabecalho.contains(document.activeElement);
                cabecalho.classList.toggle('cabecalho--oculto', ocultar);
                ultimoY = y;
            }
            agendado = false;
        });
    }, { passive: true });
    cabecalho.addEventListener('focusin', () => cabecalho.classList.remove('cabecalho--oculto'));

    // Menu mobile com foco preso
    const focaveis = () => [...menu.querySelectorAll('a[href], button')];

    function aoTeclar(e) {
        if (e.key === 'Escape') {
            fecharMenu(true);
            return;
        }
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
        botaoAbrir.setAttribute('aria-expanded', 'true');
        document.body.style.overflow = 'hidden';
        if (lenis) lenis.stop();
        botaoFechar.focus();
        document.addEventListener('keydown', aoTeclar);
    }

    function fecharMenu(devolverFoco) {
        if (menu.hidden) return;
        menu.hidden = true;
        botaoAbrir.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
        if (lenis) lenis.start();
        document.removeEventListener('keydown', aoTeclar);
        if (devolverFoco) botaoAbrir.focus();
    }

    botaoAbrir.addEventListener('click', abrirMenu);
    botaoFechar.addEventListener('click', () => fecharMenu(true));
    menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => fecharMenu(false)));
    window.matchMedia('(min-width: 768px)').addEventListener('change', (e) => {
        if (e.matches) fecharMenu(false);
    });

    // Âncoras internas: rolagem suave (Lenis quando ativo) e foco no destino
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a[href^="#"]');
        if (!link) return;
        const hash = link.getAttribute('href');
        if (hash === '#') {
            e.preventDefault();
            return;
        }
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

/* ---------- Letras e ajuste à largura ---------- */

// Envolve cada caractere visível num span.letra, mantendo o texto idêntico
function separarLetras(el) {
    const caminhante = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nos = [];
    while (caminhante.nextNode()) nos.push(caminhante.currentNode);
    nos.forEach((no) => {
        const fragmento = document.createDocumentFragment();
        [...no.textContent].forEach((caractere) => {
            if (/\s/.test(caractere)) {
                fragmento.appendChild(document.createTextNode(caractere));
                return;
            }
            const span = document.createElement('span');
            span.className = 'letra';
            span.textContent = caractere;
            fragmento.appendChild(span);
        });
        no.replaceWith(fragmento);
    });
    return [...el.querySelectorAll('.letra')];
}

// Cada linha do hero ocupa a largura exata do palco; no contato, todas usam o tamanho da linha mais longa
function ajustar(el) {
    const linhas = [...el.querySelectorAll('[data-linha]')];
    const modoBloco = el.dataset.ajuste === 'bloco';
    const largura = el.clientWidth;
    if (!largura) return;

    // Mede com as letras em repouso, mesmo que a abertura ou o cursor as tenham alterado
    const letras = [...el.querySelectorAll('.letra')];
    const salvas = letras.map((letra) => letra.style.getPropertyValue('--wdth'));
    letras.forEach((letra) => letra.style.setProperty('--wdth', String(LARGURA_BASE)));

    const naturais = linhas.map((linha) => {
        linha.style.fontSize = '100px';
        linha.style.transform = '';
        return linha.offsetWidth || 1;
    });

    letras.forEach((letra, i) => {
        if (salvas[i]) letra.style.setProperty('--wdth', salvas[i]);
        else letra.style.removeProperty('--wdth');
    });

    let alvo = largura;
    let tamanhos = modoBloco
        ? naturais.map(() => (100 * alvo) / Math.max(...naturais))
        : naturais.map((n) => (100 * alvo) / n);

    // O título do hero nunca passa da altura disponível
    const alturaMax = el.dataset.alturaMax ? (window.innerHeight * parseFloat(el.dataset.alturaMax)) : Infinity;
    const altura = tamanhos.reduce((soma, t) => soma + t * ALTURA_LINHA, 0);
    if (altura > alturaMax) {
        const fator = alturaMax / altura;
        alvo *= fator;
        tamanhos = tamanhos.map((t) => t * fator);
    }

    linhas.forEach((linha, i) => {
        linha.style.fontSize = `${tamanhos[i].toFixed(2)}px`;
        linha.dataset.larguraBase = String((naturais[i] * tamanhos[i]) / 100);
    });
}

/* ---------- Tipografia viva ----------
   Perto do cursor as letras se alargam (eixo wdth); longe, voltam ao repouso.
   Nos títulos ajustados, a linha é comprimida em scaleX para manter a largura exata.
   No toque, uma onda lenta percorre as letras conforme a rolagem. */
function criarMotorVivo() {
    const elementos = [];
    const ponteiro = { x: -9999, y: -9999, ativo: false };
    const temMouse = window.matchMedia('(pointer: fine)').matches;
    let rodando = false;
    let sujo = true;

    function registrar(el, opcoes) {
        const letras = [...el.querySelectorAll('.letra')];
        const item = {
            el,
            letras,
            linhas: el.hasAttribute('data-ajuste') ? [...el.querySelectorAll('[data-linha]')] : [],
            atual: letras.map(() => LARGURA_BASE),
            indices: letras.map((_, i) => i),
            raio: opcoes.raio,
            max: opcoes.max,
            onda: opcoes.onda,
            visivel: false,
            pausado: Boolean(opcoes.pausado)
        };
        elementos.push(item);
        const observador = new IntersectionObserver(([entrada]) => {
            item.visivel = entrada.isIntersecting;
            acordar();
        });
        observador.observe(el);
        return item;
    }

    function quadro() {
        const ativos = elementos.filter((item) => item.visivel && !item.pausado);
        if (!ativos.length) {
            rodando = false;
            return;
        }

        // Leitura (uma única passada de layout)
        const leituras = ativos.map((item) => ({
            centros: item.letras.map((letra) => {
                const r = letra.getBoundingClientRect();
                return [r.left + r.width / 2, r.top + r.height / 2];
            }),
            larguras: item.linhas.map((linha) => linha.offsetWidth)
        }));

        // Escrita
        let emMovimento = false;
        const fase = window.scrollY * 0.012;
        ativos.forEach((item, k) => {
            const { centros, larguras } = leituras[k];
            item.letras.forEach((letra, i) => {
                let alvo = LARGURA_BASE;
                if (temMouse && ponteiro.ativo) {
                    const d = Math.hypot(centros[i][0] - ponteiro.x, centros[i][1] - ponteiro.y);
                    const t = limitar(1 - d / item.raio, 0, 1);
                    alvo = LARGURA_BASE + (item.max - LARGURA_BASE) * t * t * (3 - 2 * t);
                } else if (!temMouse && item.onda) {
                    alvo = LARGURA_BASE + 22 * limitar(window.scrollY / 240, 0, 1) * Math.sin(i * 0.55 + fase);
                }
                const atual = item.atual[i] + (alvo - item.atual[i]) * 0.14;
                if (Math.abs(atual - item.atual[i]) > 0.02) {
                    item.atual[i] = atual;
                    letra.style.setProperty('--wdth', atual.toFixed(2));
                    emMovimento = true;
                }
            });
            item.linhas.forEach((linha, i) => {
                const base = parseFloat(linha.dataset.larguraBase);
                if (!base || !larguras[i]) return;
                linha.style.transform = `scaleX(${(base / larguras[i]).toFixed(4)})`;
            });
        });

        if (emMovimento || sujo) {
            sujo = emMovimento;
            requestAnimationFrame(quadro);
        } else {
            rodando = false;
        }
    }

    function acordar() {
        sujo = true;
        if (!rodando) {
            rodando = true;
            requestAnimationFrame(quadro);
        }
    }

    window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        ponteiro.x = e.clientX;
        ponteiro.y = e.clientY;
        ponteiro.ativo = true;
        acordar();
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => {
        ponteiro.ativo = false;
        acordar();
    });
    window.addEventListener('scroll', acordar, { passive: true });

    return {
        registrar,
        acordar,
        retomar(item) {
            item.atual = item.letras.map(() => LARGURA_BASE);
            item.pausado = false;
            acordar();
        }
    };
}

/* ---------- Lenis (somente mouse e sem reduced-motion) ---------- */
function initLenis(mm) {
    if (!window.Lenis) return;
    mm.add('(pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
        lenis = new window.Lenis({ lerp: 0.09 });
        lenis.on('scroll', ScrollTrigger.update);
        const aoTique = (tempo) => lenis.raf(tempo * 1000);
        gsap.ticker.add(aoTique);
        gsap.ticker.lagSmoothing(0);
        return () => {
            gsap.ticker.remove(aoTique);
            gsap.ticker.lagSmoothing(500, 33);
            lenis.destroy();
            lenis = null;
        };
    });
}

/* ---------- Hero: a abertura (≈1,9 s, toca uma vez) ---------- */
function initHero(mm, motor, itemHero) {
    const hero = document.querySelector('[data-hero]');
    const textos = [...hero.querySelectorAll('.hero__linha-texto')];
    const letras = [...hero.querySelectorAll('.hero__titulo .letra')];
    const meta = [...hero.querySelectorAll('[data-hero-meta]')];
    const foto = hero.querySelector('[data-hero-foto]');
    const retrato = hero.querySelector('[data-hero-retrato]');
    const textura = hero.querySelector('[data-hero-textura]');
    let jaTocou = false;

    mm.add({ desktop: MQ_DESKTOP, mobile: MQ_MOBILE, reduzido: MQ_REDUZIDO }, (contexto) => {
        const { desktop, reduzido: semMovimento } = contexto.conditions;
        if (semMovimento || jaTocou) {
            raiz.classList.remove('abertura-pendente');
            if (!semMovimento && itemHero) motor.retomar(itemHero);
            return undefined;
        }
        jaTocou = true;

        gsap.set(textos, { yPercent: 105 });
        gsap.set(letras, { '--wdth': 50 });
        gsap.set(foto, { clipPath: 'inset(100% 0% 0% 0%)', scale: 1.12, transformOrigin: '50% 100%' });
        gsap.set(meta, { autoAlpha: 0, y: 16 });
        gsap.set(textura, { opacity: 0 });
        raiz.classList.remove('abertura-pendente');

        let ativo = true;
        esperarFontes().then(() => {
            if (!ativo) return;
            contexto.add(() => {
                const tl = gsap.timeline({
                    defaults: { ease: 'expo.out' },
                    onComplete: () => {
                        gsap.set([...textos, foto, ...meta, textura], { clearProps: 'all' });
                        if (itemHero) motor.retomar(itemHero);
                    }
                });
                // As linhas sobem; as letras nascem estreitas e "respiram" até a largura de repouso
                tl.to(textos, { yPercent: 0, duration: 1.1, stagger: 0.09 }, 0.05)
                  .to(letras, { '--wdth': LARGURA_BASE, duration: 1.2, stagger: { each: 0.012 } }, 0.3)
                  .to(foto, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.2, ease: 'power2.inOut' }, 0.15)
                  .to(foto, { scale: 1, duration: 1.7 }, 0.15)
                  .to(textura, { opacity: 0.12, duration: 1.2, ease: 'power2.inOut' }, 0.4)
                  .to(meta, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.07 }, 0.95);
                if (!desktop) tl.timeScale(1.25);
            });
        });

        return () => { ativo = false; };
    });

    // Rolagem: o retrato desce mais devagar que o título (profundidade)
    mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.to(retrato, {
            yPercent: 14,
            ease: 'none',
            scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true }
        });
    });
}

/* ---------- Manifesto: revelação palavra por palavra ---------- */
function separarPalavras(frase) {
    const palavras = frase.textContent.trim().split(/\s+/);
    frase.textContent = '';
    palavras.forEach((palavra, i) => {
        const span = document.createElement('span');
        span.className = 'manifesto__palavra';
        span.textContent = palavra;
        frase.appendChild(span);
        if (i < palavras.length - 1) frase.appendChild(document.createTextNode(' '));
    });
    return [...frase.children];
}

function initManifesto(mm) {
    const frase = document.querySelector('[data-manifesto-frase]');
    const palavras = separarPalavras(frase);
    const imagem = document.querySelector('[data-parallax-img]');

    mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(palavras, { opacity: 0.15 }, {
            opacity: 1,
            ease: 'none',
            stagger: 0.1,
            scrollTrigger: { trigger: frase, start: 'top 80%', end: 'bottom 50%', scrub: true }
        });
        gsap.fromTo(imagem, { yPercent: -7 }, {
            yPercent: 7,
            ease: 'none',
            scrollTrigger: { trigger: imagem.parentElement, start: 'top bottom', end: 'bottom top', scrub: true }
        });
    });
}

/* ---------- Projetos: a janela abre até a tela cheia ---------- */
function initProjetos(mm) {
    const projetos = [...document.querySelectorAll('[data-projeto]')];

    mm.add({ desktop: MQ_DESKTOP, mobile: MQ_MOBILE, reduzido: MQ_REDUZIDO }, (contexto) => {
        const { desktop, reduzido: semMovimento } = contexto.conditions;
        if (semMovimento) return;
        const inicio = desktop ? 'inset(9% 15% 9% 15% round 20px)' : 'inset(5% 6% 5% 6% round 12px)';

        projetos.forEach((projeto) => {
            const janela = projeto.querySelector('[data-projeto-janela]');
            const imagem = projeto.querySelector('[data-projeto-img]');
            const rolagem = { trigger: janela, start: 'top 95%', end: 'top 15%', scrub: true };
            gsap.fromTo(janela, { clipPath: inicio }, { clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none', scrollTrigger: rolagem });
            gsap.fromTo(imagem, { scale: 1.25 }, { scale: 1, ease: 'none', scrollTrigger: { ...rolagem } });
        });
    });
}

/* ---------- Início ---------- */
function iniciar() {
    initLinks();
    initNav();

    const titulosAjustados = [...document.querySelectorAll('[data-ajuste]')];
    const titulosVivos = [...document.querySelectorAll('[data-viva]')];
    const hero = document.querySelector('.hero__titulo');
    const contato = document.querySelector('.contato__titulo');
    hero.dataset.alturaMax = window.matchMedia(MQ_DESKTOP).matches ? '0.6' : '0.34';

    titulosVivos.forEach(separarLetras);
    const reajustar = () => {
        hero.dataset.alturaMax = window.matchMedia(MQ_DESKTOP).matches ? '0.6' : '0.34';
        titulosAjustados.forEach(ajustar);
    };
    reajustar();
    esperarFontes().then(reajustar);
    window.addEventListener('resize', debounce(() => {
        reajustar();
        if (window.ScrollTrigger) ScrollTrigger.refresh();
    }, 150));

    let motor = null;
    let itemHero = null;
    if (!reduzido()) {
        motor = criarMotorVivo();
        const temGsap = Boolean(window.gsap && window.ScrollTrigger);
        itemHero = motor.registrar(hero, { raio: 280, max: 150, onda: true, pausado: temGsap });
        motor.registrar(contato, { raio: 260, max: 150, onda: true });
        document.querySelectorAll('.projeto__titulo').forEach((titulo) => motor.registrar(titulo, { raio: 200, max: 140, onda: false }));
    }

    if (window.gsap && window.ScrollTrigger) {
        gsap.registerPlugin(ScrollTrigger);
        const mm = gsap.matchMedia();
        initLenis(mm);
        initHero(mm, motor, itemHero);
        initManifesto(mm);
        initProjetos(mm);
        if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
    } else {
        // Sem GSAP (CDN fora do ar): página estática e completa
        raiz.classList.remove('abertura-pendente');
    }
}

iniciar();
