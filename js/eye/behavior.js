// Comportamento do olho: saccades, microsaccades, tremor, reflexo pupilar e hippus.
// Ângulos em graus. Nada de lerp contínuo para o olhar: o olho salta e fixa.

const DEG = Math.PI / 180;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// perfil de mínimo jerk: velocidade com pico no meio, como numa saccade real
const minJerk = (t) => t * t * t * (10 - 15 * t + 6 * t * t);

// Ruído suave 1D (soma de senos com fases aleatórias)
function smoothNoise(seed) {
    const f = [0.13, 0.29, 0.47, 0.83].map((x) => x * rand(0.8, 1.2));
    const ph = f.map(() => rand(0, Math.PI * 2));
    return (t) => f.reduce((s, fr, i) => s + Math.sin(t * fr * Math.PI * 2 + ph[i] + seed) / (i + 1), 0) / 2.08;
}

export class Gaze {
    constructor() {
        this.pos = { x: 0, y: 0 };        // posição do olho sem tremor
        this.out = { x: 0, y: 0 };        // posição final (com tremor)
        this.target = { x: 0, y: 0 };
        this.state = 'fix';
        this.saccades = 0;
        this.micro = 0;
        this.nextMicro = rand(0.4, 1.5);
        this.threshold = 2.5;             // graus: abaixo disso, continua fixando
        this.enabled = true;
        this.tremorX = smoothNoise(1);
        this.tremorY = smoothNoise(2);
        this.t = 0;
    }

    setTarget(x, y) {
        this.target.x = clamp(x, -32, 32);
        this.target.y = clamp(y, -26, 26);
    }

    startSaccade(tx, ty, micro = false) {
        const dx = tx - this.pos.x, dy = ty - this.pos.y;
        const amp = Math.hypot(dx, dy);
        this.s = {
            x0: this.pos.x, y0: this.pos.y, dx, dy,
            // sequência principal: ~2,2 ms por grau + 21 ms, entre 30 e 80 ms
            dur: micro ? 0.022 : clamp(0.021 + 0.0022 * amp, 0.03, 0.08),
            over: micro ? 0 : rand(0.04, 0.09),   // leve overshoot
            t: 0
        };
        this.state = 'sacc';
        this.lastAmp = amp;
        if (micro) this.micro++; else { this.saccades++; if (this.onSaccade) this.onSaccade(amp); }
    }

    update(dt) {
        this.t += dt;
        if (!this.enabled) {
            this.out.x = this.pos.x; this.out.y = this.pos.y;
            return;
        }
        if (this.state === 'fix') {
            const far = Math.hypot(this.target.x - this.pos.x, this.target.y - this.pos.y);
            if (far > this.threshold) {
                this.startSaccade(this.target.x, this.target.y);
            } else {
                this.nextMicro -= dt;
                if (this.nextMicro <= 0) {
                    this.nextMicro = rand(0.4, 1.5);
                    const a = rand(0, Math.PI * 2), m = rand(0.1, 0.3);
                    // microsaccades tendem a corrigir de volta para o alvo
                    const bx = (this.target.x - this.pos.x) * 0.5, by = (this.target.y - this.pos.y) * 0.5;
                    this.startSaccade(this.pos.x + bx + Math.cos(a) * m, this.pos.y + by + Math.sin(a) * m, true);
                }
            }
        }
        if (this.state === 'sacc') {
            const s = this.s;
            s.t += dt / s.dur;
            const k = minJerk(Math.min(s.t, 1)) * (1 + s.over);
            this.pos.x = s.x0 + s.dx * k;
            this.pos.y = s.y0 + s.dy * k;
            if (s.t >= 1) { this.state = 'gliss'; s.g = 0; }
        } else if (this.state === 'gliss') {
            // glissade: o overshoot assenta em ~60 ms
            const s = this.s;
            s.g += dt;
            const k = 1 + s.over * Math.exp(-s.g / 0.018);
            this.pos.x = s.x0 + s.dx * k;
            this.pos.y = s.y0 + s.dy * k;
            if (s.g > 0.07) {
                this.pos.x = s.x0 + s.dx; this.pos.y = s.y0 + s.dy;
                this.state = 'fix';
            }
        }
        // tremor: oscilação mínima e contínua
        this.out.x = this.pos.x + this.tremorX(this.t * 9) * 0.05;
        this.out.y = this.pos.y + this.tremorY(this.t * 9) * 0.05;
    }

    // Matriz de rotação (local -> mundo), coluna por coluna, para o shader
    matrix() {
        const yaw = this.out.x * DEG, pitch = this.out.y * DEG;
        const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
        // R = Ry(yaw) * Rx(-pitch)
        return new Float32Array([
            cy, 0, -sy,
            -sy * sp, cp, -cy * sp,
            sy * cp, sp, cy * cp
        ]);
    }
}

export class Pupil {
    constructor() {
        this.r = 0.24;
        this.min = 0.10;
        this.max = 0.26;
        this.history = [];
        this.latency = 0.2;          // reflexo à luz com ~200 ms de atraso
        this.hippus = smoothNoise(5);
        this.hippusOn = true;
        this.t = 0;
        this.out = this.r;
    }

    // estímulo: 0 = escuro, 1 = luz forte no olho
    update(dt, stimulus, accommodation = 0) {
        this.t += dt;
        const target = this.max + (this.min - this.max) * clamp(stimulus + accommodation * 0.45, 0, 1);
        this.history.push([this.t, target]);
        while (this.history.length > 2 && this.history[1][0] <= this.t - this.latency) this.history.shift();
        const delayed = this.history[0][0] <= this.t - this.latency ? this.history[0][1] : this.history[0][1];
        // contrai em ~0,5 s, dilata em ~1,5 s
        const tau = delayed < this.r ? 0.16 : 0.5;
        this.r += (delayed - this.r) * (1 - Math.exp(-dt / tau));
        // hippus: oscilação lenta de ±3 %, sempre
        const h = this.hippusOn ? 1 + 0.03 * this.hippus(this.t * 0.6) : 1;
        this.out = clamp(this.r * h, 0.08, 0.28);
        return this.out;
    }
}

// Converte um ponto da tela (unidades de altura, relativo ao centro do olho) em ângulos de olhar.
// Usa a mesma câmera do shader: distância 4, olho de raio 1.
export function screenToGaze(px, py, radius, depth = 2.0) {
    const k = (1 / Math.sqrt(15)) / radius;
    const dx = px * k, dy = py * k, dz = -1;
    const t = (depth - 4) / dz;
    const wx = dx * t, wy = dy * t, wz = 4 + dz * t;
    const yaw = Math.atan2(wx, wz) / DEG;
    const pitch = Math.atan2(wy, Math.hypot(wx, wz)) / DEG;
    return [yaw, pitch];
}

// Piscar: fecha rápido (~80 ms), abre mais devagar (~170 ms), a cada 2–6 s.
// Às vezes pisca duas vezes; às vezes pisca junto com uma saccade grande.
export class Blink {
    constructor() {
        this.amount = 0;
        this.count = 0;
        this.enabled = true;
        this.next = rand(1.5, 4);
        this.phase = -1;
        this.double = false;
    }
    trigger() {
        if (this.phase >= 0 || !this.enabled) return;
        this.phase = 0;
        this.count++;
        this.double = Math.random() < 0.15;
    }
    update(dt) {
        if (!this.enabled) { this.amount = 0; return 0; }
        if (this.phase < 0) {
            this.next -= dt;
            if (this.next <= 0) { this.trigger(); this.next = rand(2, 6); }
            this.amount = 0;
            return 0;
        }
        this.phase += dt;
        const close = 0.08, hold = 0.04, open = 0.17;
        const t = this.phase;
        if (t < close) this.amount = Math.pow(t / close, 1.6);
        else if (t < close + hold) this.amount = 1;
        else if (t < close + hold + open) this.amount = 1 - Math.pow((t - close - hold) / open, 0.7);
        else {
            this.amount = 0;
            this.phase = -1;
            if (this.double) { this.double = false; this.next = 0.12; }
        }
        return this.amount;
    }
}
