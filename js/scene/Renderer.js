/* ==========================================================================
   Palco: um renderer, um requestAnimationFrame (ticker do GSAP), uma máquina de estados.
     intro (olho-relógio) -> chegada (a câmera vem de longe até o globo) -> hero -> fundo
   Cada estado decide o que desenha. O globo fica na origem; o enquadramento e o scroll
   movem só a câmera. A foto do hero é uma <img> comum por cima do canvas.
   ========================================================================== */
import * as THREE from 'three';
import { gsap } from 'gsap';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const expoOut = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

export class Palco {
    constructor({ canvas, celular, reduzido, paleta, globoParams }) {
        this.canvas = canvas;
        this.cel = celular;
        this.reduzido = reduzido;
        this.gp = globoParams;
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
        this.renderer.setClearColor(paleta.noite, 1);
        this.renderer.autoClear = false;
        this.dprMax = celular ? 1.5 : 2;

        this.cenaOlho = new THREE.Scene();
        this.camOlho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.cenaGlobo = new THREE.Scene();
        this.camGlobo = new THREE.PerspectiveCamera(35, 1, 0.1, 200);

        this.estado = 'intro';
        this.olho = null;
        this.globo = null;
        this.hero = null;
        this.camadas = [];   // camadas extras desenhadas depois do globo (ex.: a faixa da vitrine)
        // valores animados (GSAP ou scroll)
        this.v = { chegada: 0, fundo: 0, fadeOlho: 0, visivel: 1 };
        this.visivel = true;
        this._tempo = 0;
        this._ant = performance.now();
        this._quadro = this._quadro.bind(this);
        this.medir();
        addEventListener('resize', () => this.medir());
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) this.parar(); else this.iniciar();
        });
    }

    medir() {
        this.W = innerWidth; this.H = innerHeight;
        this.dpr = Math.min(devicePixelRatio || 1, this.dprMax);
        this.renderer.setPixelRatio(this.dpr);
        this.renderer.setSize(this.W, this.H, false);
        this.camGlobo.aspect = this.W / this.H;
        if (this.olho) this.olho.resize(this.W, this.H, this.dpr);
        if (this.globo) {
            this.globo.uDpr.value = this.dpr;
            this.globo.uPontos.uView.value.set(this.W, this.H);
        }
    }

    usarOlho(olho) { this.olho = olho; this.cenaOlho.add(olho.mesh); olho.resize(this.W, this.H, this.dpr); }
    usarGlobo(globo) {
        this.globo = globo;
        globo.adicionarEm(this.cenaGlobo);
        this.medir();
    }
    /* cursor em NDC (ou null quando sai da tela) para o toque no globo */
    apontar(x, y) { this.mouse = x == null ? null : { x, y }; }


    /* câmera: enquadra o globo (raio 1 na origem) num centro e raio dados em px */
    _enquadrar() {
        const g = this.gp;
        const q = this.cel ? 'celular' : 'desktop';
        const f = clamp01(this.v.fundo);
        const a = g.hero[q], b = g.fundo[q];
        const cx = lerp(a.x, b.x, f) * this.W;
        const cy = lerp(a.y, b.y, f) * this.H;
        // no celular o raio é em fração da largura; no desktop, da altura
        const base = this.cel ? this.W : this.H;
        const R = lerp(a.r, b.r, f) * base;
        const t = Math.tan((this.camGlobo.fov * Math.PI / 180) / 2);
        const k = R * t / (this.H / 2);
        let d = 1 / Math.sin(Math.atan(k));
        // chegada: vem de muito longe (o globo é um ponto entre as estrelas da pupila)
        d *= lerp(9, 1, expoOut(this.v.chegada));
        const cam = this.camGlobo;
        cam.position.set(0, 0, d);
        cam.lookAt(0, 0, 0);
        cam.setViewOffset(this.W, this.H, this.W / 2 - cx, this.H / 2 - cy, this.W, this.H);
        cam.updateProjectionMatrix();
        this.globo.uScaleH.value = cam.projectionMatrix.elements[5] * this.H / 2;
        this.globo.uAlpha.value = lerp(1, b.alpha, f) * clamp01(this.v.chegada * 1.4) * this.v.visivel;
        this.globo.uEstrelas.uAlpha.value = lerp(1, 0.5, f) * (0.4 + 0.6 * this.v.visivel);
    }

    iniciar() {
        if (this._rodando) return;
        this._rodando = true;
        this._ant = performance.now();
        gsap.ticker.add(this._quadro);
    }
    parar() { this._rodando = false; gsap.ticker.remove(this._quadro); }

    _quadro() {
        const agora = performance.now();
        const dt = Math.min((agora - this._ant) / 1000, 1 / 20);
        this._ant = agora;
        this.passo(dt, new Date());
    }

    /* um quadro (também usado na gravação quadro a quadro) */
    passo(dt, data) {
        this._tempo += dt;
        const r = this.renderer;
        r.clear();
        const mostraGlobo = this.estado !== 'intro' && this.globo;
        if (mostraGlobo) {
            this.globo.update(dt, { velocidade: lerp(1, 0.5, this.v.fundo), data });
            // montagem: os pontos chegam espalhados e se juntam no fim da chegada
            this.globo.uMontagem.value = clamp01((this.v.chegada - 0.35) / 0.65);
            this._enquadrar();
            if (this.mouse) this.globo.apontar(this.mouse.x, this.mouse.y, this.camGlobo);
            else this.globo.soltar();
            r.render(this.cenaGlobo, this.camGlobo);
            for (const c of this.camadas) c.quadro(r, { W: this.W, H: this.H, dpr: this.dpr, tempo: this._tempo });
            if (this.aoMarcador) this.aoMarcador(this.globo.projetarMarcador(this.camGlobo, this.W, this.H));
        }
        if (this.olho && (this.estado === 'intro' || this.v.fadeOlho < 1)) {
            this.olho.update(dt, data);
            this.olho.uniforms.uFade.value = this.v.fadeOlho;
            r.render(this.cenaOlho, this.camOlho);
        }
    }

    /* fim da pupila: o olho some e a câmera chega ao globo */
    chegar({ instantaneo = false } = {}) {
        this.estado = 'chegada';
        if (instantaneo) {
            this.v.chegada = 1; this.v.fadeOlho = 1; this.estado = 'hero';
            return gsap.timeline();
        }
        const tl = gsap.timeline({ onComplete: () => { this.estado = 'hero'; } });
        tl.to(this.v, { fadeOlho: 1, duration: 0.5, ease: 'power1.inOut' }, 0)
          .to(this.v, { chegada: 1, duration: this.gp.chegada, ease: 'none' }, 0);
        return tl;
    }
}
