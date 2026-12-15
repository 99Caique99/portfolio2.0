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
import frag from '../../shaders/eye/eye-foto.frag.glsl?raw';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const backOut = (t, s = 2.2) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
const outCubic = (t) => 1 - Math.pow(1 - t, 3);
const inOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
// lerp independente da taxa de quadros (k é o fator por quadro a 60 fps)
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.pow(1 - k, dt * 60));
// mola criticamente amortecida (Euler implícito): acelera e freia como um músculo, sem tranco
function mola(s, alvo, omega, dt) {
    const f = 1 + 2 * dt * omega, oo = omega * omega, hoo = dt * oo, hhoo = dt * hoo;
    const inv = 1 / (f + hhoo);
    const x = (f * s.x + dt * s.v + hhoo * alvo) * inv;
    s.v = (s.v + hoo * (alvo - s.x)) * inv;
    s.x = x;
    return x;
}
// deriva lenta (o olho nunca fica 100% parado): soma de senos incomensuráveis
const deriva = (t, f) => Math.sin(t * 0.73 * f + 1.3) * 0.6 + Math.sin(t * 1.37 * f + 0.4) * 0.3 + Math.sin(t * 2.91 * f) * 0.1;

export class Eye {
    constructor({ paleta, params, foto, textura, reduzido = false }) {
        this.p = { ...params };
        this.foto = foto;
        this.reduzido = reduzido;
        // cores em sRGB cru (o shader faz a conversão para linear quando precisa)
        const c = (hex) => {
            const n = parseInt(hex.slice(1), 16);
            return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
        };
        textura.colorSpace = THREE.NoColorSpace;
        textura.generateMipmaps = true;
        textura.minFilter = THREE.LinearMipmapLinearFilter;
        textura.anisotropy = 4;
        const img = textura.image;
        this.uniforms = {
            uPhoto: { value: textura },
            uImg: { value: new THREE.Vector2(img.width, img.height) },
            uAnchor: { value: new THREE.Vector2(foto.iris.x, foto.iris.y) },
            uEyePos: { value: new THREE.Vector2(0, 0.02) },
            uScale: { value: 2000 },
            uIris: { value: new THREE.Vector3(foto.iris.x, foto.iris.y, foto.iris.r) },
            uCorners: { value: new THREE.Vector4(...foto.inner, ...foto.outer) },
            uUpper: { value: new THREE.Vector3(foto.upper.h, foto.upper.p, foto.upper.skew) },
            uLower: { value: new THREE.Vector3(foto.lower.h, foto.lower.p, foto.lower.skew) },
            uLidBand: { value: foto.lidBand },
            uLight: { value: new THREE.Vector2(0.4, 0.3) },
            uLightI: { value: 0.5 },
            uMech: { value: 1 },
            uRes: { value: new THREE.Vector2(1, 1) },
            uTime: { value: 0 },
            uGaze: { value: new THREE.Vector2() },
            uBlink: { value: 0 },
            uAperture: { value: 0 },
            uDilate: { value: 0 },
            uZoom: { value: 0 },
            uLock: { value: 0 },
            uIntro: { value: reduzido ? 1 : 0 },
            uFade: { value: 0 },
            uRings: { value: new THREE.Vector4() },
            uHands: { value: new THREE.Vector3() },
            uDial: { value: Eye.mostrador(paleta) },
            uBlades: { value: this.p.laminas },
            uExposure: { value: this.p.exposicao },
            uGrain: { value: this.p.grao },
            cNoite: { value: c(paleta.noite) },
            cPapel: { value: c(paleta.papel) },
            cIris: { value: c(paleta.iris) },
            cIrisClaro: { value: c(paleta.irisClaro) },
            cLatao: { value: c(paleta.latao) }
        };
        this.material = new THREE.ShaderMaterial({
            vertexShader: vert,
            fragmentShader: frag,
            uniforms: this.uniforms,
            depthTest: false,
            depthWrite: false,
            transparent: true
        });
        this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
        this.mesh.frustumCulled = false;

        // estado
        this.t = 0;
        this.alvo = { x: 0, y: 0 };        // cursor normalizado -1..1
        this.olhar = { x: 0, y: 0 };
        this.m = { gx: { x: 0, v: 0 }, gy: { x: 0, v: 0 }, sx: { x: 0, v: 0 }, sy: { x: 0, v: 0 },
            ap: { x: 0, v: 0 }, lx: { x: 0.4, v: 0 }, ly: { x: 0.3, v: 0 } };
        this.luzAlvo = { x: 0.4, y: 0.3 };
        this.velAneis = 0;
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
        // a abertura do olho ocupa ~62% da largura no desktop e ~96% no celular
        const aspect = w / h;
        const largura = Math.hypot(this.foto.outer[0] - this.foto.inner[0], this.foto.outer[1] - this.foto.inner[1]);
        const frac = aspect < 0.8 ? 0.96 : aspect < 1.2 ? 0.8 : 0.62;
        this.uniforms.uScale.value = largura / (frac * aspect);
        this.aspect = aspect;
    }

    olharPara(nx, ny) {
        this.alvo.x = nx; this.alvo.y = ny;
        // o cursor também é a luz que bate no rosto
        this.luzAlvo.x = nx * (this.aspect || 1.6) * 0.5;
        this.luzAlvo.y = ny * 0.5;
    }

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
        // cada anel para no próximo índice de 30° à frente, no sentido em que já girava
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
        // perseguição suave do cursor (mola ~0,25 s) + saccade rápida (~60 ms, sem tranco) + deriva
        const om = 4 + p.seguir * 40;   // seguir 0,08 => ω ≈ 7,2
        const gx = mola(this.m.gx, this.alvo.x * p.alcance[0] * mov, om, dt);
        const gy = mola(this.m.gy, this.alvo.y * p.alcance[1] * mov, om, dt);
        const sx = mola(this.m.sx, this.sacc.x, 38, dt);
        const sy = mola(this.m.sy, this.sacc.y, 38, dt);
        const dv = 0.006 * mov;
        this.olhar.x = gx + sx + deriva(this.t, 1) * dv;
        this.olhar.y = gy + sy + deriva(this.t + 17, 0.8) * dv - (this.uniforms.uBlink.value * 0.035);
        // em px da foto: y da foto cresce para baixo
        const R = this.foto.iris.r;
        u.uGaze.value.set(this.olhar.x * R, -this.olhar.y * R);
        // a luz (cursor) também anda com inércia
        u.uLight.value.set(mola(this.m.lx, this.luzAlvo.x, 5, dt), mola(this.m.ly, this.luzAlvo.y, 5, dt));

        // ---------- piscar
        let blink = 0;
        if (mov && (this.fase === 'carregando' || this.fase === 'travado' || this.fase === 'aberto')) {
            this.piscar.prox -= dt;
            if (this.piscar.prox <= 0 && this.piscar.t < 0) { this.piscar.t = 0; }
            if (this.piscar.t >= 0) {
                this.piscar.t += dt;
                // fecha rápido (30%), segura um instante (8%), abre devagar (62%)
                const k = this.piscar.t / p.piscarDuracao;
                if (k < 0.3) blink = Math.pow(k / 0.3, 2);
                else if (k < 0.38) blink = 1;
                else blink = 1 - outCubic(clamp01((k - 0.38) / 0.62));
                if (k >= 1) { this.piscar.t = -1; this.piscar.prox = rand(...p.piscarIntervalo); }
            }
        }
        u.uBlink.value = blink;

        // ---------- anéis
        // os anéis ganham velocidade aos poucos ao acordar (nada começa no tranco)
        const corre = this.fase === 'carregando' || this.fase === 'acordando' || this.fase === 'aberto';
        if (corre) {
            this.velAneis = damp(this.velAneis, this.reduzido ? 0.15 : 1, 0.025, dt);
            const vel = this.velAneis;
            this.aneis.ext -= (TAU / p.voltaAnelExterno) * dt * vel;
            this.aneis.med += (TAU / p.voltaAnelMedio) * dt * vel;
            this.aneis.eng += 0.9 * dt * vel;
            // anel interno: gira contínuo com uma leve pulsação de escape (sem trancos)
            this._escape = (this._escape || 0) + dt * vel;
            this.aneis.int = -(this._escape * TAU / 28) - Math.sin(this._escape * TAU) * 0.012 * vel;
        }

        // ---------- fases
        if (this.fase === 'acordando') {
            // pálpebras abrem e a luz sobe (0,9 s), a moldura aparece em seguida
            // as pálpebras abrem devagar (1,3 s), como quem acorda
            u.uIntro.value = outCubic(clamp01((this.faseT - 0.15) / 1.3));
            if (this.faseT > 0.6) { this.fase = 'carregando'; this.faseT = 0; this._tCarga = 0; this._tIntro = 0.6; }
        }
        if (this.fase === 'carregando' || this.fase === 'aberto') {
            u.uIntro.value = Math.max(u.uIntro.value, outCubic(clamp01((this.t - 0.15) / 1.3)));
        }
        if (this.fase === 'carregando') {
            this._tCarga += dt;
            // duração mínima: a pupila não abre mais rápido que a curva de tempo,
            // e nunca segura além do limite (o conteúdo não fica preso)
            const minimo = inOutSine(clamp01(this._tCarga / p.duracaoMinima));
            const teto = this._tCarga >= p.limite ? 1 : Math.min(this.progressoAlvo, minimo);
            // a pupila segue o progresso por mola: os saltos do LoadingManager viram um movimento contínuo
            this.progresso = Math.min(1, mola(this.m.ap, teto, 6, dt));
            if (teto >= 1 && this.progresso > 0.992) { this.progresso = 1; this._travar(); }
        }
        if (this.fase === 'aberto') this.progresso = 1;
        u.uAperture.value = this.progresso;

        if (this.fase === 'travando') {
            // os anéis freiam até o índice e assentam com um ressalto pequeno
            const k = clamp01(this.faseT / 0.75);
            const e = backOut(k, 1.1);
            const { de, para } = this.trava;
            for (const key of Object.keys(de)) this.aneis[key] = de[key] + (para[key] - de[key]) * e;
            // flash curto do "clique"
            u.uLock.value = Math.exp(-Math.max(0, this.faseT - 0.45) * 5) * clamp01((this.faseT - 0.4) * 12);
            if (k >= 1) { this.fase = 'travado'; this.faseT = 0; }
        } else if (this.fase !== 'atravessando') {
            u.uLock.value = damp(u.uLock.value, 0, 0.2, dt);
        }

        if (this.fase === 'atravessando') {
            const T = p.travessia;
            const k = clamp01(this.faseT / T);
            // 0..45%: pupila dilata e cobre a íris; 25..100%: câmera entra
            u.uDilate.value = inOutSine(clamp01(k / 0.5));
            u.uZoom.value = inOutSine(clamp01((k - 0.2) / 0.8));
            u.uBlink.value = 0;
            if (k >= 1) { this.fase = 'fim'; if (this.aoTerminar) this.aoTerminar(); }
        }

        const r = this.aneis;
        u.uRings.value.set(r.ext, r.med, r.int, r.eng);
        // ponteiros: horas e minutos (ângulo de relógio, 0 = 12h)
        const h = this._hora;
        // segundos varrendo suave (como um relógio automático), com os ms do relógio de verdade
        const ms = agora ? agora.getMilliseconds() / 1000 : 0;
        u.uHands.value.set(((h.h % 12) + h.m / 60) / 12 * TAU, (h.m + (h.s + ms) / 60) / 60 * TAU, (h.s + ms) / 60 * TAU);
    }

    // Mostrador desenhado uma vez num canvas: marcas, índices e números ficam nítidos
    static mostrador(paleta) {
        const S = 1024, c = S / 2;
        const cv = document.createElement('canvas');
        cv.width = cv.height = S;
        const g = cv.getContext('2d');
        g.translate(c, c);
        const R = c;
        g.strokeStyle = paleta.papel;
        g.globalAlpha = 0.55;
        g.lineWidth = 2;
        for (const r of [0.985, 0.865]) { g.beginPath(); g.arc(0, 0, R * r, 0, TAU); g.stroke(); }
        g.globalAlpha = 1;
        for (let i = 0; i < 60; i++) {
            const a = (i / 60) * TAU;
            g.save();
            g.rotate(a);
            if (i % 5 === 0) {
                // índice em latão: bastão com chanfro
                g.fillStyle = paleta.latao;
                g.fillRect(-7, -R * 0.975, 14, R * 0.1);
                g.fillStyle = 'rgba(255,255,255,.35)';
                g.fillRect(-7, -R * 0.975, 4, R * 0.1);
            } else {
                g.fillStyle = paleta.papel;
                g.globalAlpha = 0.85;
                g.fillRect(-1.6, -R * 0.965, 3.2, R * 0.065);
                g.globalAlpha = 1;
            }
            g.restore();
        }
        g.fillStyle = paleta.papel;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `500 ${Math.round(S * 0.052)}px "Geist Mono", ui-monospace, "SFMono-Regular", Menlo, monospace`;
        [['12', 0], ['3', 1], ['6', 2], ['9', 3]].forEach(([t, k]) => {
            const a = k * Math.PI / 2;
            g.fillText(t, Math.sin(a) * R * 0.775, -Math.cos(a) * R * 0.775);
        });
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.NoColorSpace;
        tex.anisotropy = 4;
        return tex;
    }

    dispose() {
        this.mesh.geometry.dispose();
        this.material.dispose();
    }
}
