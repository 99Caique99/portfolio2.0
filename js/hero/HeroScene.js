/* ==========================================================================
   HeroScene: uma única canvas WebGL fixa atrás do site
   - estrelas (site inteiro), pontos do busto em dithering e lente de vidro
   - câmera ortográfica em pixels CSS (origem no topo esquerdo, y para baixo)
   - 3 draw calls: estrelas, pontos, lente
   ========================================================================== */
import * as THREE from 'three';
import { carregarFoto, gerarPontos, texturaDaLente, avaliarRecorte, breakpointAtual, GRADES } from './dither.js';
import { Lens } from '../lens/Lens.js';

// shaders embutidos no bundle (Vite ?raw): nada de fetch em tempo de execução
import pointsV from './shaders/points.vert.glsl?raw';
import pointsF from './shaders/points.frag.glsl?raw';
import starsV from './shaders/stars.vert.glsl?raw';
import starsF from './shaders/stars.frag.glsl?raw';
import lensV from './shaders/lens.vert.glsl?raw';
import lensF from './shaders/lens.frag.glsl?raw';
import noiseG from './shaders/noise.glsl?raw';
const SHADERS = {
    'points.vert.glsl': pointsV, 'points.frag.glsl': pointsF, 'stars.vert.glsl': starsV, 'stars.frag.glsl': starsF,
    'lens.vert.glsl': lensV, 'lens.frag.glsl': lensF, 'noise.glsl': noiseG
};
const lerShader = async (nome) => SHADERS[nome];

export const PADRAO = {
    densidade: 1,          // multiplicador das colunas da grade
    metodo: 'bayer',       // 'bayer' | 'blue'
    tamanhoPonto: null,    // null => 1,5 (celular) / 1,8 (desktop)
    gama: 0.85,
    baixo: 0.08,
    alto: 0.92,
    erosao: 1,
    raioLente: null,       // null => automático
    ampliacao: null,       // null => 1,5 / 1,7
    barril: 0,             // 0 = sem distorção: o rosto aparece fiel à foto (pedido do Caíque)
    aberracao: 0.006,      // só uma franja fina na borda, sem deslocar o rosto
    iridescencia: 0.5,
    espessuraGrade: 1,
    intensidadeGrade: 0.6,
    halo: 0.55,
    bojo: 0,               // pontos ao redor não são empurrados
    esticar: false,        // squash da lente na direção do movimento (desligado)
    aditivo: false,
    lenteColorida: false,
    parallax: 0.35         // quanto a foto sobe com o scroll do hero
};

const cor = (hex) => new THREE.Color(hex);

export class HeroScene {
    constructor({ canvas, hero, config, params = {}, onPrimeiroQuadro, onInfo, reduzido = false, renderer = null, paleta = null, semEstrelas = false }) {
        // Órbita: a cena pode desenhar num renderer compartilhado (um canvas só para o site)
        this.rendererExterno = renderer;
        this.paleta = paleta;
        this.semEstrelas = semEstrelas;
        this.canvas = canvas;
        this.hero = hero;
        this.config = config;
        this.p = { ...PADRAO, lenteColorida: !!config.lenteColorida, ...params };
        this.onPrimeiroQuadro = onPrimeiroQuadro;
        this.onInfo = onInfo || (() => {});
        this.reduzido = reduzido;

        // estado animado por fora (GSAP)
        this.estado = {
            progresso: 0,      // dissolução por scroll 0..1
            entrada: 1,        // montagem inicial 1 -> 0
            escalaLente: 1,
            alfaLente: 1,
            alfaEstrelas: 1,
            scrollY: 0
        };
        this.visivel = true;
        this.rodando = false;
        this._primeiro = false;
        this._fps = [];
        this._adaptou = false;
    }

    async init() {
        const [nv, nf, sv, sf, lv, lf, noise] = await Promise.all([
            'points.vert.glsl', 'points.frag.glsl', 'stars.vert.glsl', 'stars.frag.glsl',
            'lens.vert.glsl', 'lens.frag.glsl', 'noise.glsl'
        ].map(lerShader));

        const fonte = await carregarFoto([this.config.foto, this.config.fotoLocal, this.config.fotoProvisoria]);
        this.img = fonte.img;
        this.info = {
            fonteFoto: fonte.src,
            cors: fonte.relatorio,
            recorte: avaliarRecorte(this.img)
        };
        if (this.p.erosao == null) this.p.erosao = this.info.recorte.sugestaoErosao;

        const mobile = window.matchMedia('(max-width: 767px)').matches;
        this.renderer = this.rendererExterno || new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: false,
            alpha: false,
            powerPreference: 'high-performance'
        });
        if (!this.rendererExterno) this.renderer.setClearColor(0x0b0a0c, 1);
        this.dprMax = mobile ? 1.5 : 2;
        this.scene = new THREE.Scene();
        this.camera = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);

        this._criarEstrelas(sv, sf);
        if (this.semEstrelas) this.estrelas.visible = false;
        this._criarPontos(noise + nv, nf);
        this._criarLente(lv, lf);
        this.usarLenteColorida(this.p.lenteColorida);

        this.lente = new Lens({ trilha: () => this.trilhaDoRosto() });
        this.lente.parado = this.reduzido;

        this._medir();
        this._reconstruir();
        const olho = this.trilhaDoRosto()[0];
        this.lente.saltar(olho.x, olho.y);
        if (!this.reduzido) this.lente.reiniciarPasseio();

        this._eventos();
        // silhueta (alfa da foto) para o globo passar por trás do Caíque
        this.silhueta = this.texturas.mono;
        this.onInfo(this.info);
        return this;
    }

    /* ---------- Objetos ---------- */
    _criarEstrelas(vs, fs) {
        this._vsEstrelas = vs;
        this._fsEstrelas = fs;
        this.uEstrelas = {
            uTime: { value: 0 }, uDpr: { value: 1 }, uScroll: { value: 0 },
            uAlpha: { value: 1 }, uView: { value: new THREE.Vector2(1, 1) }
        };
        const m = new THREE.ShaderMaterial({
            vertexShader: vs, fragmentShader: fs, uniforms: this.uEstrelas,
            transparent: true, depthTest: false, depthWrite: false
        });
        this.estrelas = new THREE.Points(new THREE.BufferGeometry(), m);
        this.estrelas.frustumCulled = false;
        this.estrelas.renderOrder = 0;
        this.scene.add(this.estrelas);
    }

    /* Estrelas aleatórias + grade regular de pontos apagados (como no fundo do askane).
       Refeita só quando o tamanho da tela muda. */
    _geometriaEstrelas() {
        const mobile = this.W < 768;
        const n = mobile ? 400 : 900;
        const passo = 6;
        const gx = Math.ceil(this.W / passo), gy = Math.ceil(this.H / passo);
        const total = n + gx * gy;
        const pos = new Float32Array(total * 2), rnd = new Float32Array(total * 4), kind = new Float32Array(total);
        for (let i = 0; i < n; i++) {
            pos[i * 2] = Math.random();
            pos[i * 2 + 1] = Math.random() * 1.1;
            for (let j = 0; j < 4; j++) rnd[i * 4 + j] = Math.random();
        }
        let i = n;
        for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++, i++) {
            pos[i * 2] = (x * passo + 0.5) / this.W;
            pos[i * 2 + 1] = (y * passo + 0.5) / this.H;
            rnd[i * 4] = Math.random();
            kind[i] = 1;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3));
        g.setAttribute('aPos', new THREE.BufferAttribute(pos, 2));
        g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));
        g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
        this.estrelas.geometry.dispose();
        this.estrelas.geometry = g;
    }

    _criarPontos(vs, fs) {
        this.uPontos = {
            uTime: { value: 0 }, uProgress: { value: 0 }, uDpr: { value: 1 },
            uPointSize: { value: 1.8 }, uLensR: { value: 150 }, uLensAlpha: { value: 1 },
            uHalo: { value: 1 }, uBulge: { value: 6 },
            uLensPos: { value: new THREE.Vector2() }, uRect: { value: new THREE.Vector4() },
            uInk: { value: cor(this.paleta ? this.paleta.papel : '#F4F2EF') },
            uPink: { value: cor(this.paleta ? this.paleta.irisClaro : '#FF4D6D') },
            uRed: { value: cor(this.paleta ? this.paleta.iris : '#FF2E3A') },
            uSombra: { value: cor(this.paleta ? this.paleta.irisClaro : '#F4F2EF') },
            uOpacity: { value: 1 }
        };
        this.matPontos = new THREE.ShaderMaterial({
            vertexShader: vs, fragmentShader: fs, uniforms: this.uPontos,
            transparent: true, depthTest: false, depthWrite: false
        });
        this.pontos = new THREE.Points(new THREE.BufferGeometry(), this.matPontos);
        this.pontos.frustumCulled = false;
        this.pontos.renderOrder = 1;
        this.scene.add(this.pontos);
    }

    _criarLente(vs, fs) {
        this.texturas = {
            mono: new THREE.CanvasTexture(texturaDaLente(this.img, { colorida: false })),
            cor: null
        };
        for (const t of Object.values(this.texturas)) if (t) { t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; }
        this.uLente = {
            uPhoto: { value: this.texturas.mono }, uRect: this.uPontos.uRect,
            uLensPos: this.uPontos.uLensPos, uLensR: { value: 150 }, uPad: { value: 1.25 },
            uSquash: { value: new THREE.Vector3(1, 0, 1) },
            uMag: { value: 1.7 }, uBarrel: { value: 0.9 }, uCA: { value: 0.018 }, uIrid: { value: 1 },
            uGridW: { value: 1 }, uGridAmt: { value: 0.6 }, uAlpha: { value: 1 }, uTime: { value: 0 },
            uRot: { value: new THREE.Matrix3() },
            uLine: { value: cor(this.paleta ? this.paleta.irisClaro : '#FF4D6D') },
            uMeridiano: { value: cor(this.paleta ? this.paleta.latao : '#FF4D6D') },
            uBg: { value: cor(this.paleta ? this.paleta.noite : '#0B0A0C') }
        };
        const m = new THREE.ShaderMaterial({
            vertexShader: vs, fragmentShader: fs, uniforms: this.uLente,
            transparent: true, depthTest: false, depthWrite: false
        });
        this.lenteMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
        this.lenteMesh.frustumCulled = false;
        this.lenteMesh.renderOrder = 2;
        this.scene.add(this.lenteMesh);
    }

    usarLenteColorida(sim) {
        this.p.lenteColorida = sim;
        if (sim && !this.texturas.cor) {
            const t = new THREE.CanvasTexture(texturaDaLente(this.img, { colorida: true }));
            t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter;
            this.texturas.cor = t;
        }
        this.uLente.uPhoto.value = sim ? this.texturas.cor : this.texturas.mono;
    }

    /* Troca a foto sem recarregar (o protótipo usa para carregar a foto do computador). */
    trocarFoto(img, rotulo = 'arquivo local') {
        this.img = img;
        this.info.fonteFoto = rotulo;
        this.info.recorte = avaliarRecorte(img);
        this.texturas.mono.dispose();
        this.texturas.mono = new THREE.CanvasTexture(texturaDaLente(img, { colorida: false }));
        this.texturas.mono.colorSpace = THREE.NoColorSpace;
        this.texturas.mono.minFilter = THREE.LinearMipmapLinearFilter;
        if (this.texturas.cor) { this.texturas.cor.dispose(); this.texturas.cor = null; }
        this.usarLenteColorida(this.p.lenteColorida);
        this._quadro();
        this._reconstruir();
    }

    /* ---------- Geometria ---------- */
    _reconstruir() {
        this.bp = breakpointAtual(this.W);
        const colunas = Math.round(GRADES[this.bp] * this.p.densidade);
        const t0 = performance.now();
        const d = gerarPontos(this.img, {
            colunas, metodo: this.p.metodo, gama: this.p.gama,
            baixo: this.p.baixo, alto: this.p.alto, erosao: this.p.erosao
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d.count * 3), 3));
        g.setAttribute('aHome', new THREE.BufferAttribute(d.home, 2));
        g.setAttribute('aLum', new THREE.BufferAttribute(d.lum, 1));
        g.setAttribute('aRand', new THREE.BufferAttribute(d.rand, 4));
        this.pontos.geometry.dispose();
        this.pontos.geometry = g;
        this.info.particulas = d.count;
        this.info.grade = `${d.colunas} × ${d.linhas}`;
        this.info.msGeracao = Math.round(performance.now() - t0);
        this.info.breakpoint = this.bp;
        this.onInfo(this.info);
    }

    reconstruir() { this._reconstruir(); }

    /* ---------- Medidas ---------- */
    _medir() {
        this.W = window.innerWidth;
        this.H = window.innerHeight;
        this.mobile = this.W < 768;
        this.dpr = Math.min(window.devicePixelRatio || 1, this.dprMax);
        if (!this.rendererExterno) {
            this.renderer.setPixelRatio(this.dpr);
            this.renderer.setSize(this.W, this.H, false);
        }
        this.camera.right = this.W;
        this.camera.bottom = this.H;
        this.camera.updateProjectionMatrix();
        this.uEstrelas.uView.value.set(this.W, this.H);
        this._geometriaEstrelas();
        this._quadro();
    }

    _quadro() {
        const q = this.config.quadro[this.mobile ? 'celular' : 'desktop'];
        const w = q.w * this.W;
        const h = w * this.img.naturalHeight / this.img.naturalWidth;
        this.rect = { x: q.x * this.W, y: q.y * this.H, w, h };
    }

    /* Pontos do rosto em px, já com o deslocamento do scroll. */
    trilhaDoRosto() {
        const r = this.rectAtual || this.rect;
        return this.config.rosto.map((p) => ({ x: r.x + p.u * r.w, y: r.y + p.v * r.h }));
    }

    raio() {
        if (this.p.raioLente) return this.p.raioLente;
        return this.mobile ? Math.round(this.W * 0.2) : Math.min(Math.max(this.W * 0.11, 120), 170);
    }

    /* ---------- Eventos ---------- */
    _eventos() {
        let t = null;
        window.addEventListener('resize', () => {
            clearTimeout(t);
            t = setTimeout(() => {
                const antes = breakpointAtual(this.W);
                this._medir();
                if (breakpointAtual(this.W) !== antes) this._reconstruir();
            }, 150);
        });

        // cursor (pointer: fine): segue quando está sobre a metade da foto
        const fino = window.matchMedia('(pointer: fine)');
        window.addEventListener('pointermove', (e) => {
            if (!fino.matches || e.pointerType !== 'mouse' || this.reduzido) return;
            const sobreFoto = this.mobile ? true : e.clientX > this.W * 0.42;
            const noHero = this.estado.progresso < 0.35 && e.clientY < this.hero.getBoundingClientRect().bottom;
            if (sobreFoto && noHero) this.lente.apontar(e.clientX, e.clientY, 'cursor');
            else this.lente.soltar(1.2);
        }, { passive: true });
        document.documentElement.addEventListener('pointerleave', () => this.lente.soltar(1.2));

        // toque: arrastar começando perto da lente; soltando, volta ao passeio em 2 s
        let arrastando = false;
        this.hero.addEventListener('touchstart', (e) => {
            if (this.reduzido) return;
            const t0 = e.touches[0];
            const r = this.raio() * 1.3;
            const d = Math.hypot(t0.clientX - this.lente.pos.x, t0.clientY - this.lente.pos.y);
            if (d < r) { arrastando = true; this.lente.apontar(t0.clientX, t0.clientY, 'toque'); }
        }, { passive: true });
        this.hero.addEventListener('touchmove', (e) => {
            if (!arrastando) return;
            e.preventDefault(); // segura o scroll só enquanto arrasta a lente
            const t0 = e.touches[0];
            this.lente.apontar(t0.clientX, t0.clientY, 'toque');
        }, { passive: false });
        const fim = () => { if (arrastando) { arrastando = false; this.lente.soltar(2); } };
        this.hero.addEventListener('touchend', fim);
        this.hero.addEventListener('touchcancel', fim);

        // pausa: hero fora da tela (só estrelas, a 30 fps) ou aba oculta (nada)
        new IntersectionObserver(([e]) => { this.visivel = e.isIntersecting; }, { rootMargin: '10% 0px' }).observe(this.hero);
        if (!this.rendererExterno) document.addEventListener('visibilitychange', () => {
            if (document.hidden) this.parar(); else this.iniciar();
        });
    }

    /* ---------- Loop ---------- */
    iniciar() {
        if (this.rendererExterno) return;   // quem chama quadro() é o palco
        if (this.rodando) return;
        this.rodando = true;
        this._ult = performance.now();
        const loop = (agora) => {
            if (!this.rodando) return;
            this._raf = requestAnimationFrame(loop);
            const dt = Math.min((agora - this._ult) / 1000, 0.1);
            if (!this.visivel && agora - this._ultEstrelas < 33) return;
            this._ult = agora;
            this.quadro(dt, agora / 1000);
        };
        this._ultEstrelas = 0;
        this._raf = requestAnimationFrame(loop);
    }

    parar() {
        this.rodando = false;
        cancelAnimationFrame(this._raf);
    }

    quadro(dt, t) {
        const e = this.estado, p = this.p;
        this._ultEstrelas = t * 1000;

        // a foto sobe um pouco com o scroll do hero (parallax)
        const sobe = e.scrollY * p.parallax;
        this.rectAtual = { ...this.rect, y: this.rect.y - sobe };
        const r = this.rectAtual;

        this.lente.update(dt);
        const [sx, sy, ss] = p.esticar ? this.lente.squash : [1, 0, 1];
        const R = this.raio() * e.escalaLente;
        const prog = Math.max(e.progresso, e.entrada);
        const alfaLente = e.alfaLente * (e.escalaLente > 0.01 ? 1 : 0);

        const up = this.uPontos;
        up.uTime.value = t;
        up.uProgress.value = prog;
        up.uDpr.value = this.dpr;
        up.uPointSize.value = p.tamanhoPonto ?? (this.mobile ? 1.5 : 1.8);
        up.uLensR.value = R;
        up.uLensAlpha.value = alfaLente;
        up.uHalo.value = p.halo;
        up.uBulge.value = p.bojo;
        up.uLensPos.value.set(this.lente.pos.x, this.lente.pos.y);
        up.uRect.value.set(r.x, r.y, r.w, r.h);
        this.matPontos.blending = p.aditivo ? THREE.AdditiveBlending : THREE.NormalBlending;
        up.uOpacity.value = p.aditivo ? 0.8 : 1;

        const ul = this.uLente;
        ul.uTime.value = t;
        ul.uLensR.value = R;
        ul.uSquash.value.set(sx, sy, ss);
        ul.uMag.value = p.ampliacao ?? (this.mobile ? 1.6 : 2.0);
        ul.uBarrel.value = p.barril;
        ul.uCA.value = p.aberracao;
        ul.uIrid.value = p.iridescencia;
        ul.uGridW.value = p.espessuraGrade;
        ul.uGridAmt.value = p.intensidadeGrade;
        ul.uAlpha.value = alfaLente;
        ul.uRot.value.fromArray(this.lente.rot);

        this.uEstrelas.uTime.value = t;
        this.uEstrelas.uDpr.value = this.dpr;
        this.uEstrelas.uScroll.value = window.scrollY;
        this.uEstrelas.uAlpha.value = e.alfaEstrelas;

        const heroVivo = this.visivel && prog < 0.999;
        this.pontos.visible = heroVivo;
        this.lenteMesh.visible = heroVivo && alfaLente > 0.001 && R > 1;

        this.renderer.render(this.scene, this.camera);

        if (!this._primeiro) {
            this._primeiro = true;
            this.onPrimeiroQuadro?.();
        }
        this._medirFps(dt);
    }

    /* Qualidade adaptativa: média dos 2 primeiros segundos abaixo de 50 fps
       => refaz a geometria com metade das partículas (uma vez só). */
    _medirFps(dt) {
        if (this._adaptou || this.p.semAdaptar) return;
        this._fps.push(dt);
        const total = this._fps.reduce((a, b) => a + b, 0);
        if (total < 2) return;
        const fps = this._fps.length / total;
        this.info.fpsInicial = Math.round(fps);
        this._adaptou = true;
        if (fps < 50) {
            this.p.densidade *= Math.SQRT1_2;
            this._reconstruir();
            this.info.qualidade = 'reduzida (metade das partículas)';
        } else {
            this.info.qualidade = 'cheia';
        }
        this.onInfo(this.info);
    }
}
