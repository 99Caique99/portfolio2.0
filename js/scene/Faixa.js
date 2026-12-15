/* ==========================================================================
   Faixa: a tira de projetos da vitrine, em WebGL, desenhada pelo mesmo
   renderer do globo (uma camada a mais no Palco). Um quad em tela cheia; o
   shader recorta o retângulo do palco da vitrine e a ampulheta.
   ========================================================================== */
import * as THREE from 'three';
import vert from '../../shaders/faixa/faixa.vert.glsl?raw';
import frag from '../../shaders/faixa/faixa.frag.glsl?raw';

const MAX = 4;

/* capa desenhada enquanto a captura não carrega (ou para a carta surpresa):
   um cartaz simples na paleta, com o número e o nome grandes */
const FUNDOS = [['#3D7BFF', '#9CC2FF'], ['#15171D', '#2a3150'], ['#C8A46A', '#8a6a3c'], ['#0A0B0F', '#3D7BFF']];
function capa({ nome, num, tipo, foto, paleta, i }) {
    const c = document.createElement('canvas');
    c.width = 1440; c.height = 900;
    const g = c.getContext('2d');
    const [a, b] = FUNDOS[i % FUNDOS.length];
    const fundo = g.createLinearGradient(0, 0, 1440, 900);
    fundo.addColorStop(0, a); fundo.addColorStop(1, b);
    g.fillStyle = fundo; g.fillRect(0, 0, 1440, 900);
    // grade fina, como papel milimetrado
    g.strokeStyle = 'rgba(236,232,225,.08)'; g.lineWidth = 1;
    for (let x = 0; x <= 1440; x += 48) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, 900); g.stroke(); }
    for (let y = 0; y <= 900; y += 48) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(1440, y + .5); g.stroke(); }
    if (foto) {
        const h = 900, w = h * foto.naturalWidth / foto.naturalHeight;
        g.drawImage(foto, 1440 - w - 40, 900 - h + 40, w, h);
    }
    const claro = i % FUNDOS.length === 2;
    const texto = claro ? paleta.noite : paleta.papel;
    g.fillStyle = texto;
    g.font = '700 150px Figtree, system-ui, sans-serif';
    const linhas = [];
    let linha = '';
    for (const p of nome.split(' ')) {
        const t = linha ? linha + ' ' + p : p;
        if (g.measureText(t).width > (foto ? 720 : 1220) && linha) { linhas.push(linha); linha = p; } else linha = t;
    }
    linhas.push(linha);
    // no meio da altura: o recorte em ampulheta come o topo e a base
    let y = 450 - (linhas.length - 1) * 70 + 50;
    for (const l of linhas) { g.fillText(l, 100, y); y += 140; }
    g.font = '500 34px "Geist Mono", ui-monospace, monospace';
    g.fillText(num.toUpperCase(), 104, 450 - (linhas.length - 1) * 70 - 90);
    g.globalAlpha = 0.7;
    g.fillText(tipo.toUpperCase(), 104, y - 60);
    g.globalAlpha = 1;
    return c;
}

export class Faixa {
    constructor({ itens, paleta, celular }) {
        this.itens = itens;   // [{ nome, num, tipo, imagem, foto? }]
        this.paleta = paleta;
        // cores e texturas em sRGB cru: o shader escreve direto na tela, sem conversão
        const cor = (h) => { const c = new THREE.Color(); c.setStyle(h, THREE.LinearSRGBColorSpace); return new THREE.Vector3(c.r, c.g, c.b); };
        this.u = {
            uTex0: { value: null }, uTex1: { value: null }, uTex2: { value: null }, uTex3: { value: null },
            uAspecto: { value: new THREE.Vector4(1.6, 1.6, 1.6, 1.6) },
            uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
            uView: { value: new THREE.Vector2(1, 1) },
            uDpr: { value: 1 }, uPos: { value: 0 }, uVel: { value: 0 }, uN: { value: itens.length },
            uAlpha: { value: 0 }, uHover: { value: 0 }, uTime: { value: 0 },
            uFundo: { value: cor(paleta.papel) }, uCel: { value: celular ? 1 : 0 }
        };
        this.material = new THREE.ShaderMaterial({
            vertexShader: vert, fragmentShader: frag, uniforms: this.u,
            transparent: true, depthTest: false, depthWrite: false
        });
        this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
        this.mesh.frustumCulled = false;
        this.cena = new THREE.Scene();
        this.cena.add(this.mesh);
        this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.ativa = false;
        this._carregar();
    }

    _usar(i, fonte) {
        const t = fonte instanceof HTMLCanvasElement ? new THREE.CanvasTexture(fonte) : new THREE.Texture(fonte);
        t.colorSpace = THREE.NoColorSpace;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.anisotropy = 4;
        t.needsUpdate = true;
        this.u['uTex' + i].value = t;
        const w = fonte.naturalWidth || fonte.width, h = fonte.naturalHeight || fonte.height;
        this.u.uAspecto.value.setComponent(i, w / h);
    }

    _carregar() {
        this.itens.slice(0, MAX).forEach((it, i) => {
            // enquanto carrega (ou se falhar), a capa com o nome
            const desenharCapa = (foto) => this._usar(i, capa({ ...it, foto, paleta: this.paleta, i }));
            if (it.foto) {
                const f = new Image();
                f.onload = () => desenharCapa(f);
                f.onerror = () => desenharCapa(null);
                f.src = it.foto;
                desenharCapa(null);
                return;
            }
            desenharCapa(null);
            const img = new Image();
            img.crossOrigin = 'anonymous';   // textura WebGL precisa de CORS
            img.decoding = 'async';
            img.onload = () => this._usar(i, img);
            img.src = it.imagem;
        });
    }

    /* camada do Palco: chamada a cada quadro depois do globo */
    quadro(renderer, { W, H, dpr, tempo }) {
        if (!this.ativa || this.u.uAlpha.value <= 0.001) return;
        this.u.uView.value.set(W, H);
        this.u.uDpr.value = dpr;
        this.u.uTime.value = tempo;
        renderer.render(this.cena, this.cam);
    }

    /* mesmo mapeamento do shader: qual painel está sob o ponto (px CSS) */
    painelEm(x, y) {
        const r = this.u.uRect.value;
        const qx = (x - r.x) / r.z, qy = (y - r.y) / r.w;
        if (qx < 0 || qx > 1 || qy < 0 || qy > 1) return null;
        const px = (qx - 0.5) * r.z / r.w, py = 0.5 - qy - 0.02;
        const cel = this.u.uCel.value;
        const borda = (centro, h0) => {
            const t = Math.min(1, Math.pow(Math.abs(px - centro) / (cel ? 0.55 : 1.0), 1.35));
            return h0 + (0.72 - h0) * (t * t * (3 - 2 * t));
        };
        const yi = py + px * 0.08;
        if (yi > borda(0.1, cel ? 0.13 : 0.17) || -yi > borda(-0.15, cel ? 0.11 : 0.12)) return null;
        const s = px * (1 + 0.55 * px * px);
        const largura = cel ? 0.62 : 0.95;
        const u = s / largura + this.u.uPos.value + 0.5;
        const n = this.u.uN.value;
        return { indice: ((Math.floor(u) % n) + n) % n, centro: Math.abs(px) < largura * 0.5 };
    }
}
