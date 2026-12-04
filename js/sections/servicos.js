/* ==========================================================================
   Serviços: carrossel, abas com progresso, briefing (sessionStorage) e estimador
   ========================================================================== */
import { SERVICOS } from '../config.js';

const CHAVE = 'briefing-caique';
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const SETA = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 12L12 4M5.5 4H12v6.5"/></svg>';
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function lerBriefing() {
    try { return JSON.parse(sessionStorage.getItem(CHAVE) || '[]'); } catch { return []; }
}
function salvar(ids) {
    try { sessionStorage.setItem(CHAVE, JSON.stringify(ids)); } catch { /* modo privado */ }
}

export function resumoBriefing(ids = lerBriefing()) {
    const itens = SERVICOS.filter((s) => ids.includes(s.id));
    if (!itens.length) return null;
    const todosComPreco = itens.every((s) => typeof s.aPartirDe === 'number');
    const total = todosComPreco ? itens.reduce((a, s) => a + s.aPartirDe, 0) : null;
    return { itens, total };
}

export function initServicos({ reduzido }) {
    const carrossel = document.querySelector('[data-carrossel]');
    const abas = document.querySelector('[data-abas]');
    if (!carrossel) return;

    carrossel.innerHTML = SERVICOS.map((s) => `
        <article class="cartao" data-servico="${esc(s.id)}" id="servico-${esc(s.id)}" aria-labelledby="servico-${esc(s.id)}-titulo">
            <span class="cartao__num" aria-hidden="true">${esc(s.numero)}</span>
            <div class="mock-nav" aria-hidden="true">
                <div class="mock-nav__janela" data-inclina>
                    <div class="mock-nav__barra"><i></i><i></i><i></i></div>
                    <img src="${esc(s.captura)}" alt="" width="1440" height="900" loading="lazy" decoding="async">
                </div>
            </div>
            <p class="cartao__categoria">${esc(s.categoria)}</p>
            <h3 class="cartao__titulo" id="servico-${esc(s.id)}-titulo">${esc(s.titulo)}</h3>
            <p class="cartao__desc">${esc(s.descricao)}</p>
            <p class="cartao__preco">${typeof s.aPartirDe === 'number'
                ? `a partir de <strong>${moeda.format(s.aPartirDe)}</strong>`
                : '<strong>Sob consulta</strong>'}${s.prazo ? ` · ${esc(s.prazo)}` : ''}</p>
            <div class="cartao__acoes">
                <button class="botao botao--escuro" type="button" aria-pressed="false" data-adicionar="${esc(s.id)}">
                    <span class="botao__texto" data-rotulo>+ Adicionar ao briefing</span>
                </button>
                <a class="botao botao--claro" href="#contato" data-saiba="${esc(s.id)}">
                    <span class="botao__texto">Saiba mais</span><span class="botao__seta" aria-hidden="true">${SETA}</span>
                </a>
            </div>
        </article>`).join('');

    abas.innerHTML = SERVICOS.map((s, i) => `<button class="aba" type="button" role="tab" aria-selected="${i === 0}" aria-controls="servico-${esc(s.id)}" data-aba="${i}">${esc(s.titulo)}</button>`).join('');

    const cartoes = [...carrossel.querySelectorAll('.cartao')];
    const botoesAba = [...abas.querySelectorAll('.aba')];

    /* abas: a linha enche conforme o cartão fica ativo */
    const atualizarAbas = () => {
        const larg = cartoes[0].offsetWidth + 16;
        const pos = carrossel.scrollLeft / larg;
        botoesAba.forEach((b, i) => {
            const p = Math.max(0, Math.min(1, 1 - Math.abs(pos - i)));
            b.style.setProperty('--p', p.toFixed(3));
            b.setAttribute('aria-selected', String(Math.round(pos) === i));
        });
    };
    carrossel.addEventListener('scroll', () => requestAnimationFrame(atualizarAbas), { passive: true });
    atualizarAbas();
    botoesAba.forEach((b, i) => b.addEventListener('click', () => {
        carrossel.scrollTo({ left: cartoes[i].offsetLeft - carrossel.offsetLeft - parseFloat(getComputedStyle(carrossel).paddingLeft), behavior: reduzido ? 'auto' : 'smooth' });
    }));

    /* arrasto com mouse (quando o carrossel rola, abaixo de 1024 px) com inércia */
    let arr = null;
    carrossel.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || carrossel.scrollWidth <= carrossel.clientWidth || e.target.closest('a, button')) return;
        arr = { x: e.clientX, sl: carrossel.scrollLeft, v: 0, t: performance.now(), ult: e.clientX };
        carrossel.classList.add('is-arrastando');
        carrossel.setPointerCapture(e.pointerId);
    });
    carrossel.addEventListener('pointermove', (e) => {
        if (!arr) return;
        const agora = performance.now();
        arr.v = (e.clientX - arr.ult) / Math.max(agora - arr.t, 1);
        arr.ult = e.clientX; arr.t = agora;
        carrossel.scrollLeft = arr.sl - (e.clientX - arr.x);
    });
    const soltar = () => {
        if (!arr) return;
        let v = arr.v * 16;
        arr = null;
        const passo = () => {
            if (Math.abs(v) < 0.5) { carrossel.classList.remove('is-arrastando'); return; }
            carrossel.scrollLeft -= v; v *= 0.92;
            requestAnimationFrame(passo);
        };
        requestAnimationFrame(passo);
    };
    carrossel.addEventListener('pointerup', soltar);
    carrossel.addEventListener('pointercancel', soltar);

    /* mockup inclina com o cursor (±6°) */
    if (!reduzido) {
        carrossel.querySelectorAll('.cartao').forEach((c) => {
            const jan = c.querySelector('[data-inclina]');
            c.addEventListener('pointermove', (e) => {
                if (e.pointerType !== 'mouse') return;
                const r = c.getBoundingClientRect();
                const nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
                jan.style.setProperty('--ry', (nx * 12).toFixed(2) + 'deg');
                jan.style.setProperty('--rx', (-ny * 12).toFixed(2) + 'deg');
            });
            c.addEventListener('pointerleave', () => { jan.style.removeProperty('--rx'); jan.style.removeProperty('--ry'); });
        });
    }

    /* briefing */
    const estimador = document.querySelector('[data-estimador]');
    const texto = document.querySelector('[data-estimador-texto]');
    const resumoForm = document.querySelector('[data-briefing-resumo]');

    const render = () => {
        const ids = lerBriefing();
        carrossel.querySelectorAll('[data-adicionar]').forEach((b) => {
            const sim = ids.includes(b.dataset.adicionar);
            b.setAttribute('aria-pressed', String(sim));
            b.querySelector('[data-rotulo]').textContent = sim ? '✓ No briefing' : '+ Adicionar ao briefing';
        });
        const r = resumoBriefing(ids);
        estimador.hidden = !r;
        if (r) {
            const n = r.itens.length;
            texto.innerHTML = `Seu briefing: <strong>${n} ${n === 1 ? 'serviço' : 'serviços'}</strong> · ${r.total != null ? moeda.format(r.total) : 'Sob consulta'}`;
        }
        if (resumoForm) {
            resumoForm.hidden = !r;
            if (r) {
                resumoForm.innerHTML = `Seu briefing: <strong>${r.itens.map((s) => esc(s.titulo)).join(', ')}</strong>${r.total != null ? ` · a partir de ${moeda.format(r.total)}` : ''}. Comente os detalhes quando eu entrar em contato. <button type="button" data-limpar>Limpar</button>`;
                resumoForm.querySelector('[data-limpar]').addEventListener('click', () => { salvar([]); render(); });
            }
        }
    };
    carrossel.addEventListener('click', (e) => {
        const b = e.target.closest('[data-adicionar]');
        if (b) {
            const ids = lerBriefing();
            const id = b.dataset.adicionar;
            salvar(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
            render();
        }
        const s = e.target.closest('[data-saiba]');
        if (s) {
            const ids = lerBriefing();
            if (!ids.includes(s.dataset.saiba)) salvar([...ids, s.dataset.saiba]);
            render();
        }
    });
    // o estimador some enquanto o contato está na tela
    const contato = document.querySelector('#contato');
    if (contato && 'IntersectionObserver' in window) {
        new IntersectionObserver(([e]) => estimador.classList.toggle('is-escondido', e.isIntersecting), { threshold: 0.15 }).observe(contato);
    }
    render();
}
