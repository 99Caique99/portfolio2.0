/* ==========================================================================
   Faixa, manifesto, método (scores), sobre, depoimentos e rodapé
   ========================================================================== */
import { gsap } from 'gsap';
import { DEPOIMENTOS, SCORES } from '../config.js';

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Separa um parágrafo em palavras (span aria-hidden) mantendo o texto inteiro para leitores de tela. */
function separarPalavras(el) {
    const completo = el.textContent.replace(/\s+/g, ' ').trim();
    const spans = [];
    const percorrer = (no, destino) => {
        [...no.childNodes].forEach((filho) => {
            if (filho.nodeType === 3) {
                filho.textContent.split(/(\s+)/).forEach((parte) => {
                    if (!parte) return;
                    if (/^\s+$/.test(parte)) { destino.appendChild(document.createTextNode(' ')); return; }
                    const s = document.createElement('span');
                    s.className = 'palavra';
                    s.textContent = parte;
                    destino.appendChild(s);
                    spans.push(s);
                });
            } else {
                const copia = filho.cloneNode(false);
                copia.classList?.add('palavra');
                destino.appendChild(copia);
                if (copia.classList?.contains('destaque')) { copia.textContent = filho.textContent; spans.push(copia); }
                else percorrer(filho, copia);
            }
        });
    };
    const visual = document.createElement('span');
    visual.setAttribute('aria-hidden', 'true');
    percorrer(el, visual);
    const leitor = document.createElement('span');
    leitor.className = 'sr-only';
    leitor.textContent = completo;
    el.replaceChildren(leitor, visual);
    return spans;
}

export function initFaixa() {
    const lista = document.querySelector('[data-faixa]');
    if (!lista) return;
    // cópia para o marquee em loop (escondida de leitores de tela e no desktop)
    [...lista.children].forEach((li) => { const c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true'); lista.appendChild(c); });
}

export function initManifesto({ reduzido }) {
    const el = document.querySelector('[data-manifesto]');
    if (!el || reduzido) return;
    const palavras = separarPalavras(el);
    const celular = window.matchMedia('(max-width: 767px)').matches;
    // celular: só opacidade e translateY (blur em muitos spans pesa)
    const de = celular ? { opacity: 0.18, y: 8 } : { opacity: 0.18, filter: 'blur(8px)' };
    const para = celular ? { opacity: 1, y: 0 } : { opacity: 1, filter: 'blur(0px)' };
    gsap.fromTo(palavras, de, {
        ...para, ease: 'none', stagger: 0.1,
        scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 45%', scrub: true }
    });
}

export function initSobre({ reduzido }) {
    const relogio = document.querySelector('[data-relogio]');
    if (relogio) {
        const f = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
        const at = () => { relogio.textContent = f.format(new Date()); };
        at(); setInterval(at, 15000);
    }
    const frase = document.querySelector('[data-palavras]');
    if (frase && !reduzido) {
        const palavras = separarPalavras(frase);
        gsap.fromTo(palavras, { opacity: 0.2 }, {
            opacity: 1, ease: 'none', stagger: 0.1,
            scrollTrigger: { trigger: frase, start: 'top 85%', end: 'bottom 55%', scrub: true }
        });
    }
}

export function initScores({ reduzido }) {
    const box = document.querySelector('[data-scores]');
    if (!box || !SCORES) return; // sem medição real, não aparece
    const itens = [['performance', 'Performance'], ['acessibilidade', 'Acessibilidade'], ['boasPraticas', 'Boas práticas'], ['seo', 'SEO']];
    const C = 2 * Math.PI * 42;
    box.innerHTML = `<svg width="0" height="0" aria-hidden="true"><defs><linearGradient id="grad-score" x1="0" x2="1"><stop offset="0" stop-color="#FF7A1F"/><stop offset="1" stop-color="#FF2E78"/></linearGradient></defs></svg>` +
        itens.map(([k, nome]) => `<div class="score"><svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="42" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="5"/><circle class="score__arco" cx="48" cy="48" r="42" fill="none" stroke="url(#grad-score)" stroke-width="5" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-valor="${Number(SCORES[k]) || 0}"/></svg><span class="score__num" data-num="${Number(SCORES[k]) || 0}">0</span><span>${nome}</span></div>`).join('') +
        `<p class="scores__legenda">Lighthouse mobile, medido em ${esc(SCORES.data)}</p>`;
    box.hidden = false;
    box.querySelectorAll('.score').forEach((s) => {
        const arco = s.querySelector('.score__arco'), num = s.querySelector('.score__num');
        const v = Number(arco.dataset.valor);
        const o = { v: 0 };
        gsap.to(o, {
            v, duration: reduzido ? 0 : 1.4, ease: 'expo.out',
            scrollTrigger: { trigger: box, start: 'top 85%', once: true },
            onUpdate: () => { arco.style.strokeDashoffset = C * (1 - o.v / 100); num.textContent = Math.round(o.v); }
        });
    });
}

export function initDepoimentos() {
    const secao = document.querySelector('[data-depoimentos]');
    if (!secao || !DEPOIMENTOS.length) return; // vazio: a seção não aparece
    secao.querySelector('[data-depoimentos-lista]').innerHTML = DEPOIMENTOS.map((d) => `
        <figure class="depoimento">
            <blockquote>« ${esc(d.citacao)} »</blockquote>
            <figcaption><strong>${esc(d.nome)}</strong>${esc(d.cargo || '')}${d.projeto ? ` · <span class="destaque">${esc(d.projeto)}</span>` : ''}</figcaption>
        </figure>`).join('');
    secao.hidden = false;
}

/* Holofote laranja atrás do wordmark: segue o cursor; no toque, passeia sozinho. */
export function initRodape({ reduzido }) {
    const marca = document.querySelector('.rodape__marca');
    if (!marca) return;
    const pos = { x: 30, y: 50 };
    const aplicar = () => { marca.style.setProperty('--hx', pos.x + '%'); marca.style.setProperty('--hy', pos.y + '%'); };
    if (reduzido) { aplicar(); return; }
    if (window.matchMedia('(pointer: fine)').matches) {
        const irX = gsap.quickTo(pos, 'x', { duration: 0.8, ease: 'expo.out', onUpdate: aplicar });
        const irY = gsap.quickTo(pos, 'y', { duration: 0.8, ease: 'expo.out', onUpdate: aplicar });
        document.querySelector('[data-rodape]').addEventListener('pointermove', (e) => {
            const r = marca.getBoundingClientRect();
            irX(((e.clientX - r.left) / r.width) * 100);
            irY(((e.clientY - r.top) / r.height) * 100);
        });
    } else {
        gsap.to(pos, { keyframes: [{ x: 80, y: 30 }, { x: 55, y: 80 }, { x: 15, y: 45 }, { x: 30, y: 50 }], duration: 14, ease: 'sine.inOut', repeat: -1, onUpdate: aplicar });
    }
}
