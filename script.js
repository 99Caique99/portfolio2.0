/* ==========================================================================
   Caíque Alonso — "Da prancheta ao ar"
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
let lenis = null;

const limitar = (valor, min, max) => Math.min(max, Math.max(min, valor));

function debounce(fn, espera) {
    let id;
    return (...args) => {
        clearTimeout(id);
        id = setTimeout(() => fn(...args), espera);
    };
}

function criarElemento(tag, classe) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    return el;
}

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
                const descendo = y > ultimoY;
                const ocultar = descendo && y > 120 && menu.hidden && !cabecalho.contains(document.activeElement);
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
        if (e.shiftKey && document.activeElement === primeiro) {
            e.preventDefault();
            ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
            e.preventDefault();
            primeiro.focus();
        } else if (!menu.contains(document.activeElement)) {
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
        if (lenis) {
            lenis.scrollTo(alvo, { duration: 1.2 });
        } else {
            const reduzido = window.matchMedia(MQ_REDUZIDO).matches;
            alvo.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth' });
        }
        if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1');
        alvo.focus({ preventScroll: true });
        history.replaceState(null, '', hash);
    });
}

/* ---------- Lenis (somente mouse e sem reduced-motion) ---------- */
function initLenis(mm) {
    if (!window.Lenis) return;
    mm.add(`(pointer: fine) and (prefers-reduced-motion: no-preference)`, () => {
        lenis = new window.Lenis({ lerp: 0.1 });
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

/* ---------- Hero: o momento-assinatura ---------- */
function initHero(mm) {
    const hero = document.querySelector('[data-hero]');
    const colunaTexto = hero.querySelector('[data-hero-texto]');
    const visual = hero.querySelector('[data-hero-visual]');
    const prancha = hero.querySelector('[data-hero-prancha]');
    const foto = hero.querySelector('[data-hero-foto]');
    const mover = hero.querySelector('[data-hero-mover]');
    const cta = hero.querySelector('[data-hero-cta]');
    const linhas = [...hero.querySelectorAll('[data-hero-linha]')];
    const revela = [...hero.querySelectorAll('[data-hero-revela]')];
    const [status, saudacao, paragrafo] = revela;

    let jaTocou = false;

    // Mede o layout FINAL (sem transforms e com a largura final do título)
    function medir() {
        const animados = [...revela, ...linhas];
        const salvos = animados.map((el) => ({
            el,
            transform: el.style.transform,
            wdth: el.style.getPropertyValue('--wdth'),
            wght: el.style.getPropertyValue('--wght')
        }));
        animados.forEach((el) => {
            el.style.transform = 'none';
            el.style.setProperty('--wdth', '115');
            el.style.setProperty('--wght', '800');
        });

        const base = hero.getBoundingClientRect();
        const caixa = (el) => {
            const r = el.getBoundingClientRect();
            return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
        };

        const medidas = {
            texto: caixa(colunaTexto),
            visual: caixa(visual),
            prancha: caixa(prancha),
            status: caixa(status),
            saudacao: caixa(saudacao),
            paragrafo: caixa(paragrafo),
            entrelinha: parseFloat(getComputedStyle(paragrafo).lineHeight) || 30,
            cta: caixa(cta),
            linhas: linhas.map((linha) => {
                const sonda = criarElemento('span');
                sonda.style.cssText = 'display:inline-block;width:0;height:0';
                linha.appendChild(sonda);
                const linhaBase = sonda.getBoundingClientRect().top - base.top;
                sonda.remove();
                return { ...caixa(linha.firstElementChild), base: linhaBase };
            })
        };

        salvos.forEach(({ el, transform, wdth, wght }) => {
            el.style.transform = transform;
            if (wdth) el.style.setProperty('--wdth', wdth); else el.style.removeProperty('--wdth');
            if (wght) el.style.setProperty('--wght', wght); else el.style.removeProperty('--wght');
        });
        return medidas;
    }

    // Cria a camada decorativa de wireframe (aria-hidden)
    function criarCamada(qtdGuiasV) {
        const camada = criarElemento('div', 'hero__wireframe');
        camada.setAttribute('aria-hidden', 'true');

        const guiasV = Array.from({ length: qtdGuiasV }, () => criarElemento('span', 'wire-guia wire-guia--v'));
        const guiasH = linhas.map(() => criarElemento('span', 'wire-guia wire-guia--h'));

        const caixas = {
            status: criarElemento('div', 'wire-caixa wire-caixa--barra'),
            saudacao: criarElemento('div', 'wire-caixa wire-caixa--barra'),
            linhas: linhas.map(() => criarElemento('div', 'wire-caixa wire-caixa--barra')),
            paragrafo: criarElemento('div', 'wire-caixa wire-caixa--linhas'),
            cta: criarElemento('div', 'wire-caixa wire-caixa--vazada'),
            visual: criarElemento('div', 'wire-caixa wire-caixa--imagem')
        };
        caixas.visual.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="0" y1="0" x2="100" y2="100"/><line x1="100" y1="0" x2="0" y2="100"/></svg>';

        const listaCaixas = [caixas.visual, caixas.status, caixas.saudacao, ...caixas.linhas, caixas.paragrafo, caixas.cta];
        const etiquetas = listaCaixas.map(() => criarElemento('span', 'wire-medida'));

        const selecao = criarElemento('div', 'wire-selecao');
        selecao.innerHTML = '<i></i><i></i><i></i><i></i>';

        camada.append(...guiasV, ...guiasH, ...listaCaixas, ...etiquetas, selecao);
        hero.appendChild(camada);
        return { camada, guiasV, guiasH, caixas, listaCaixas, etiquetas, selecao };
    }

    function posicionar(partes, m) {
        const xs = [...new Set([m.texto.x, m.texto.x + m.texto.w, m.visual.x, m.visual.x + m.visual.w].map(Math.round))];
        partes.guiasV.forEach((guia, i) => {
            guia.style.left = `${xs[i] ?? xs[0]}px`;
        });
        partes.guiasH.forEach((guia, i) => {
            guia.style.top = `${Math.round(m.linhas[i].base)}px`;
        });

        const alvos = [m.prancha, m.status, m.saudacao, ...m.linhas, m.paragrafo, m.cta];
        partes.listaCaixas.forEach((caixa, i) => {
            const a = alvos[i];
            Object.assign(caixa.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${a.w}px`, height: `${a.h}px` });
            const etiqueta = partes.etiquetas[i];
            etiqueta.textContent = `${Math.round(a.w)} × ${Math.round(a.h)}`;
            Object.assign(etiqueta.style, { left: `${a.x}px`, top: `${a.y - 16}px`, bottom: 'auto' });
        });
        partes.caixas.paragrafo.style.setProperty('--entrelinha', `${m.entrelinha}px`);

        const folga = 6;
        Object.assign(partes.selecao.style, {
            left: `${m.cta.x - folga}px`,
            top: `${m.cta.y - folga}px`,
            width: `${m.cta.w + folga * 2}px`,
            height: `${m.cta.h + folga * 2}px`
        });
    }

    const esperarFontes = () => Promise.race([
        document.fonts ? document.fonts.ready : Promise.resolve(),
        new Promise((resolver) => setTimeout(resolver, 1500))
    ]);

    mm.add({ desktop: MQ_DESKTOP, mobile: MQ_MOBILE, reduzido: MQ_REDUZIDO }, (contexto) => {
        const { desktop, reduzido } = contexto.conditions;

        if (reduzido || jaTocou) {
            raiz.classList.remove('hero-pendente');
            return undefined;
        }
        jaTocou = true;

        // Estado inicial: o conteúdo final existe no HTML, só fica escondido durante a abertura
        gsap.set(revela, { autoAlpha: 0, y: 14 });
        gsap.set(linhas, { autoAlpha: 0, '--wdth': 50, '--wght': 200 });
        gsap.set(prancha, { clipPath: 'inset(0% 100% 0% 0%)' });
        gsap.set(foto, { clipPath: 'inset(100% 0% 0% 0%)' });
        raiz.classList.remove('hero-pendente');

        let partes = null;
        let ativo = true;

        const reposicionar = debounce(() => {
            if (partes && partes.camada.isConnected) posicionar(partes, medir());
        }, 150);

        function limpar() {
            ativo = false;
            window.removeEventListener('resize', reposicionar);
            if (document.fonts) document.fonts.removeEventListener('loadingdone', reposicionar);
            if (partes) partes.camada.remove();
        }

        esperarFontes().then(() => {
            if (!ativo) return;
            contexto.add(() => {
                partes = criarCamada(4);
                posicionar(partes, medir());
                window.addEventListener('resize', reposicionar);
                if (document.fonts) document.fonts.addEventListener('loadingdone', reposicionar);

                const { guiasV, guiasH, listaCaixas, etiquetas, selecao } = partes;
                gsap.set(guiasV, { scaleY: 0 });
                gsap.set(guiasH, { scaleX: 0 });
                gsap.set(listaCaixas, { autoAlpha: 0, clipPath: 'inset(0% 100% 0% 0%)' });
                gsap.set([...etiquetas, selecao], { autoAlpha: 0 });

                const tl = gsap.timeline({
                    defaults: { ease: 'expo.out' },
                    onComplete: () => {
                        limpar();
                        gsap.set([...revela, ...linhas, prancha, foto], { clearProps: 'all' });
                    }
                });

                // 1. Guias (0–0,5 s)
                tl.to(guiasV, { scaleY: 1, duration: 0.5, stagger: 0.04, ease: 'power2.inOut' }, 0)
                  .to(guiasH, { scaleX: 1, duration: 0.45, stagger: 0.04, ease: 'power2.inOut' }, 0.05)
                // 2. Caixas com medidas reais (0,3–1,0 s)
                  .to(listaCaixas, { autoAlpha: 1, clipPath: 'inset(0% 0% 0% 0%)', duration: 0.5, stagger: 0.05 }, 0.3)
                  .to(etiquetas, { autoAlpha: 1, duration: 0.3, stagger: 0.05 }, 0.4)
                // 3. Resolução (1,0–1,9 s)
                  .to(listaCaixas, { autoAlpha: 0, duration: 0.4, stagger: 0.03, ease: 'power2.inOut' }, 1.0)
                  .to(prancha, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.8 }, 1.0)
                  .to(linhas, { autoAlpha: 1, duration: 0.15, stagger: 0.08 }, 1.0)
                  .to(linhas, { '--wdth': 115, '--wght': 800, duration: 0.75, stagger: 0.08 }, 1.0)
                  .to(foto, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.7 }, 1.2)
                  .to(revela, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.07 }, 1.15)
                // 4. Guias e anotações somem; alça de seleção no CTA (1,9–2,4 s)
                  .to([...guiasV, ...guiasH, ...etiquetas], { autoAlpha: 0, duration: 0.35, ease: 'power2.inOut' }, 1.9)
                  .to(selecao, { autoAlpha: 1, duration: 0.12, ease: 'power2.inOut' }, 1.9)
                  .to(selecao, { autoAlpha: 0, duration: 0.2, ease: 'power2.inOut' }, 2.2);

                // No mobile a mesma sequência, mais curta (≈1,6 s)
                if (!desktop) tl.timeScale(1.5);
            });
        });

        return limpar;
    });

    // Parallax leve (máx. 12px) da foto, só com mouse
    mm.add(`${MQ_DESKTOP} and (pointer: fine) and (prefers-reduced-motion: no-preference)`, () => {
        const moverX = gsap.quickTo(mover, 'x', { duration: 0.8, ease: 'expo.out' });
        const moverY = gsap.quickTo(mover, 'y', { duration: 0.8, ease: 'expo.out' });
        const aoMover = (e) => {
            const r = hero.getBoundingClientRect();
            const nx = (e.clientX - r.left) / r.width - 0.5;
            const ny = (e.clientY - r.top) / r.height - 0.5;
            moverX(limitar(nx * 24, -12, 12));
            moverY(limitar(ny * 24, -12, 12));
        };
        hero.addEventListener('pointermove', aoMover);
        return () => hero.removeEventListener('pointermove', aoMover);
    });
}

/* ---------- Manifesto: revelação palavra por palavra ---------- */
function separarPalavras(frase) {
    const texto = frase.textContent.trim();
    const palavras = texto.split(/\s+/);
    frase.textContent = '';
    palavras.forEach((palavra, i) => {
        const span = criarElemento('span', 'manifesto__palavra');
        span.textContent = palavra;
        frase.appendChild(span);
        if (i < palavras.length - 1) frase.appendChild(document.createTextNode(' '));
    });
    return [...frase.children];
}

function initManifesto(mm) {
    const frase = document.querySelector('[data-manifesto-frase]');
    const palavras = separarPalavras(frase);

    mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(palavras, { opacity: 0.15 }, {
            opacity: 1,
            ease: 'none',
            stagger: 0.1,
            scrollTrigger: {
                trigger: frase,
                start: 'top 80%',
                end: 'bottom 45%',
                scrub: true
            }
        });
    });
}

/* ---------- Projetos: antes e depois ---------- */
function criarComparador(projeto) {
    const frame = projeto.querySelector('[data-projeto-frame]');
    const divisoria = projeto.querySelector('[data-projeto-divisoria]');
    const url = projeto.dataset.url;
    const estado = { corte: 100 };
    let tweenIntro = null;
    let introFeita = false;
    let inicio = null;
    let arrastando = false;
    let arrastou = false;

    const aplicar = () => {
        frame.style.setProperty('--corte', `${estado.corte}%`);
        divisoria.setAttribute('aria-valuenow', String(Math.round(estado.corte)));
    };

    const definir = (valor) => {
        if (tweenIntro) tweenIntro.kill();
        introFeita = true;
        estado.corte = limitar(valor, 0, 100);
        aplicar();
    };

    const intro = () => {
        if (introFeita) return;
        introFeita = true;
        tweenIntro = gsap.to(estado, { corte: 35, duration: 0.9, ease: 'power2.inOut', onUpdate: aplicar });
    };

    const resetar = () => {
        if (tweenIntro) tweenIntro.kill();
        introFeita = false;
        estado.corte = 100;
        aplicar();
    };

    const porcentagem = (e) => {
        const r = frame.getBoundingClientRect();
        return ((e.clientX - r.left) / r.width) * 100;
    };

    frame.addEventListener('pointerdown', (e) => {
        inicio = { x: e.clientX, y: e.clientY };
        arrastando = false;
        arrastou = false;
    });

    frame.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse') {
            // No desktop a divisória segue o mouse (depois da animação de entrada)
            if (!introFeita) intro();
            else if (!(tweenIntro && tweenIntro.isActive())) definir(porcentagem(e));
            if (inicio && Math.abs(e.clientX - inicio.x) > 6) arrastou = true;
            return;
        }
        if (!inicio) return;
        const dx = e.clientX - inicio.x;
        const dy = e.clientY - inicio.y;
        if (!arrastando && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
            arrastando = true;
            arrastou = true;
            if (frame.hasPointerCapture && !frame.hasPointerCapture(e.pointerId)) {
                try { frame.setPointerCapture(e.pointerId); } catch (erro) { /* ponteiro já liberado */ }
            }
        }
        if (arrastando) definir(porcentagem(e));
    });

    const soltar = () => {
        inicio = null;
        arrastando = false;
    };
    frame.addEventListener('pointerup', soltar);
    frame.addEventListener('pointercancel', soltar);

    // Clique sem arraste abre o site ao vivo
    frame.addEventListener('click', () => {
        if (arrastou) {
            arrastou = false;
            return;
        }
        window.open(url, '_blank', 'noopener');
    });

    divisoria.addEventListener('keydown', (e) => {
        const passos = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 };
        if (e.key in passos) {
            e.preventDefault();
            definir(estado.corte + passos[e.key]);
        } else if (e.key === 'Home') {
            e.preventDefault();
            definir(0);
        } else if (e.key === 'End') {
            e.preventDefault();
            definir(100);
        }
    });

    return { frame, intro, definir, resetar };
}

function initProjetos(mm) {
    const secao = document.querySelector('[data-projetos]');
    const trilha = secao.querySelector('[data-projetos-trilha]');
    const barra = secao.querySelector('[data-projetos-progresso]');
    const comparadores = [...secao.querySelectorAll('[data-projeto]')].map(criarComparador);

    mm.add({
        horizontal: `${MQ_DESKTOP} and (prefers-reduced-motion: no-preference)`,
        mobile: MQ_MOBILE,
        reduzido: MQ_REDUZIDO
    }, (contexto) => {
        const { horizontal, reduzido } = contexto.conditions;

        if (reduzido) {
            comparadores.forEach((c) => c.definir(50));
            return () => comparadores.forEach((c) => c.resetar());
        }

        if (horizontal) {
            raiz.classList.add('projetos-horizontal');
            const distancia = () => Math.max(0, trilha.scrollWidth - window.innerWidth);

            const rolagem = gsap.to(trilha, {
                x: () => -distancia(),
                ease: 'none',
                scrollTrigger: {
                    trigger: secao,
                    start: 'top top',
                    end: () => `+=${distancia()}`,
                    pin: true,
                    scrub: 0.6,
                    invalidateOnRefresh: true,
                    onUpdate: (self) => gsap.set(barra, { scaleX: self.progress })
                }
            });

            comparadores.forEach((c, i) => {
                ScrollTrigger.create(i === 0
                    ? { trigger: secao, start: 'top 55%', once: true, onEnter: c.intro }
                    : { trigger: c.frame, containerAnimation: rolagem, start: 'left 75%', once: true, onEnter: c.intro });
            });

            return () => {
                raiz.classList.remove('projetos-horizontal');
                comparadores.forEach((c) => c.resetar());
            };
        }

        comparadores.forEach((c) => {
            ScrollTrigger.create({ trigger: c.frame, start: 'top 75%', once: true, onEnter: c.intro });
        });
        return () => comparadores.forEach((c) => c.resetar());
    });
}

/* ---------- Início ---------- */
initLinks();
initNav();

if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    initLenis(mm);
    initHero(mm);
    initManifesto(mm);
    initProjetos(mm);
    if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
} else {
    // Sem GSAP (CDN fora do ar): página estática e divisórias utilizáveis em 50%
    raiz.classList.remove('hero-pendente');
    document.querySelectorAll('[data-projeto]').forEach((projeto) => criarComparador(projeto).definir(50));
}
