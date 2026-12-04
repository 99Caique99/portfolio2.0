/* Protótipo do hero com painel de debug (lil-gui só aqui). */
import GUI from 'lil-gui';
import { HERO } from '../js/config.js';
import { montarHero } from '../js/hero/hero.js';

const q = new URLSearchParams(location.search);
const reduzido = q.has('reduzido') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const painel = document.querySelector('[data-debug]');

const params = {};
if (q.has('blue')) params.metodo = 'blue';
if (q.has('semAdaptar') || q.has('captura')) params.semAdaptar = true;

let info = {};
const mostrar = () => {
    if (!painel) return;
    const fonte = (info.fonteFoto || '').includes('placeholder') ? 'PROVISÓRIA (busto de teste)'
        : (info.fonteFoto || '').includes('i.ibb.co') ? 'i.ibb.co (CORS ok)'
        : (info.fonteFoto || '').includes('/assets/') ? 'cópia local' : info.fonteFoto;
    painel.textContent = [
        `foto: ${fonte}`,
        `cors: ${(info.cors || []).map((c) => (c.cors ? 'ok ' : 'x ') + c.src.split('/').pop()).join(' · ')}`,
        `recorte: ${info.recorte ? info.recorte.semitransparentes + ' px semitransparentes na borda' : '-'}`,
        `grade: ${info.grade || '-'} (${info.breakpoint || '-'})`,
        `partículas: ${(info.particulas || 0).toLocaleString('pt-BR')} · geração ${info.msGeracao ?? '-'} ms`,
        `fps: ${fpsAtual} ${info.qualidade ? '· qualidade ' + info.qualidade : ''}`
    ].join('\n');
};

let fpsAtual = '-';
{
    let n = 0, t0 = performance.now();
    const medir = (t) => {
        n++;
        if (t - t0 > 500) { fpsAtual = Math.round(n * 1000 / (t - t0)); n = 0; t0 = t; mostrar(); }
        requestAnimationFrame(medir);
    };
    requestAnimationFrame(medir);
}

const cena = await montarHero({
    config: HERO, reduzido, params,
    onInfo: (i) => { info = i; mostrar(); }
});
window.__hero = cena;

/* Foto do computador: enquanto a cópia local não existe, dá para testar com a foto real
   escolhendo o eusembgnew.png aqui (nada é enviado para lugar nenhum). */
function carregarDoComputador() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/webp,image/jpeg';
    input.addEventListener('change', () => {
        const arquivo = input.files && input.files[0];
        if (!arquivo || !cena) return;
        const img = new Image();
        img.onload = () => {
            cena.trocarFoto(img, arquivo.name);
            document.querySelector('[data-foto-botao]')?.remove();
        };
        img.src = URL.createObjectURL(arquivo);
    });
    input.click();
}
if (cena && (info.fonteFoto || '').includes('placeholder')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'foto-botao';
    b.dataset.fotoBotao = '';
    b.textContent = 'Usar minha foto (eusembgnew.png)';
    b.addEventListener('click', carregarDoComputador);
    document.body.appendChild(b);
}

if (cena && q.get('gui') !== '0') {
    const p = cena.p;
    const gui = new GUI({ title: 'Hero · debug' });
    const pts = gui.addFolder('Pontos');
    pts.add(p, 'densidade', 0.4, 1.6, 0.05).name('densidade').onFinishChange(() => cena.reconstruir());
    pts.add(p, 'metodo', { 'Bayer 8×8': 'bayer', 'Blue noise': 'blue' }).name('dithering').onChange(() => cena.reconstruir());
    pts.add({ get v() { return p.tamanhoPonto ?? (cena.mobile ? 1.5 : 1.8); }, set v(x) { p.tamanhoPonto = x; } }, 'v', 0.8, 3, 0.05).name('tamanho do ponto');
    pts.add(p, 'gama', 0.5, 1.4, 0.01).name('gama').onFinishChange(() => cena.reconstruir());
    pts.add(p, 'baixo', 0, 0.4, 0.01).name('preto em').onFinishChange(() => cena.reconstruir());
    pts.add(p, 'alto', 0.5, 1, 0.01).name('branco em').onFinishChange(() => cena.reconstruir());
    pts.add(p, 'erosao', 0, 3, 1).name('erosão do recorte').onFinishChange(() => cena.reconstruir());
    pts.add(p, 'aditivo').name('blending aditivo');

    const len = gui.addFolder('Lente');
    len.add({ get v() { return cena.raio(); }, set v(x) { p.raioLente = x; } }, 'v', 60, 260, 1).name('raio (px)');
    len.add({ get v() { return p.ampliacao ?? (cena.mobile ? 1.6 : 2.0); }, set v(x) { p.ampliacao = x; } }, 'v', 1, 3, 0.05).name('ampliação');
    len.add(p, 'barril', 0, 2, 0.05).name('barril');
    len.add(p, 'aberracao', 0, 0.08, 0.001).name('aberração');
    len.add(p, 'iridescencia', 0, 2, 0.05).name('franja iridescente');
    len.add(p, 'espessuraGrade', 0.5, 3, 0.1).name('espessura da grade');
    len.add(p, 'intensidadeGrade', 0, 1, 0.05).name('intensidade da grade');
    len.add(p, 'halo', 0, 2, 0.05).name('halo rosa');
    len.add(p, 'bojo', 0, 20, 0.5).name('bojo (px)');
    len.add(p, 'esticar').name('esticar ao mover');
    len.add(p, 'lenteColorida').name('lente colorida').onChange((v) => cena.usarLenteColorida(v));

    const cen = gui.addFolder('Cena');
    cen.add({ carregar: carregarDoComputador }, 'carregar').name('carregar foto do computador');
    const ctrl = { dissolucao: 0, rever: () => cena.intro?.restart() };
    cen.add(ctrl, 'dissolucao', 0, 1, 0.01).name('dissolução (manual)').onChange((v) => {
        cena.saida?.scrollTrigger?.disable(false);
        cena.estado.progresso = v;
        cena.estado.alfaLente = 1 - Math.min(Math.max((v - 0.25) / 0.3, 0), 1);
    });
    cen.add(ctrl, 'rever').name('rever entrada');
    cen.add(p, 'parallax', 0, 1, 0.05).name('parallax da foto');
    if (window.innerWidth < 768) gui.close();
}
