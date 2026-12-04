/* ==========================================================================
   Projetos
   - desktop (mouse): lente de vidro escuro que amplia a própria linha (como no askane);
     a linha ativa fica no acento e as outras caem para 35 %
   - toque: acordeão que abre a captura do projeto
   ========================================================================== */
import { gsap } from 'gsap';

const AMPLIA = 1.55;

export function initProjetos({ reduzido }) {
    const secao = document.querySelector('#projetos');
    const lista = secao?.querySelector('[data-lista]');
    if (!lista) return;
    const linhas = [...lista.querySelectorAll('[data-projeto]')];
    const mouse = window.matchMedia('(pointer: fine) and (min-width: 1024px)');

    /* ---------- Desktop: lente ---------- */
    const lente = secao.querySelector('[data-lente-vidro]');
    const conteudo = secao.querySelector('[data-lente-conteudo]');
    let clone = null;
    const montarClone = () => {
        clone?.remove();
        clone = lista.cloneNode(true);
        clone.removeAttribute('data-lista');
        clone.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
        clone.querySelectorAll('a').forEach((a) => a.setAttribute('tabindex', '-1'));
        clone.style.width = lista.offsetWidth + 'px';
        conteudo.appendChild(clone);
    };

    let ativa = null;
    const marcar = (linha) => {
        if (linha === ativa) return;
        ativa?.classList.remove('is-ativa');
        ativa = linha;
        linha?.classList.add('is-ativa');
        lista.classList.toggle('is-ativa', !!linha);
        // o clone acompanha o estado (cores e opacidades)
        if (clone) {
            const i = linhas.indexOf(linha);
            clone.classList.toggle('is-ativa', !!linha);
            [...clone.children].forEach((c, j) => c.classList.toggle('is-ativa', j === i));
        }
    };

    if (lente && !reduzido) {
        const R = 120;
        const irX = gsap.quickTo(lente, 'x', { duration: 0.5, ease: 'expo.out' });
        const irY = gsap.quickTo(lente, 'y', { duration: 0.5, ease: 'expo.out' });
        const cX = gsap.quickTo(conteudo, 'x', { duration: 0.5, ease: 'expo.out' });
        const cY = gsap.quickTo(conteudo, 'y', { duration: 0.5, ease: 'expo.out' });
        let dentro = false;

        lista.addEventListener('pointerenter', (e) => {
            if (!mouse.matches || e.pointerType !== 'mouse') return;
            if (!clone) montarClone();
            dentro = true;
            gsap.to(lente, { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(1.6)' });
        });
        lista.addEventListener('pointermove', (e) => {
            if (!dentro) return;
            const caixa = secao.getBoundingClientRect();
            const lc = lista.getBoundingClientRect();
            const x = e.clientX - caixa.left, y = e.clientY - caixa.top;
            irX(x); irY(y);
            // ponto da lista sob o cursor vai para o centro da lente, ampliado
            const px = e.clientX - lc.left, py = e.clientY - lc.top;
            cX(R - px * AMPLIA); cY(R - py * AMPLIA);
            marcar(e.target.closest('[data-projeto]'));
        });
        lista.addEventListener('pointerleave', () => {
            dentro = false;
            marcar(null);
            gsap.to(lente, { scale: 0, opacity: 0, duration: 0.4, ease: 'expo.out' });
        });
        gsap.set(conteudo, { scale: AMPLIA });
        window.addEventListener('resize', () => { if (clone) montarClone(); });
    }

    // teclado: foco destaca a linha como o hover
    linhas.forEach((linha) => {
        const link = linha.querySelector('[data-projeto-link]');
        link.addEventListener('focus', () => { if (mouse.matches) marcar(linha); });
        link.addEventListener('blur', () => { if (mouse.matches) marcar(null); });
    });

    /* ---------- Toque: acordeão ---------- */
    linhas.forEach((linha) => {
        const link = linha.querySelector('[data-projeto-link]');
        const previa = linha.querySelector('.linha-projeto__previa');
        link.addEventListener('click', (e) => {
            if (mouse.matches) return;               // desktop: abre o site direto
            if (linha.classList.contains('is-aberta')) return; // segundo toque: abre o site
            e.preventDefault();
            linhas.forEach((outra) => {
                if (outra !== linha && outra.classList.contains('is-aberta')) {
                    outra.classList.remove('is-aberta');
                    gsap.to(outra.querySelector('.linha-projeto__previa'), { height: 0, duration: reduzido ? 0 : 0.5, ease: 'expo.out' });
                }
            });
            linha.classList.add('is-aberta');
            const img = previa.querySelector('img');
            gsap.to(previa, { height: 'auto', paddingBottom: 22, duration: reduzido ? 0 : 0.7, ease: 'expo.out' });
            if (!reduzido) {
                // revela do P&B pontilhado para a cor
                gsap.fromTo(img, { filter: 'grayscale(1) contrast(1.6) brightness(.8)', clipPath: 'circle(18% at 50% 50%)' },
                    { filter: 'grayscale(0) contrast(1) brightness(1)', clipPath: 'circle(75% at 50% 50%)', duration: 0.9, ease: 'expo.out' });
            }
        });
    });
}
