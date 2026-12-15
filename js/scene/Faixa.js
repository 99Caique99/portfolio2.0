/* ==========================================================================
   Faixa: a tira de projetos da vitrine, em WebGL, desenhada pelo mesmo
   renderer do globo (uma camada a mais no Palco). Um quad em tela cheia; o
   shader recorta o retângulo do palco da vitrine e a ampulheta.
   ========================================================================== */
import * as THREE from 'three';
import vert from '../../shaders/faixa/faixa.vert.glsl?raw';
import frag from '../../shaders/faixa/faixa.frag.glsl?raw';

const MAX = 4;

/* capa desenhada quando a captura não carrega (ou é a carta surpresa) */
function capa({ nome, num, tipo, foto, paleta }) {
    const c = document.createElement('canvas');
    c.width = 1440; c.height = 900;
    const g = c.getContext('2d');
    const fundo = g.createLinearGradient(0, 0, 1440, 900);
    fundo.addColorStop(0, '#1b2030'); fundo.addColorStop(1, paleta.grafite);
    g.fillStyle = fundo; g.fillRect(0, 0, 1440, 900);
    const brilho = g.createRadialGradient(1150, 120, 0, 1150, 120, 900);
    brilho.addColorStop(0, 'rgba(61,123,255,.55)'); brilho.addColorStop(1, 'rgba(61,123,255,0)');
    g.fillStyle = brilho; g.fillRect(0, 0, 1440, 900);
    if (foto) {
        const h = 860, w = h * foto.naturalWidth / foto.naturalHeight;
        g.drawImage(foto, 1440 - w - 60, 900 - h, w, h);
    }
    g.fillStyle = paleta.papel;
    g.font = '600 120px Figtree, system-ui, sans-serif';
    const palavras = nome.split(' ');
    let linha = '', y = 640;
    const linhas = [];
    for (const p of palavras) {
        const t = linha ? linha + ' ' + p : p;
        if (g.measureText(t).width > (foto ? 760 : 1200) && linha) { linhas.push(linha); linha = p; } else linha = t;
    }
    linhas.push(linha);
    // texto no meio da altura: o recorte em ampulheta come o topo e a base
    y = 470 - (linhas.length - 1) * 59 + 40;
    for (const l of linhas) { g.fillText(l, 86, y); y += 118; }
    g.fillStyle = paleta.latao;
    g.font = '500 32px "Geist Mono", ui-monospace, monospace';
    g.fillText(num, 90, 470 - (linhas.length - 1) * 59 - 70);
    g.fillStyle = paleta.nevoa;
    g.font = '400 30px "Geist Mono", ui-monospace, monospace';
    g.fillText(tipo, 90, y - 50);
    return c;
}

export class Faixa {
    constructor({ itens, paleta, celular }) {
        this.itens = itens;   // [{ nome, num, tipo, imagem, foto? }]
        this.paleta = paleta;
        const cor = (h) => new THREE.Color(h);
        this.u = {
            uTex0: { value: null }, uTex1: { value: null }, uTex2: { value: null }, uTex3: { value: null },
            uAspecto: { value: new THREE.Vector4(1.6, 1.6, 1.6, 1.6) },
            uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
            uView: { value: new THREE.Vector2(1, 1) },
            uDpr: { value: 1 }, uPos: { value: 0 }, uVel: { value: 0 }, uN: { value: itens.length },
            uAlpha: { value: 0 }, uHover: { value: 0 }, uTime: { value: 0 },
            uFundo: { value: cor(paleta.noite) }, uCel: { value: celular ? 1 : 0 }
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
        t.colorSpace = THREE.SRGBColorSpace;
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
            const desenharCapa = (foto) => this._usar(i, capa({ ...it, foto, paleta: this.paleta }));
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
        const h0 = cel ? 0.13 : 0.16;
        const t = Math.min(1, Math.pow(Math.abs(px) / (cel ? 0.55 : 1.0), 1.5));
        const h = h0 + (0.66 - h0) * (t * t * (3 - 2 * t));
        if (Math.abs(py + px * 0.08) > h) return null;
        const s = px * (1 + 0.55 * px * px);
        const largura = cel ? 0.62 : 0.95;
        const u = s / largura + this.u.uPos.value + 0.5;
        const n = this.u.uN.value;
        return { indice: ((Math.floor(u) % n) + n) % n, centro: Math.abs(px) < largura * 0.5 };
    }
}
