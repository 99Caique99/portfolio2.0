/* ==========================================================================
   Pré-processamento da foto (CPU, uma vez por breakpoint)
   - carrega a foto com CORS (URL oficial -> cópia local -> provisória)
   - amostra numa grade e aplica dithering ordenado (Bayer 8x8) ou blue noise
   - gera os atributos dos pontos em Float32Array
   - prepara a textura da lente (P&B "mármore" com nitidez, ou colorida)
   ========================================================================== */

export const GRADES = {
    celular: 150,   // < 768 px
    tablet: 220,    // 768–1279 px
    desktop: 300    // >= 1280 px
};

export function breakpointAtual(largura = window.innerWidth) {
    if (largura < 768) return 'celular';
    if (largura < 1280) return 'tablet';
    return 'desktop';
}

/* ---------- Carregamento com CORS ---------- */
function carregar(src) {
    return new Promise((ok, falha) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.decoding = 'async';
        img.onload = () => ok(img);
        img.onerror = () => falha(new Error('falhou: ' + src));
        img.src = src;
    });
}

/* Tenta cada fonte em ordem e confirma que o canvas não fica "tainted"
   (getImageData dispara erro se o servidor não mandou CORS). */
export async function carregarFoto(fontes) {
    const relatorio = [];
    for (const src of fontes.filter(Boolean)) {
        try {
            const img = await carregar(src);
            const c = document.createElement('canvas');
            c.width = c.height = 2;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, 2, 2);
            ctx.getImageData(0, 0, 1, 1);
            relatorio.push({ src, cors: true });
            return { img, src, relatorio };
        } catch (e) {
            relatorio.push({ src, cors: false, erro: e.message });
        }
    }
    throw Object.assign(new Error('nenhuma fonte da foto carregou com CORS'), { relatorio });
}

/* ---------- Matrizes de limiar ---------- */
const BAYER8 = (() => {
    // construção recursiva: B(2n) = [[4B, 4B+2], [4B+3, 4B+1]]
    let b = [[0]];
    while (b.length < 8) {
        const n = b.length, nb = [];
        for (let y = 0; y < n * 2; y++) {
            nb.push([]);
            for (let x = 0; x < n * 2; x++) {
                const v = b[y % n][x % n] * 4;
                const q = (y < n ? 0 : 2) + (x < n ? 0 : 1);
                nb[y].push(v + [0, 2, 3, 1][q]);
            }
        }
        b = nb;
    }
    return Float32Array.from(b.flat(), (v) => (v + 0.5) / 64);
})();

let blueCache = null;
/* Blue noise 64x64 pelo método void-and-cluster (Ulichney), gerado uma vez (~100 ms). */
function blueNoise(N = 64) {
    if (blueCache) return blueCache;
    const n = N * N;
    const sigma = 1.9, R = 7;
    const ker = [];
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        ker.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma))]);
    }
    const energia = new Float32Array(n);
    const bits = new Uint8Array(n);
    const aplicar = (i, s) => {
        const x = i % N, y = (i / N) | 0;
        for (const [dx, dy, w] of ker) {
            energia[((y + dy + N) % N) * N + ((x + dx + N) % N)] += w * s;
        }
    };
    // semente aleatória determinística (10 %)
    let seed = 1234567;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const inicial = Math.round(n * 0.1);
    for (let k = 0; k < inicial;) {
        const i = (rnd() * n) | 0;
        if (!bits[i]) { bits[i] = 1; aplicar(i, 1); k++; }
    }
    const maiorCluster = () => { let m = -1, k = 0; for (let i = 0; i < n; i++) if (bits[i] && energia[i] > m) { m = energia[i]; k = i; } return k; };
    const maiorVazio = () => { let m = Infinity, k = 0; for (let i = 0; i < n; i++) if (!bits[i] && energia[i] < m) { m = energia[i]; k = i; } return k; };
    // relaxa o padrão inicial
    for (;;) {
        const c = maiorCluster(); bits[c] = 0; aplicar(c, -1);
        const v = maiorVazio();
        if (v === c) { bits[c] = 1; aplicar(c, 1); break; }
        bits[v] = 1; aplicar(v, 1);
    }
    const rank = new Float32Array(n);
    const proto = bits.slice(), protoE = energia.slice();
    let ones = inicial;
    // fase 1: remove pontos do padrão inicial
    for (let r = ones - 1; r >= 0; r--) { const c = maiorCluster(); bits[c] = 0; aplicar(c, -1); rank[c] = r; }
    bits.set(proto); energia.set(protoE);
    // fase 2 e 3: preenche os vazios
    for (let r = ones; r < n; r++) { const v = maiorVazio(); bits[v] = 1; aplicar(v, 1); rank[v] = r; }
    for (let i = 0; i < n; i++) rank[i] = (rank[i] + 0.5) / n;
    blueCache = { m: rank, N };
    return blueCache;
}

/* sRGB -> linear */
const LIN = new Float32Array(256).map((_, i) => {
    const c = i / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
});
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

/* ---------- Geração dos pontos ---------- */
/**
 * @param img        imagem carregada (com CORS)
 * @param opcoes     { colunas, metodo: 'bayer'|'blue', gama, baixo, alto, erosao, limiarAlfa, niveis }
 * @returns { home, lum, rand, count, colunas, linhas }
 */
export function gerarPontos(img, opcoes = {}) {
    const {
        colunas = 300,
        metodo = 'bayer',
        gama = 0.85,
        baixo = 0.08,
        alto = 0.92,
        erosao = 1,
        limiarAlfa = 0.5,
        niveis = [0.02, 0.98]
    } = opcoes;
    const linhas = Math.round(colunas * img.naturalHeight / img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = colunas; c.height = linhas;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, colunas, linhas);
    const px = ctx.getImageData(0, 0, colunas, linhas).data;

    // alfa com erosão (min em vizinhança) para tirar halo do recorte
    let alfa = new Float32Array(colunas * linhas);
    for (let i = 0; i < alfa.length; i++) alfa[i] = px[i * 4 + 3] / 255;
    for (let e = 0; e < erosao; e++) {
        const out = new Float32Array(alfa.length);
        for (let y = 0; y < linhas; y++) for (let x = 0; x < colunas; x++) {
            let m = alfa[y * colunas + x];
            if (x > 0) m = Math.min(m, alfa[y * colunas + x - 1]);
            if (x < colunas - 1) m = Math.min(m, alfa[y * colunas + x + 1]);
            if (y > 0) m = Math.min(m, alfa[(y - 1) * colunas + x]);
            if (y < linhas - 1) m = Math.min(m, alfa[(y + 1) * colunas + x]);
            out[y * colunas + x] = m;
        }
        alfa = out;
    }

    // luminância perceptual (sRGB) com níveis automáticos dentro do recorte:
    // assim uma foto escura de pele vira "mármore" com a mesma densidade de pontos
    // da estátua do askane. (A luminância linear do prompt deixava o rosto quase vazio.)
    const n = colunas * linhas;
    const luma = new Float32Array(n);
    const hist = new Uint32Array(256);
    let dentro = 0;
    for (let i = 0; i < n; i++) {
        const v = 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2];
        luma[i] = v / 255;
        if (alfa[i] >= limiarAlfa) { hist[v | 0]++; dentro++; }
    }
    const percentil = (q) => { let acc = 0; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= dentro * q) return i / 255; } return 1; };
    const lo = percentil(niveis[0]), hi = Math.max(percentil(niveis[1]), lo + 0.05);

    const bn = metodo === 'blue' ? blueNoise() : null;
    const home = [], lum = [], rand = [];
    for (let y = 0; y < linhas; y++) {
        for (let x = 0; x < colunas; x++) {
            const i = y * colunas + x;
            if (alfa[i] < limiarAlfa) continue;
            let L = Math.min(Math.max((luma[i] - lo) / (hi - lo), 0), 1);
            L = smooth(baixo, alto, Math.pow(L, gama));
            const limiar = bn ? bn.m[(y % bn.N) * bn.N + (x % bn.N)] : BAYER8[(y & 7) * 8 + (x & 7)];
            if (L <= limiar) continue;
            home.push((x + 0.5) / colunas, (y + 0.5) / linhas);
            lum.push(L);
            rand.push(Math.random(), Math.random(), Math.random(), Math.random());
        }
    }
    return {
        home: new Float32Array(home),
        lum: new Float32Array(lum),
        rand: new Float32Array(rand),
        count: lum.length,
        colunas,
        linhas
    };
}

/* Mede se o recorte tem halo: fração de pixels semitransparentes na borda. */
export function avaliarRecorte(img) {
    const w = Math.min(600, img.naturalWidth);
    const h = Math.round(w * img.naturalHeight / img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    let borda = 0, semi = 0, claroNaBorda = 0;
    for (let i = 0; i < w * h; i++) {
        const a = d[i * 4 + 3];
        if (a > 0 && a < 255) {
            borda++;
            if (a > 25 && a < 230) semi++;
            if (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] > 600) claroNaBorda++;
        }
    }
    return {
        pixelsDeBorda: borda,
        semitransparentes: semi,
        clarosNaBorda: claroNaBorda,
        temAlfa: borda > 0 || d[3] < 255,
        sugestaoErosao: claroNaBorda > borda * 0.3 ? 2 : 1
    };
}

/* ---------- Textura da lente ---------- */
/* P&B com contraste alto e nitidez (unsharp 3x3), feito uma vez na CPU.
   Mais simples que um FBO e o custo é único (~20 ms em 1024 px). */
export function texturaDaLente(img, { colorida = false, altura = 1280 } = {}) {
    const h = Math.min(altura, img.naturalHeight);
    const w = Math.round(h * img.naturalWidth / img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    if (colorida) {
        // a foto veio com luz vermelha do fundo: tira um pouco da dominante e da saturação
        const dados = ctx.getImageData(0, 0, w, h), d = dados.data;
        for (let i = 0; i < d.length; i += 4) {
            const r = d[i] * 0.93, g = d[i + 1], b = d[i + 2] * 1.04;
            const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            d[i] = Math.min(255, l + (r - l) * 0.78);
            d[i + 1] = Math.min(255, l + (g - l) * 0.78);
            d[i + 2] = Math.min(255, l + (b - l) * 0.78);
        }
        ctx.putImageData(dados, 0, 0);
        return c;
    }
    const dados = ctx.getImageData(0, 0, w, h);
    const d = dados.data;
    const g = new Float32Array(w * h);
    const hist = new Uint32Array(256);
    let dentro = 0;
    for (let i = 0; i < w * h; i++) {
        const l = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
        g[i] = l / 255;
        if (d[i * 4 + 3] > 127) { hist[l | 0]++; dentro++; }
    }
    const pc = (q) => { let acc = 0; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= dentro * q) return i / 255; } return 1; };
    const lo = pc(0.01), hi = Math.max(pc(0.99), lo + 0.05);
    for (let i = 0; i < w * h; i++) {
        const v = Math.min(Math.max((g[i] - lo) / (hi - lo), 0), 1);
        g[i] = v; // só níveis: tons fiéis à foto, sem curva de contraste extra
    }
    const s = 0.2; // nitidez leve, para não 'esculpir' a pele
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            const viz = (g[y * w + Math.max(x - 1, 0)] + g[y * w + Math.min(x + 1, w - 1)] +
                g[Math.max(y - 1, 0) * w + x] + g[Math.min(y + 1, h - 1) * w + x]) * 0.25;
            const v = Math.min(Math.max(g[i] + (g[i] - viz) * s * 4, 0), 1);
            // tom levemente quente de mármore
            d[i * 4] = v * 247; d[i * 4 + 1] = v * 243; d[i * 4 + 2] = v * 238;
        }
    }
    ctx.putImageData(dados, 0, 0);
    return c;
}
