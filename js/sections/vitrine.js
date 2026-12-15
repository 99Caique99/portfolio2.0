/* ==========================================================================
   Vitrine: os projetos em tela cheia.
   - desktop com movimento: palco fixo (sticky). Rolando, cada captura sobe
     por cima da anterior (clip-path) e um rolo de nomes numerados gira em
     loop à esquerda, com o projeto ativo aceso.
   - celular ou movimento reduzido: cartões empilhados, sem pin.
   ========================================================================== */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';

const COPIAS = 3; // o rolo repete a lista para parecer infinito

export function initVitrine({ reduzido }) {
    const secao = document.querySelector('[data-vitrine]');
    if (!secao) return;
    const itens = [...secao.querySelectorAll('[data-vitrine-item]')];
    const n = itens.length;
    const atual = secao.querySelector('[data-vitrine-atual]');
    const barra = secao.querySelector('[data-vitrine-barra]');
    const rolo = secao.querySelector('[data-vitrine-rolo]');

    // rolo de nomes (decorativo; os links reais estão nos itens)
    const lista = document.createElement('ul');
    lista.className = 'vitrine__rolo-lista';
    for (let c = 0; c < COPIAS; c++) {
        itens.forEach((item) => {
            const li = document.createElement('li');
            li.innerHTML = `<span class="mono">${item.querySelector('.vitrine__num').textContent}</span>${item.querySelector('.vitrine__nome').textContent}`;
            lista.appendChild(li);
        });
    }
    rolo.appendChild(lista);
    const nomes = [...lista.children];

    const mm = gsap.matchMedia();
    mm.add({ grande: '(min-width: 900px)', movimento: '(prefers-reduced-motion: no-preference)' }, (ctx) => {
        const { grande, movimento } = ctx.conditions;
        if (!grande || !movimento || reduzido) {
            // cartões: cada um sobe ao entrar
            if (movimento && !reduzido) {
                itens.forEach((item) => gsap.from(item, {
                    y: 60, autoAlpha: 0, duration: 1.1, ease: 'expo.out',
                    scrollTrigger: { trigger: item, start: 'top 88%', toggleActions: 'play none none reverse' }
                }));
            }
            return;
        }

        secao.classList.add('is-pinada');
        secao.style.setProperty('--n', String(n + 0.6));
        const quadros = itens.map((i) => i.querySelector('.vitrine__quadro'));
        const imgs = itens.map((i) => i.querySelector('img'));
        const alturaLinha = () => nomes[0].offsetHeight || 96;
        let ativo = -1;

        const desenhar = (p) => {
            // p vai de 0 a n-1: o item i sobe entre p = i-1 e p = i
            quadros.forEach((q, i) => {
                const r = i === 0 ? 1 : gsap.utils.clamp(0, 1, p - i + 1);
                const e = 1 - Math.pow(1 - r, 3);
                q.style.clipPath = `inset(${((1 - e) * 100).toFixed(2)}% 0 0 0 round 14px)`;
                imgs[i].style.transform = `scale(${(1.18 - 0.18 * e).toFixed(4)}) translateY(${((1 - e) * -6).toFixed(2)}%)`;
            });
            const k = Math.min(n - 1, Math.round(p));
            if (k !== ativo) {
                ativo = k;
                itens.forEach((it, i) => it.classList.toggle('is-ativo', i === k));
                nomes.forEach((li, j) => li.classList.toggle('is-ativo', j % n === k));
                atual.textContent = String(k + 1).padStart(2, '0');
            }
            // rolo: a cópia do meio fica no centro, as vizinhas mostram o loop
            const h = alturaLinha();
            lista.style.transform = `translateY(${(-(n + p) * h - h / 2).toFixed(1)}px)`;
            barra.style.transform = `scaleX(${(p / Math.max(1, n - 1)).toFixed(4)})`;
        };
        desenhar(0);

        const st = ScrollTrigger.create({
            trigger: secao, start: 'top top', end: 'bottom bottom', scrub: 0.6,
            onUpdate: (s) => desenhar(s.progress * (n - 1))
        });

        // teclado: focar um link leva o scroll até o projeto
        itens.forEach((item, i) => {
            item.querySelector('a').addEventListener('focus', () => {
                const y = st.start + (st.end - st.start) * (i / Math.max(1, n - 1));
                if (Math.abs(scrollY - y) > 4) window.scrollTo({ top: y, behavior: 'auto' });
            });
        });

        return () => {
            secao.classList.remove('is-pinada');
            secao.style.removeProperty('--n');
            quadros.forEach((q) => { q.style.clipPath = ''; });
            imgs.forEach((i) => { i.style.transform = ''; });
            itens.forEach((it) => it.classList.remove('is-ativo'));
        };
    });
}
