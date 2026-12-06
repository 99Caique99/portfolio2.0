/* ==========================================================================
   Efeito "estalo": a foto vira poeira.
   Cada bloquinho de pixel da foto vira uma partícula com a cor original.
   Uma máscara de ruído decide quem se solta primeiro (da esquerda para a
   direita, de forma irregular). As partículas sobem e derivam com
   turbulência, ganham uma brasa laranja e somem. Tudo na GPU.
   As partículas ficam exatamente em cima do <img>, em pixels da tela.
   ========================================================================== */
import * as THREE from 'three';

export class Desintegracao {
    constructor(img, { mobile = false } = {}) {
        this.img = img;
        this.mobile = mobile;
        this.pronto = false;
        this.cena = new THREE.Scene();
        this.camera = new THREE.Camera(); // não usada: o shader já sai em clip space
    }

    async preparar() {
        const img = this.img;
        if (!img.complete || !img.naturalWidth) await img.decode().catch(() => {});
        const W = img.naturalWidth;
        const H = img.naturalHeight;
        if (!W) return false;
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        let dados;
        try {
            dados = g.getImageData(0, 0, W, H).data;
        } catch (e) {
            return false; // imagem de outro domínio sem CORS
        }

        const passo = this.mobile ? 4 : 3;
        const uv = [];
        const cor = [];
        const rnd = [];
        for (let y = 0; y < H; y += passo) {
            for (let x = 0; x < W; x += passo) {
                const i = (y * W + x) * 4;
                if (dados[i + 3] < 60) continue;
                uv.push((x + passo / 2) / W, (y + passo / 2) / H);
                cor.push(dados[i] / 255, dados[i + 1] / 255, dados[i + 2] / 255);
                rnd.push(Math.random(), Math.random(), Math.random());
            }
        }
        const geo = new THREE.BufferGeometry();
        const n = uv.length / 2;
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        geo.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setAttribute('aCor', new THREE.Float32BufferAttribute(cor, 3));
        geo.setAttribute('aRnd', new THREE.Float32BufferAttribute(rnd, 3));
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

        this.u = {
            uProg: { value: 0 },
            uTempo: { value: 0 },
            uRet: { value: new THREE.Vector4(0, 0, 1, 1) },   // x, y, w, h em px CSS
            uTela: { value: new THREE.Vector2(1, 1) },
            uTam: { value: 1 },
            uDpr: { value: 1 }
        };
        const mat = new THREE.ShaderMaterial({
            uniforms: this.u,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            vertexShader: /* glsl */`
                attribute vec2 aUv;
                attribute vec3 aCor;
                attribute vec3 aRnd;
                uniform float uProg, uTempo, uTam, uDpr;
                uniform vec4 uRet;
                uniform vec2 uTela;
                varying vec3 vCor;
                varying float vA;
                varying float vBrasa;
                varying float vT;

                float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
                float ruido(vec2 p) {
                    vec2 i = floor(p), f = fract(p);
                    vec2 u = f * f * (3.0 - 2.0 * f);
                    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
                               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
                }
                void main() {
                    // quem se solta primeiro: frente irregular da esquerda p/ direita
                    float n = ruido(aUv * 5.0) * 0.55 + ruido(aUv * 17.0) * 0.2;
                    float atraso = aUv.x * 0.62 + (1.0 - aUv.y) * 0.12 + n * 0.45 + aRnd.x * 0.08;
                    float t = clamp((uProg * 1.75 - atraso) / 0.55, 0.0, 1.0);
                    float tt = t * t;

                    float escala = uRet.z / 700.0;
                    vec2 px = uRet.xy + aUv * uRet.zw;
                    // deriva: para a direita e para cima, com turbulência
                    vec2 vento = vec2(220.0 + aRnd.y * 520.0, -(120.0 + aRnd.z * 420.0)) * escala;
                    float ang = aRnd.x * 6.2831 + t * 7.0 + uTempo * 0.6;
                    vec2 giro = vec2(cos(ang), sin(ang)) * (30.0 + aRnd.y * 50.0) * escala * t;
                    px += vento * tt + giro;

                    vec2 ndc = vec2(px.x / uTela.x * 2.0 - 1.0, 1.0 - px.y / uTela.y * 2.0);
                    gl_Position = vec4(ndc, 0.0, 1.0);
                    gl_PointSize = uTam * uDpr * (1.0 - 0.65 * t) * (1.0 + aRnd.z * 0.6 * step(0.001, t));

                    vBrasa = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.12, 0.5, t));
                    vCor = aCor;
                    vA = 1.0 - smoothstep(0.45, 1.0, t);
                    vT = t;
                }`,
            fragmentShader: /* glsl */`
                varying vec3 vCor;
                varying float vA;
                varying float vBrasa;
                varying float vT;
                void main() {
                    vec3 brasa = vec3(1.0, 0.48, 0.12) * 1.5;
                    vec3 cor = mix(vCor, brasa, vBrasa * 0.85);
                    // poeira (já solta) vira grão arredondado
                    vec2 c = gl_PointCoord - 0.5;
                    float redondo = 1.0 - smoothstep(0.35, 0.5, length(c));
                    float a = vA * mix(1.0, redondo, smoothstep(0.0, 0.15, vT));
                    if (a < 0.01) discard;
                    gl_FragColor = vec4(cor, a);
                }`
        });
        this.pontos = new THREE.Points(geo, mat);
        this.pontos.frustumCulled = false;
        this.cena.add(this.pontos);
        this.passo = passo;
        this.W = W;
        this.pronto = true;
        return true;
    }

    quadro(renderer, prog, tempo, w, h) {
        if (!this.pronto || prog <= 0.0005 || prog >= 0.999) return;
        const r = this.img.getBoundingClientRect();
        this.u.uProg.value = prog;
        this.u.uTempo.value = tempo;
        this.u.uRet.value.set(r.left, r.top, r.width, r.height);
        this.u.uTela.value.set(w, h);
        this.u.uTam.value = this.passo * (r.width / this.W) + 0.6;
        this.u.uDpr.value = renderer.getPixelRatio();
        renderer.render(this.cena, this.camera);
    }
}
