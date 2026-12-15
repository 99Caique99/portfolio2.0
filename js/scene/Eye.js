/* ==========================================================================
   Eye: o olho-relógio da abertura.
   Um quad em tela cheia com shader analítico (córnea com refração, íris-mecanismo,
   diafragma, ponteiros na hora de Brasília). Este módulo só cuida do estado:
   olhar com atraso, micro-saccades, piscar, anéis, travamento e travessia.
   Sem dependência de GSAP: as transições são curvas simples dirigidas por update(dt),
   o que permite capturar quadro a quadro e rodar no ticker único do site.
   ========================================================================== */
import * as THREE from 'three';
import vert from '../../shaders/eye/eye.vert.glsl?raw';
import frag from '../../shaders/eye/eye.frag.glsl?raw';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const expoOut = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const backOut = (t, s = 2.2) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
const inOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// lerp independente da taxa de quadros (k é o fator por quadro a 60 fps)
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.pow(1 - k, dt * 60));

export class Eye {
    constructor({ paleta, params, reduzido = false }) {
        this.p = { ...params };
        this.reduzido = reduzido;
        const c = (hex) => new THREE.Color(hex);
        this.uniforms = {
            uRes: { value: new THREE.Vector2(1, 1) },
            uFocal: { value: 1.55 },
            uTime: { value: 0 },
            uGaze: { value: new THREE.Vector2() },
            uBlink: { value: 0 },
            uAperture: { value: 0 },
            uDilate: { value: 0 },
            uZoom: { value: 0 },
            uLock: { value: 0 },
            uIntro: { value: reduzido ? 1 : 0 },
            uRings: { value: new THREE.Vector4() },
            uHands: { value: new THREE.Vector2() },
            uSeconds: { value: 0 },
            uBlades: { value: this.p.laminas },
            uExposure: { value: this.p.exposicao },
            uGrain: { value: this.p.grao },
            uFrame: { value: 0 },
            cNoite: { value: c(paleta.noite) },
            cGrafite: { value: c(paleta.grafite) },
            cPapel: { value: c(paleta.papel) },
            cNevoa: { value: c(paleta.nevoa) },
            cIris: { value: c(paleta.iris) },
            cIrisClaro: { value: c(paleta.irisClaro) },
            cLatao: { value: c(paleta.latao) }
        };
        this.material = new THREE.ShaderMaterial({
            vertexShader: vert,
            fragmentShader: frag,
            uniforms: this.uniforms,
            depthTest: false,
            depthWrite: false
        });
        this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
        this.mesh.frustumCulled = false;

        // estado
        this.t = 0;
        this.alvo = { x: 0, y: 0 };        // cursor normalizado -1..1
        this.olhar = { x: 0, y: 0 };
        this.sacc = { x: 0, y: 0, prox: rand(...this.p.saccadeIntervalo) };
        this.piscar = { prox: rand(1.6, 2.4), t: -1 };
        this.progressoAlvo = 0;            // vindo do LoadingManager
        this.progresso = 0;                 // mostrado (suavizado, com duração mínima)
        this.fase = reduzido ? 'aberto' : 'acordando'; // acordando -> carregando -> travando -> atravessando -> fim
        this.faseT = 0;
        this.aneis = { ext: 0, med: 0, int: 0, eng: 0 };
        this.trava = null;
        this.aoTerminar = null;
        this.aoTravar = null;
        this._hora = { h: 0, m: 0, s: 0, ultima: -1 };
        this._fmt = new Intl.DateTimeFormat('en-GB', {
            timeZone: this.p.fusoHorario, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
        });
        this.atualizarHora(true);
    }

    resize(w, h, dpr) {
        this.uniforms.uRes.value.set(Math.round(w * dpr), Math.round(h * dpr));
        // o olho (largura ~2,5 unidades) sempre cabe na largura: no celular a focal encurta
        const aspect = w / h;
        this.uniforms.uFocal.value = Math.min(1.55, 1.3 * aspect);
    }

    olharPara(nx, ny) { this.alvo.x = nx; this.alvo.y = ny; }

    // 0..1 vindo do LoadingManager
    setProgresso(v) { this.progressoAlvo = clamp01(v); }

    // hora de Brasília (Intl, não depende do fuso do visitante)
    atualizarHora(forcar = false, agora = new Date()) {
        const seg = Math.floor(agora.getTime() / 1000);
        if (!forcar && seg === this._hora.ultima) return;
        this._hora.ultima = seg;
        const partes = Object.fromEntries(this._fmt.formatToParts(agora).map((x) => [x.type, x.value]));
        this._hora.h = Number(partes.hour) % 24;
        this._hora.m = Number(partes.minute);
        this._hora.s = Number(partes.second);
    }

    get horaTexto() {
        const z = (n) => String(n).padStart(2, '0');
        return `${z(this._hora.h)}:${z(this._hora.m)}`;
    }

    entrar() {
        // pedido pelo botão "Entrar" ou automático depois do travamento
        if (this.fase === 'atravessando' || this.fase === 'fim') return;
        if (this.fase !== 'travado') { this.progressoAlvo = 1; this.progresso = 1; this._travar(); }
        this.fase = 'atravessando';
        this.faseT = 0;
    }

    _travar() {
        this.fase = 'travando';
        this.faseT = 0;
        // cada anel para no índice de 30° mais próximo à frente, com um pequeno ressalto
        const passo = TAU / 12;
        const alvo = (a, dir) => (dir > 0 ? Math.ceil(a / passo) : Math.floor(a / passo)) * passo;
        this.trava = {
            de: { ...this.aneis },
            para: {
                ext: alvo(this.aneis.ext, -1),
                med: alvo(this.aneis.med, 1),
                int: alvo(this.aneis.int, -1),
                eng: this.aneis.eng + 0.6
            }
        };
        if (this.aoTravar) this.aoTravar();
    }

    update(dt, agora) {
        dt = Math.min(dt, 1 / 20);
        this.t += dt;
        this.faseT += dt;
        const u = this.uniforms;
        const p = this.p;
        u.uTime.value = this.t;
        this.atualizarHora(false, agora);

        // ---------- olhar: cursor com atraso + micro-saccades
        const mov = this.reduzido ? 0 : 1;
        this.sacc.prox -= dt;
        if (this.sacc.prox <= 0 && mov) {
            const a = p.saccadeAmplitude;
            this.sacc.x = rand(-a, a);
            this.sacc.y = rand(-a, a) * 0.7;
            this.sacc.prox = rand(...p.saccadeIntervalo);
            this.sacc.t0 = this.t;
        }
        const tx = this.alvo.x * p.alcance[0] * mov + this.sacc.x;
        const ty = this.alvo.y * p.alcance[1] * mov + this.sacc.y;
        // o cursor é seguido com lerp lento; a saccade é um salto rápido por cima
        this.olhar.x = damp(this.olhar.x, tx, this._saltando() ? 0.45 : p.seguir, dt);
        this.olhar.y = damp(this.olhar.y, ty, this._saltando() ? 0.45 : p.seguir, dt);
        u.uGaze.value.set(this.olhar.x, this.olhar.y);

        // ---------- piscar
        let blink = 0;
        if (mov && (this.fase === 'carregando' || this.fase === 'travado' || this.fase === 'aberto')) {
            this.piscar.prox -= dt;
            if (this.piscar.prox <= 0 && this.piscar.t < 0) { this.piscar.t = 0; }
            if (this.piscar.t >= 0) {
                this.piscar.t += dt;
                const k = this.piscar.t / p.piscarDuracao;
                blink = k < 0.45 ? Math.sin((k / 0.45) * Math.PI * 0.5) : Math.max(0, 1 - (k - 0.45) / 0.55);
                blink = Math.pow(blink, 0.8);
                if (k >= 1) { this.piscar.t = -1; this.piscar.prox = rand(...p.piscarIntervalo); }
            }
        }
        u.uBlink.value = blink;

        // ---------- anéis
        const corre = this.fase === 'carregando' || this.fase === 'acordando' || this.fase === 'aberto';
        if (corre) {
            const vel = this.reduzido ? 0.15 : 1;
            this.aneis.ext -= (TAU / p.voltaAnelExterno) * dt * vel;
            this.aneis.med += (TAU / p.voltaAnelMedio) * dt * vel;
            this.aneis.eng += 0.9 * dt * vel;
            // anel interno: um tranco por segundo (escape), com ressalto
            this._escape = (this._escape || 0) + dt * vel;
            const passo = Math.floor(this._escape);
            const f = Math.min(1, (this._escape - passo) / 0.18);
            this.aneis.int = -(passo + backOut(f, 3)) * (TAU / 24);
        }

        // ---------- fases
        if (this.fase === 'acordando') {
            // pálpebras abrem e a luz sobe (0,9 s), a moldura aparece em seguida
            u.uIntro.value = expoOut(clamp01(this.faseT / 0.9));
            if (this.faseT > 0.5) { this.fase = 'carregando'; this.faseT = 0; this._tCarga = 0; }
        }
        if (this.fase === 'carregando' || this.fase === 'aberto') {
            u.uIntro.value = Math.max(u.uIntro.value, expoOut(clamp01((this.t) / 0.9)));
        }
        if (this.fase === 'carregando') {
            this._tCarga += dt;
            // duração mínima: a pupila não abre mais rápido que a curva de tempo,
            // e nunca segura além do limite (o conteúdo não fica preso)
            const minimo = clamp01(this._tCarga / p.duracaoMinima);
            const teto = this._tCarga >= p.limite ? 1 : Math.min(this.progressoAlvo, minimo);
            this.progresso = damp(this.progresso, teto, 0.12, dt);
            if (teto >= 1 && this.progresso > 0.995) { this.progresso = 1; this._travar(); }
        }
        if (this.fase === 'aberto') this.progresso = 1;
        u.uAperture.value = inOutCubic(this.progresso);
        u.uFrame.value = damp(u.uFrame.value, this.fase === 'acordando' ? 0 : 1, 0.04, dt);

        if (this.fase === 'travando') {
            const k = clamp01(this.faseT / 0.42);
            const e = backOut(k, 2.6);
            const { de, para } = this.trava;
            for (const key of Object.keys(de)) this.aneis[key] = de[key] + (para[key] - de[key]) * e;
            // flash curto do "clique"
            u.uLock.value = Math.exp(-this.faseT * 7) * clamp01(this.faseT * 30);
            if (k >= 1) { this.fase = 'travado'; this.faseT = 0; }
        } else if (this.fase !== 'atravessando') {
            u.uLock.value = damp(u.uLock.value, 0, 0.2, dt);
        }

        if (this.fase === 'atravessando') {
            const T = p.travessia;
            const k = clamp01(this.faseT / T);
            // 0..45%: pupila dilata e cobre a íris; 25..100%: câmera entra
            u.uDilate.value = inOutCubic(clamp01(k / 0.55));
            u.uZoom.value = inOutCubic(clamp01((k - 0.25) / 0.75));
            u.uBlink.value = 0;
            if (k >= 1) { this.fase = 'fim'; if (this.aoTerminar) this.aoTerminar(); }
        }

        const r = this.aneis;
        u.uRings.value.set(r.ext, r.med, r.int, r.eng);
        // ponteiros: horas e minutos (ângulo de relógio, 0 = 12h)
        const h = this._hora;
        u.uHands.value.set(((h.h % 12) + h.m / 60) / 12 * TAU, (h.m + h.s / 60) / 60 * TAU);
        u.uSeconds.value = h.s + (agora ? agora.getMilliseconds() / 1000 : 0);
    }

    _saltando() {
        // os primeiros 60 ms depois de sortear uma saccade
        return this.sacc.t0 !== undefined && this.t - this.sacc.t0 < 0.07;
    }

    dispose() {
        this.mesh.geometry.dispose();
        this.material.dispose();
    }
}
