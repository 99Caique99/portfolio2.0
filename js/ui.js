// Interface: links, relógio, menu, entradas, palavras, revelação das capturas, luz na foto, cursor e inclinação.
import { clamp, progresso, reduzido } from './util.js';

export function initLinks(LINKS) {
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

export function initRelogio() {
    const alvo = document.querySelector('[data-relogio]');
    if (!alvo) return;
    const formato = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
    const atualizar = () => { alvo.textContent = formato.format(new Date()); };
    atualizar();
    setInterval(atualizar, 15000);
}

// Menu do celular: aria-expanded, foco preso e Esc (mesma lógica do site anterior)
export function initNav() {
    const menu = document.querySelector('[data-menu]');
    const abrir = document.querySelector('[data-menu-abrir]');
    const fechar = document.querySelector('[data-menu-fechar]');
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
        fechar.focus();
        document.addEventListener('keydown', aoTeclar);
    }
    function fecharMenu(devolverFoco) {
        if (menu.hidden) return;
        menu.hidden = true;
        abrir.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
        document.removeEventListener('keydown', aoTeclar);
        if (devolverFoco) abrir.focus();
    }
    abrir.addEventListener('click', abrirMenu);
    fechar.addEventListener('click', () => fecharMenu(true));
    menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => fecharMenu(false)));
    window.matchMedia('(min-width: 1024px)').addEventListener('change', (e) => { if (e.matches) fecharMenu(false); });

    // Âncoras: rolagem nativa e foco no destino
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a[href^="#"]');
        if (!link) return;
        const hash = link.getAttribute('href');
        if (hash === '#') { e.preventDefault(); return; }
        const alvo = document.querySelector(hash);
        if (!alvo) return;
        e.preventDefault();
        alvo.scrollIntoView({ behavior: reduzido() ? 'auto' : 'smooth' });
        if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1');
        alvo.focus({ preventScroll: true });
        history.replaceState(null, '', hash);
    });
}

// Elementos que sobem ao entrar na tela
export function initEntradas() {
    if (reduzido() || !('IntersectionObserver' in window)) return;
    const alvos = document.querySelectorAll('.secao-titulo, .pilar, .projeto__info, .contato__titulo, .formulario, .redes, .feita__titulo, .feita__texto, .leituras, .sobre__prancha, .indice');
    const io = new IntersectionObserver((entradas) => {
        entradas.forEach((en) => {
            if (en.isIntersecting) { en.target.classList.add('visivel'); io.unobserve(en.target); }
        });
    }, { rootMargin: '0px 0px -8% 0px' });
    alvos.forEach((el) => { el.classList.add('entra'); io.observe(el); });
}

// Parágrafo do "Sobre" acende palavra por palavra com a rolagem
export function initPalavras() {
    const el = document.querySelector('[data-palavras]');
    if (!el) return () => {};
    const palavras = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    const spans = palavras.map((p, i) => {
        const s = document.createElement('span');
        s.className = 'palavra';
        s.textContent = p;
        el.appendChild(s);
        if (i < palavras.length - 1) el.appendChild(document.createTextNode(' '));
        return s;
    });
    if (reduzido()) return () => {};
    return () => {
        const p = progresso(el, 0.9, 0.25);
        const n = spans.length;
        spans.forEach((s, i) => s.style.setProperty('--o', (0.18 + 0.82 * clamp(p * n * 1.15 - i)).toFixed(3)));
    };
}

// Capturas dos projetos: máscara de ruído sobe conforme entram
export function initRevela() {
    const quadros = [...document.querySelectorAll('[data-revela]')];
    if (reduzido()) return () => {};
    return () => quadros.forEach((q) => q.style.setProperty('--p', progresso(q, 1, 0.45).toFixed(3)));
}

// A mesma luz do olho cria um contorno na foto (posição relativa à moldura)
export function initLuzFoto() {
    const caixa = document.querySelector('.sobre__foto');
    if (!caixa) return () => {};
    return (x, y) => {
        const r = caixa.getBoundingClientRect();
        caixa.style.setProperty('--lx', `${((x - r.left) / r.width * 100).toFixed(1)}%`);
        caixa.style.setProperty('--ly', `${((y - r.top) / r.height * 100).toFixed(1)}%`);
    };
}

// Cursor "Ver site" e inclinação 3D das capturas (só com mouse)
export function initCursor() {
    if (!window.matchMedia('(pointer: fine)').matches || reduzido()) return;
    const cursor = document.querySelector('[data-cursor]');
    let dentro = false;
    window.addEventListener('pointermove', (e) => {
        cursor.style.setProperty('--cx', `${e.clientX}px`);
        cursor.style.setProperty('--cy', `${e.clientY}px`);
    }, { passive: true });
    document.querySelectorAll('[data-cursor-alvo]').forEach((link) => {
        const quadro = link.querySelector('.projeto__quadro');
        quadro.addEventListener('pointerenter', () => { dentro = true; cursor.style.setProperty('--cs', 1); });
        quadro.addEventListener('pointerleave', () => {
            dentro = false;
            cursor.style.setProperty('--cs', 0);
            quadro.style.transform = '';
        });
        quadro.addEventListener('pointermove', (e) => {
            if (!dentro) return;
            const r = quadro.getBoundingClientRect();
            const nx = (e.clientX - r.left) / r.width - 0.5;
            const ny = (e.clientY - r.top) / r.height - 0.5;
            quadro.style.transform = `perspective(1200px) rotateY(${(nx * 8).toFixed(2)}deg) rotateX(${(-ny * 8).toFixed(2)}deg)`;
        });
    });
}
