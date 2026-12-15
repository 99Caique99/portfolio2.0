/* ==========================================================================
   Vitrine (Destaques), na linha do josesentis.com:
   - à esquerda, uma roda de nomes numerados em loop infinito (a lista se
     repete e gira como um tambor); o nome do meio é o projeto ativo
   - no meio, o cartão com a captura do projeto ativo
   - ao lado, a ficha (cliente, tipo, ano) e "Visitar projeto"
   - um cartão surpresa "[:)] Surpresa, sou eu!" no meio da lista leva ao Sobre
   A rolagem da página gira a roda (palco fixo com sticky); também dá para
   arrastar, clicar num nome ou usar as setas. A lista normal (o arquivo)
   fica antes, em #projetos.
   ========================================================================== */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';

const COPIAS = 3;      // a roda repete a lista para nunca ter fim
const VOLTAS = 2;      // voltas completas durante o trecho fixo
const PASSO_VH = 45;   // rolagem (em vh) para avançar um projeto

const mod = (a, n) => ((a % n) + n) % n;

export function initVitrine({ reduzido }) {
    const secao = document.querySelector('[data-vitrine]');
    if (!secao) return;
    const $ = (s) => secao.querySelector(s);
    const dados = [...secao.querySelectorAll('[data-vitrine-dado]')];
    const n = dados.length;
    const roda = $('[data-vitrine-roda]');
    const cartao = $('[data-vitrine-cartao]');
    const ui = {
        atual: $('[data-vitrine-atual]'), total: $('[data-vitrine-total]'), nome: $('[data-vitrine-nome]'),
        cliente: $('[data-vitrine-cliente]'), tipo: $('[data-vitrine-tipo]'), ano: $('[data-vitrine-ano]'),
        visitar: $('[data-vitrine-visitar]'), visitarTexto: $('[data-vitrine-visitar-texto]')
    };
    // sem a captura (falhou ao carregar ou bloqueada), o cartão vira uma capa com o nome
    dados.forEach((d) => {
        const img = d.querySelector('img');
        const falhou = () => d.classList.add('sem-imagem');
        img.addEventListener('error', falhou);
        if (img.complete && !img.naturalWidth && img.src) falhou();
        d.dataset.capa = d.dataset.nome;
    });
    const projetos = dados.filter((d) => d.hasAttribute('data-externo')).length;
    ui.total.textContent = String(projetos).padStart(2, '0');

    // ---------- roda de nomes
    const total = n * COPIAS;
    const nomes = [];
    for (let j = 0; j < total; j++) {
        const d = dados[j % n];
        const el = document.createElement('button');
        el.type = 'button';
        el.tabIndex = -1;
        el.className = 'vitrine__roda-nome' + (d.hasAttribute('data-externo') ? '' : ' is-eu');
        el.innerHTML = `<span class="mono">${d.dataset.num}</span><span>${d.dataset.nome}</span>`;
        el.addEventListener('click', () => irPara(j));
        roda.appendChild(el);
        nomes.push(el);
    }

    // ---------- estado
    let progresso = 0;   // vem da rolagem (0..1)
    let extra = 0;       // arrasto, setas e cliques
    let pos = 0;         // posição desenhada (suavizada)
    let ativo = -1;
    const alvo = () => progresso * VOLTAS * n + extra;

    const linha = () => nomes[0].offsetHeight || 64;

    function desenhar(vel) {
        const h = linha();
        nomes.forEach((el, j) => {
            const d = mod(j - pos + total / 2, total) - total / 2;   // distância ao meio, com volta
            const a = Math.abs(d);
            el.style.transform = `translateY(${(d * h).toFixed(1)}px) rotateX(${(-d * 11).toFixed(2)}deg) scale(${(1 - Math.min(a, 5) * 0.035).toFixed(3)})`;
            el.style.opacity = Math.max(0, 1 - a / 5).toFixed(3);
            el.classList.toggle('is-ativo', a < 0.5);
        });
        // o cartão inclina com a velocidade, como se fosse arrastado pela roda
        const v = gsap.utils.clamp(-1, 1, vel);
        cartao.style.transform = `rotate(${(v * -2.2).toFixed(2)}deg) skewY(${(v * 1.6).toFixed(2)}deg)`;
        const k = mod(Math.round(pos), n);
        if (k !== ativo) trocar(k);
    }

    function trocar(k) {
        const antes = ativo;
        ativo = k;
        const d = dados[k];
        dados.forEach((el, i) => el.classList.toggle('is-ativo', i === k));
        const externo = d.hasAttribute('data-externo');
        ui.atual.textContent = externo ? d.dataset.num : '[:)]';
        ui.nome.textContent = d.dataset.nome;
        ui.cliente.textContent = externo ? d.dataset.nome : 'Caíque Alonso';
        ui.tipo.textContent = d.dataset.tipo;
        ui.ano.textContent = d.dataset.ano;
        ui.visitar.href = d.dataset.link;
        ui.visitarTexto.textContent = externo ? 'Visitar projeto' : 'Conhecer';
        if (externo) { ui.visitar.target = '_blank'; ui.visitar.rel = 'noopener'; }
        else { ui.visitar.removeAttribute('target'); ui.visitar.removeAttribute('rel'); }
        cartao.classList.toggle('is-eu', !externo);
        if (antes < 0 || reduzido) {
            dados.forEach((el) => { el.style.clipPath = ''; });
            return;
        }
        // a nova captura sobe por cima da anterior
        dados.forEach((el, i) => { el.style.zIndex = i === k ? 2 : i === antes ? 1 : 0; });
        gsap.fromTo(d, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.7, ease: 'expo.out', overwrite: true });
        gsap.fromTo(d.querySelector('img'), { scale: 1.25, yPercent: 6 }, { scale: 1, yPercent: 0, duration: 1.1, ease: 'expo.out', overwrite: true });
        gsap.fromTo([ui.nome, ui.visitar], { yPercent: 40, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.6, ease: 'expo.out', stagger: 0.04, overwrite: true });
    }

    // ---------- navegação: clique num nome, setas, teclado, arrasto
    function andar(delta) {
        if (reduzido) { extra += delta; pos = alvo(); desenhar(0); return; }
        gsap.to({ v: extra }, { v: extra + delta, duration: 0.6, ease: 'expo.out', onUpdate() { extra = this.targets()[0].v; } });
    }
    function irPara(j) {
        const d = mod(j - Math.round(pos) + total / 2, total) - total / 2;
        if (Math.round(d)) andar(Math.round(d));
    }
    $('[data-vitrine-anterior]').addEventListener('click', () => andar(-1));
    $('[data-vitrine-proximo]').addEventListener('click', () => andar(1));
    secao.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); andar(1); }
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); andar(-1); }
    });
    // o cartão abre o link ativo (menos logo depois de um arrasto)
    let soltouEm = 0;
    cartao.addEventListener('click', () => { if (performance.now() - soltouEm > 250) ui.visitar.click(); });

    let arrasto = null;
    const palco = $('[data-vitrine-palco]');
    palco.addEventListener('pointerdown', (e) => {
        if (e.target.closest('a, button')) return;
        arrasto = { y: e.clientY, x: e.clientX, base: extra, moveu: false };
    });
    addEventListener('pointermove', (e) => {
        if (!arrasto) return;
        const dy = e.clientY - arrasto.y, dx = e.clientX - arrasto.x;
        if (Math.abs(dy) + Math.abs(dx) > 6) arrasto.moveu = true;
        extra = arrasto.base - (dy + dx * 0.5) / linha();
    }, { passive: true });
    addEventListener('pointerup', () => {
        if (!arrasto) return;
        const moveu = arrasto.moveu;
        arrasto = null;
        if (moveu) soltouEm = performance.now();
        if (moveu) { const resto = Math.round(alvo()) - alvo(); andar(resto); }
    });

    // ---------- rolagem e loop
    if (reduzido) {
        trocar(0);
        desenhar(0);
        return;
    }

    gsap.matchMedia().add('(min-width: 0px)', () => {
        const passos = VOLTAS * n;
        secao.classList.add('is-fixa');
        secao.style.height = `calc(${passos * PASSO_VH}vh + 100vh)`;
        const st = ScrollTrigger.create({
            trigger: secao, start: 'top top', end: 'bottom bottom',
            onUpdate: (s) => { progresso = s.progress; },
            snap: { snapTo: 1 / passos, duration: { min: 0.2, max: 0.6 }, delay: 0.12, ease: 'power2.out' }
        });
        const tick = () => {
            const a = alvo();
            const vel = a - pos;
            pos += vel * 0.12;
            if (Math.abs(a - pos) < 0.0005) pos = a;
            desenhar(vel * 2);
        };
        gsap.ticker.add(tick);
        // gravação quadro a quadro (?capture): o ticker dorme, então o passo do Órbita chama este quadro
        (window.__quadros ||= []).push(tick);
        trocar(0);
        desenhar(0);
        return () => { gsap.ticker.remove(tick); st.kill(); secao.classList.remove('is-fixa'); secao.style.height = ''; };
    });
}
