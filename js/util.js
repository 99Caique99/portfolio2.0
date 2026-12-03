// Pequenos utilitários escritos à mão (sem bibliotecas).

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Mola criticamente amortecida: chega ao alvo sem oscilar, em ~tempo segundos.
export class Mola {
    constructor(valor = 0, tempo = 0.5) {
        this.v = valor;
        this.vel = 0;
        this.omega = 4.6 / tempo;
    }
    passo(alvo, dt) {
        const w = this.omega;
        const x = this.v - alvo;
        const e = Math.exp(-w * dt);
        const temp = (this.vel + w * x) * dt;
        this.vel = (this.vel - w * temp) * e;
        this.v = alvo + (x + temp) * e;
        return this.v;
    }
    set(valor) { this.v = valor; this.vel = 0; }
}

// Progresso (0..1) de um elemento atravessando a tela: 0 quando o topo entra por baixo, 1 quando o topo chega em `fim` (fração da altura).
export function progresso(el, inicio = 1, fim = 0.4) {
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    return clamp((vh * inicio - r.top) / (vh * (inicio - fim)));
}

export const reduzido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
