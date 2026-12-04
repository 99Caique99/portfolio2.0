/* ==========================================================================
   Lens: estado e movimento da lente de vidro (hero e, depois, Projetos)
   - mola crítica (k = 120, c = 2·√k) integrada com dt fixo
   - modos: 'passeio' (trilha pelo rosto), 'cursor' e 'toque'
   - squash na direção da velocidade e rotação acumulada da grade (bola rolando)
   Coordenadas em pixels CSS da viewport.
   ========================================================================== */

const DT = 1 / 120;

export class Lens {
    /**
     * @param {object} o
     * @param {() => {x:number,y:number}[]} o.trilha  pontos do passeio em px (recalculados a cada volta)
     * @param {number} [o.k=120]
     * @param {number} [o.pausa=0.9]       segundos parado em cada ponto
     * @param {number} [o.viagem=1.1]      segundos entre pontos
     */
    constructor({ trilha, k = 120, pausa = 0.9, viagem = 1.1 } = {}) {
        this.trilha = trilha || (() => []);
        this.k = k;
        this.c = 2 * Math.sqrt(k);
        this.pausa = pausa;
        this.viagem = viagem;

        this.pos = { x: 0, y: 0 };
        this.vel = { x: 0, y: 0 };
        this.alvo = { x: 0, y: 0 };
        this.modo = 'passeio';
        this.parado = false;            // reduced motion: lente fixa
        this._acc = 0;
        this._indice = 0;
        this._t = 0;                    // tempo dentro do trecho atual
        this._de = null;
        this._para = null;
        this._ctrl = null;
        this._sinal = 1;
        this._voltaEm = 0;              // timestamp para voltar ao passeio
        this._agora = 0;

        // rotação acumulada da grade (matriz 3x3, coluna-maior)
        this.rot = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    }

    /* Posiciona direto, sem mola (primeiro quadro, resize). */
    saltar(x, y) {
        this.pos.x = this.alvo.x = x;
        this.pos.y = this.alvo.y = y;
        this.vel.x = this.vel.y = 0;
    }

    /* Começa o passeio a partir do ponto mais próximo. */
    reiniciarPasseio() {
        this.modo = 'passeio';
        const pts = this.trilha();
        if (!pts.length) return;
        let melhor = 0, dist = Infinity;
        pts.forEach((p, i) => {
            const d = (p.x - this.pos.x) ** 2 + (p.y - this.pos.y) ** 2;
            if (d < dist) { dist = d; melhor = i; }
        });
        this._indice = melhor;
        this._novoTrecho({ x: this.pos.x, y: this.pos.y }, pts[melhor]);
    }

    _novoTrecho(de, para) {
        this._de = de;
        this._para = para;
        this._t = 0;
        const mx = (de.x + para.x) / 2, my = (de.y + para.y) / 2;
        const dx = para.x - de.x, dy = para.y - de.y;
        this._sinal *= -1;
        // controle da Bézier deslocado na perpendicular: trajeto em curva
        this._ctrl = { x: mx - dy * 0.35 * this._sinal, y: my + dx * 0.35 * this._sinal };
    }

    /* Cursor ou dedo. modo: 'cursor' | 'toque' */
    apontar(x, y, modo = 'cursor') {
        if (this.parado) return;
        this.modo = modo;
        this.alvo.x = x;
        this.alvo.y = y;
        this._voltaEm = Infinity;
    }

    /* Saiu da área ou soltou o dedo: volta ao passeio depois de `atraso` s. */
    soltar(atraso = 1.2) {
        if (this.modo === 'passeio') return;
        this._voltaEm = this._agora + atraso;
    }

    _passeio(dt) {
        if (!this._de) { this.reiniciarPasseio(); if (!this._de) return; }
        this._t += dt;
        const total = this.viagem + this.pausa;
        if (this._t >= total) {
            const pts = this.trilha();
            this._indice = (this._indice + 1) % pts.length;
            this._novoTrecho(this._para, pts[this._indice]);
        }
        const u = Math.min(this._t / this.viagem, 1);
        const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; // easeInOutCubic
        const a = this._de, b = this._para, c = this._ctrl;
        const i = 1 - e;
        this.alvo.x = i * i * a.x + 2 * i * e * c.x + e * e * b.x;
        this.alvo.y = i * i * a.y + 2 * i * e * c.y + e * e * b.y;
    }

    /* Atualiza com o dt do quadro (s). */
    update(dtQuadro) {
        this._agora += dtQuadro;
        if (this.modo !== 'passeio' && this._agora >= this._voltaEm) this.reiniciarPasseio();

        this._acc += Math.min(dtQuadro, 0.1);
        while (this._acc >= DT) {
            this._acc -= DT;
            if (this.modo === 'passeio' && !this.parado) this._passeio(DT);
            const ax = this.k * (this.alvo.x - this.pos.x) - this.c * this.vel.x;
            const ay = this.k * (this.alvo.y - this.pos.y) - this.c * this.vel.y;
            this.vel.x += ax * DT;
            this.vel.y += ay * DT;
            this.pos.x += this.vel.x * DT;
            this.pos.y += this.vel.y * DT;
        }
        this._rolar(dtQuadro);
    }

    /* Squash: estica na direção da velocidade (até 12 %). */
    get squash() {
        const v = Math.hypot(this.vel.x, this.vel.y);
        const s = 1 + Math.min(v * 0.0004, 0.12);
        return v > 1e-3 ? [this.vel.x / v, this.vel.y / v, s] : [1, 0, 1];
    }

    /* Gira a grade em torno do eixo perpendicular à velocidade, como bola rolando. */
    _rolar(dt) {
        const vx = this.vel.x, vy = -this.vel.y;       // y para cima no espaço da esfera
        const v = Math.hypot(vx, vy);
        // giro lento parado, para a grade nunca congelar
        const ang = v * dt * 0.004 + dt * 0.08;
        let ax = v > 1e-3 ? -vy / v : 0.3, ay = v > 1e-3 ? vx / v : 1, az = 0;
        const n = Math.hypot(ax, ay, az); ax /= n; ay /= n; az /= n;
        const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
        // Rodrigues
        const R = [
            t * ax * ax + c, t * ax * ay + s * az, t * ax * az - s * ay,
            t * ax * ay - s * az, t * ay * ay + c, t * ay * az + s * ax,
            t * ax * az + s * ay, t * ay * az - s * ax, t * az * az + c
        ];
        const m = this.rot, o = new Float32Array(9);
        for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) {
            o[col * 3 + row] = R[row] * m[col * 3] + R[3 + row] * m[col * 3 + 1] + R[6 + row] * m[col * 3 + 2];
        }
        // re-ortonormaliza (Gram-Schmidt) para não acumular erro
        const norm = (i) => { const l = Math.hypot(o[i], o[i + 1], o[i + 2]); o[i] /= l; o[i + 1] /= l; o[i + 2] /= l; };
        norm(0);
        const d = o[0] * o[3] + o[1] * o[4] + o[2] * o[5];
        o[3] -= d * o[0]; o[4] -= d * o[1]; o[5] -= d * o[2];
        norm(3);
        o[6] = o[1] * o[5] - o[2] * o[4];
        o[7] = o[2] * o[3] - o[0] * o[5];
        o[8] = o[0] * o[4] - o[1] * o[3];
        this.rot = o;
    }
}
