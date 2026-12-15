/* ==========================================================================
   Vitrine (Destaques), na linha do josesentis.com (vídeo de referência):
   - com WebGL: uma faixa infinita de capturas vista por dentro de um cilindro,
     recortada em ampulheta, com borrão e aberração de cor quando gira
     (js/scene/Faixa.js, no mesmo renderer do globo); no canto, a lista
     numerada em arco com o ativo marcado em latão e uma miniatura; cursor [Ver]
   - sem WebGL ou com movimento reduzido: roda de nomes + cartão no meio
   - um cartão "[:)] Surpresa, sou eu!" no meio da lista leva ao Sobre
   A rolagem da página gira a faixa (palco fixo com sticky); também dá para
   arrastar, clicar ou usar as setas. A lista normal (o arquivo) fica antes.
   ========================================================================== */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import { Faixa } from '../scene/Faixa.js';
import { ORBITA } from '../config.js';

const COPIAS = 3;      // a roda repete a lista para nunca ter fim
const VOLTAS = 2;      // voltas completas durante o trecho fixo
const PASSO_VH = 45;   // rolagem (em vh) para avançar um projeto

const mod = (a, n) => ((a % n) + n) % n;

export function initVitrine({ reduzido, orbita }) {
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

    // ---------- lista do canto (modo WebGL): numerada, em arco, o ativo em latão com miniatura
    const mini = $('[data-vitrine-mini]');
    const minis = [];
    for (let j = 0; j < total; j++) {
        const d = dados[j % n];
        const li = document.createElement('li');
        const src = d.querySelector('img').getAttribute('src');
        li.innerHTML = `<img src="${src}" alt="" loading="lazy" decoding="async"><span>${d.dataset.num}${d.hasAttribute('data-externo') ? '.' : ''} ${d.dataset.nome}</span>`;
        li.querySelector('img').addEventListener('error', (e) => { e.target.style.visibility = 'hidden'; });
        li.addEventListener('click', () => irPara(j));
        mini.appendChild(li);
        minis.push(li);
    }
    const verRotulo = $('[data-vitrine-ver]');
    let faixa = null;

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
        if (faixa) {
            const lh = minis[0].offsetHeight || 19;
            minis.forEach((li, j) => {
                const d = mod(j - pos + total / 2, total) - total / 2;
                const a = Math.abs(d);
                // arco: os vizinhos do ativo entram para a direita, como no vídeo
                const recuo = Math.max(0, 1 - a / 3.2);
                li.style.transform = `translate(${(recuo * recuo * 30).toFixed(1)}px, ${(d * lh).toFixed(1)}px)`;
                li.style.opacity = Math.max(0, 1 - a / 6.5).toFixed(3);
                li.classList.toggle('is-ativo', a < 0.5);
            });
            faixa.u.uPos.value = pos;
            faixa.u.uVel.value += (vel * 0.6 - faixa.u.uVel.value) * 0.2;
        }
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
        if (faixa) return;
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

    // ---------- cursor sobre a faixa: [Ver] no painel do meio; clique num painel lateral gira até ele
    let hover = false;
    palco.addEventListener('pointermove', (e) => {
        if (!faixa || e.pointerType !== 'mouse') return;
        const p = faixa.painelEm(e.clientX, e.clientY);
        hover = !!(p && p.centro);
        palco.classList.toggle('is-ver', hover);
        palco.classList.toggle('is-painel', !!p && !hover);
        verRotulo.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
    });
    palco.addEventListener('pointerleave', () => { hover = false; palco.classList.remove('is-ver', 'is-painel'); });
    palco.addEventListener('click', (e) => {
        if (!faixa || e.target.closest('a, button, li')) return;
        if (performance.now() - soltouEm < 250) return;
        const p = faixa.painelEm(e.clientX, e.clientY);
        if (!p) return;
        if (p.centro) { ui.visitar.click(); return; }
        const d = mod(p.indice - Math.round(pos) + n / 2, n) - n / 2;
        andar(Math.round(d) || (e.clientX > innerWidth / 2 ? 1 : -1));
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
            if (faixa) {
                // a faixa só existe enquanto o palco da vitrine está na tela
                const r = palco.getBoundingClientRect();
                const vis = r.bottom > 0 && r.top < innerHeight;
                faixa.ativa = vis;
                // a nav fica escura sobre o papel enquanto a vitrine cobre o topo da tela
                document.body.classList.toggle('na-vitrine', r.top <= 60 && r.bottom > 60);
                faixa.u.uRect.value.set(r.left, r.top, r.width, r.height);
                const alvoA = vis ? gsap.utils.clamp(0, 1, Math.min(r.bottom, innerHeight - r.top) / (innerHeight * 0.5)) : 0;
                faixa.u.uAlpha.value += (alvoA - faixa.u.uAlpha.value) * 0.2;
                faixa.u.uHover.value += ((hover ? 1 : 0) - faixa.u.uHover.value) * 0.15;
            }
            desenhar(vel * 2);
        };
        gsap.ticker.add(tick);
        // gravação quadro a quadro (?capture): o ticker dorme, então o passo do Órbita chama este quadro
        (window.__quadros ||= []).push(tick);
        trocar(0);
        desenhar(0);

        // com WebGL: a faixa entra no renderer do globo
        Promise.resolve(orbita).then((site) => {
            if (!site || !site.palco) return;
            faixa = new Faixa({
                paleta: ORBITA.paleta, celular: matchMedia('(max-width: 767px)').matches,
                itens: dados.map((d) => ({
                    nome: d.dataset.nome, num: d.dataset.num, tipo: `${d.dataset.tipo} · ${d.dataset.ano}`,
                    imagem: d.hasAttribute('data-externo') ? d.querySelector('img').getAttribute('src') : null,
                    foto: d.hasAttribute('data-externo') ? null : d.querySelector('img').src
                }))
            });
            site.palco.camadas.push(faixa);
            secao.classList.add('vitrine--gl');
            ativo = -1;
            desenhar(0);
        });
        return () => { gsap.ticker.remove(tick); st.kill(); secao.classList.remove('is-fixa'); secao.style.height = ''; };
    });
}
