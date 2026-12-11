/* ==========================================================================
   Boot do site-história.
   - Liga a cena 3D (foto vira poeira, boneco se materializa e caminha).
   - Calcula o progresso da rolagem e entrega para a cena a cada quadro.
   - Capítulo atual, HUD, balão de fala, clique no boneco, serviços, relógio.
   ========================================================================== */
import { LINKS, SERVICOS, AVATAR, FALAS_CLIQUE } from './config.js';

const raiz = document.documentElement;
const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* ---------- Links das redes ---------- */
$$('[data-link]').forEach((link) => {
    const url = LINKS[link.dataset.link];
    if (!url) return;
    link.href = url;
    if (url !== '#') { link.target = '_blank'; link.rel = 'noopener'; }
});

/* ---------- Serviços (do config.js; nada de preço inventado) ---------- */
const listaServicos = $('[data-servicos]');
if (listaServicos) {
    listaServicos.innerHTML = SERVICOS.map((s) => `
        <li class="servico" data-revela>
            <p class="servico__meta"><span>${s.numero}</span><span>${s.categoria}</span></p>
            <h3 class="servico__titulo">${s.titulo}</h3>
            <p class="servico__texto">${s.descricao}</p>
            <p class="servico__preco">${s.aPartirDe ? `A partir de R$ ${s.aPartirDe.toLocaleString('pt-BR')}` : 'Sob consulta'}${s.prazo ? ` · ${s.prazo}` : ''}</p>
        </li>`).join('');
}

/* ---------- Relógio de Brasília ---------- */
const relogio = $('[data-relogio]');
function horas() {
    if (!relogio) return;
    relogio.textContent = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date());
}
horas();
setInterval(horas, 30000);

/* ---------- Revelar blocos ao entrar na tela ---------- */
const obsRevela = new IntersectionObserver((itens) => {
    itens.forEach((i) => { if (i.isIntersecting) { i.target.classList.add('visivel'); obsRevela.unobserve(i.target); } });
}, { rootMargin: '0px 0px -12% 0px' });
$$('[data-revela]').forEach((el) => obsRevela.observe(el));

/* ---------- Estado da rolagem ---------- */
const hero = $('[data-hero]');
const capitulos = $$('[data-capitulo]');
const fim = $('[data-fim]');
const hud = { raiz: $('[data-hud]'), num: $('[data-hud-num]'), nome: $('[data-hud-nome]'), barra: $('[data-hud-barra]'), passos: $('[data-hud-passos]') };
const fala = $('[data-fala]');
const falaTexto = $('[data-fala-texto]');
const heroIntro = $('[data-hero-intro]');
const heroDepois = $('[data-hero-depois]');

let alvoScroll = window.scrollY;
let scrollSuave = window.scrollY;
const ponteiro = { x: 0, y: 0, px: -1, py: -1 };
let falaForcada = null;
let falaForcadaAte = 0;
let falaAtual = '';

window.addEventListener('scroll', () => { alvoScroll = window.scrollY; }, { passive: true });
window.addEventListener('pointermove', (e) => {
    ponteiro.x = (e.clientX / window.innerWidth) * 2 - 1;
    ponteiro.y = (e.clientY / window.innerHeight) * 2 - 1;
    ponteiro.px = e.clientX;
    ponteiro.py = e.clientY;
}, { passive: true });

/* Passar o mouse num projeto: o boneco comenta */
$$('[data-fala-parada]').forEach((el) => {
    el.addEventListener('pointerenter', () => { falaForcada = el.dataset.falaParada; falaForcadaAte = Infinity; });
    el.addEventListener('pointerleave', () => { falaForcadaAte = performance.now() + 900; });
});

function medidas() {
    const inicioHero = hero.offsetTop;
    const curso = Math.max(1, hero.offsetHeight - window.innerHeight);
    return { inicioHero, curso, fimHero: inicioHero + curso };
}
let m = medidas();

function capituloAtual() {
    const meio = window.innerHeight * 0.55;
    let atual = null;
    for (const c of capitulos) {
        const r = c.getBoundingClientRect();
        if (r.top < meio) atual = c;
    }
    return atual;
}

function mostrarFala(texto) {
    if (!fala) return;
    if (texto !== falaAtual) {
        falaAtual = texto;
        fala.classList.remove('fala--troca');
        void fala.offsetWidth;
        fala.classList.add('fala--troca');
        falaTexto.textContent = texto;
    }
}

/* ---------- Cena 3D ---------- */
let cena = null;
async function iniciar3D() {
    const canvas = $('[data-palco]');
    try {
        const teste = document.createElement('canvas');
        if (!(teste.getContext('webgl2') || teste.getContext('webgl'))) throw new Error('sem WebGL');
        const { Cena } = await import('./avatar/Cena.js');
        cena = new Cena(canvas, {
            foto: $('[data-hero-foto]'),
            linha: $('[data-scan]'),
            reduzido,
            modelo: AVATAR.modelo
        });
        raiz.classList.add('com-3d');
    } catch (e) {
        console.warn('[3d] desligado:', e);
        raiz.classList.add('sem-3d');
        return;
    }

    window.addEventListener('resize', () => { cena.redimensionar(); m = medidas(); });

    // clique no boneco: pulinho, aceno e uma fala
    document.addEventListener('click', (e) => {
        const c = cena.info.caixa;
        if (!c || e.target.closest('a, button, input, label, form')) return;
        if (e.clientX > c.x1 && e.clientX < c.x2 && e.clientY > c.y1 && e.clientY < c.y2) {
            cena.cutucar();
            falaForcada = FALAS_CLIQUE[Math.floor(Math.random() * FALAS_CLIQUE.length)];
            falaForcadaAte = performance.now() + 2200;
        }
    });

    let antes = performance.now();
    function quadro(agora) {
        const dt = (agora - antes) / 1000;
        antes = agora;
        scrollSuave = reduzido ? alvoScroll : scrollSuave + (alvoScroll - scrollSuave) * Math.min(1, dt * 9);
        if (Math.abs(alvoScroll - scrollSuave) < 0.05) scrollSuave = alvoScroll;

        const heroP = Math.min(1, Math.max(0, (scrollSuave - m.inicioHero) / m.curso));
        let fimP = 0;
        let distancia = Math.max(0, scrollSuave - m.fimHero);
        if (fim) {
            const r = fim.getBoundingClientRect();
            fimP = Math.min(1, Math.max(0, 1 - (r.top - window.innerHeight * 0.15) / (window.innerHeight * 0.4)));
            const limite = fim.offsetTop - m.fimHero;
            distancia = Math.min(distancia, Math.max(0, limite));
        }

        cena.quadro(dt, { heroP, distancia, fimP, ponteiro });
        const info = cena.info;

        // textos do hero
        heroIntro.style.opacity = String(Math.max(0, 1 - heroP * 3.2));
        heroIntro.style.transform = `translate3d(0, ${(-heroP * 60).toFixed(1)}px, 0)`;
        const depois = Math.max(0, Math.min(1, (heroP - 0.62) * 4)) * Math.max(0, 1 - (scrollSuave - m.fimHero) / 300);
        heroDepois.style.opacity = String(depois);
        heroDepois.classList.toggle('ativo', depois > 0.5);
        raiz.style.setProperty('--hero-p', heroP.toFixed(3));

        // capítulo, HUD e fala
        const cap = capituloAtual();
        const depoisHero = heroP >= 0.98;
        raiz.classList.toggle('caminhando', depoisHero);
        if (hud.raiz) {
            hud.num.textContent = cap ? cap.dataset.capitulo : '00';
            hud.nome.textContent = cap ? cap.dataset.nome : 'Prólogo';
            const total = document.documentElement.scrollHeight - window.innerHeight;
            hud.barra.style.transform = `scaleX(${Math.min(1, scrollSuave / Math.max(1, total)).toFixed(4)})`;
            hud.passos.textContent = String(info.passos).padStart(4, '0');
        }
        $$('.nav__caps a').forEach((a) => a.classList.toggle('ativo', cap && a.getAttribute('href') === `#${cap.id}`));

        let texto = heroP > 0.7 && !cap ? 'E aí! Bora?' : (cap ? cap.dataset.falaCap : '');
        if (falaForcada && performance.now() < falaForcadaAte) texto = falaForcada;
        const mostrar = heroP > 0.7 && texto;
        if (fala) {
            fala.classList.toggle('visivel', !!mostrar);
            if (mostrar) {
                mostrarFala(texto);
                fala.style.transform = `translate3d(${info.cabeca.x.toFixed(1)}px, ${info.cabeca.y.toFixed(1)}px, 0)`;
            }
        }

        // cursor de "clique em mim" sobre o boneco
        const c = info.caixa;
        const sobre = c && ponteiro.px > c.x1 && ponteiro.px < c.x2 && ponteiro.py > c.y1 && ponteiro.py < c.y2;
        raiz.classList.toggle('sobre-boneco', !!sobre);

        requestAnimationFrame(quadro);
    }
    requestAnimationFrame(quadro);
}

if (document.readyState === 'complete') iniciar3D();
else window.addEventListener('load', iniciar3D, { once: true });
