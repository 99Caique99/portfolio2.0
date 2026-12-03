// Olho a partir de uma foto real, animado no shader:
// a íris se desloca dentro da abertura (warp com queda suave até as pálpebras),
// a pupila dilata e contrai (warp radial), a pálpebra superior desce para piscar
// (a faixa de pele acima da borda é esticada) e um brilho acompanha a luz.
import { createContext, createProgram, createTarget, resizeTarget, createTexture, draw, uploadImage } from '../gl/gl.js';
import { POST } from './shaders.js';

const PHOTO = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uPhoto;
uniform vec2 uRes;          // buffer em px
uniform vec2 uImg;          // tamanho da foto em px
uniform vec2 uAnchor;       // ponto da foto (px) que fica em uEyePos
uniform vec2 uEyePos;       // posição na tela (unidades de altura, centro = 0)
uniform float uScale;       // px da foto por unidade de altura da tela

uniform vec3 uIris;         // x, y, raio (px)
uniform float uPupil0;      // raio da pupila na foto (px)
uniform float uPupil;       // raio desejado da pupila (px)
uniform vec4 uCorners;      // canto interno xy, canto externo xy (px)
uniform vec3 uUpper;        // altura, expoente, assimetria
uniform vec3 uLower;
uniform float uLidBand;     // altura da faixa da pálpebra superior (px)
uniform vec2 uGaze;         // deslocamento da íris (px)
uniform float uBlink;
uniform vec2 uLight;        // luz na tela (unidades de altura)
uniform float uLightI;
uniform float uDebug;
uniform float uOpacity;     // o olho some no fundo (cenas)
uniform vec3 uBg;           // cor do fundo da página (sRGB)
uniform sampler2D uScreen;  // captura do projeto ativo (cena 03)
uniform float uScreenMix;

// Sistema de coordenadas da abertura: s de -1 (canto interno) a 1 (externo), h perpendicular (px, + para cima)
vec2 frame(vec2 px, out float halfLen) {
    vec2 a = uCorners.xy, b = uCorners.zw;
    vec2 mid = 0.5 * (a + b);
    vec2 ax = b - a;
    halfLen = 0.5 * length(ax);
    vec2 dir = ax / (2.0 * halfLen);
    vec2 nrm = vec2(dir.y, -dir.x);          // aponta para cima na imagem (y para baixo)
    if (nrm.y > 0.0) nrm = -nrm;
    vec2 d = px - mid;
    return vec2(dot(d, dir) / halfLen, dot(d, nrm));
}
float lidCurve(float s, vec3 p) {
    float t = max(1.0 - s * s, 0.0);
    return p.x * pow(t, p.y) * (1.0 + p.z * s);
}
vec2 unframe(vec2 sh) {
    vec2 a = uCorners.xy, b = uCorners.zw;
    vec2 mid = 0.5 * (a + b);
    vec2 ax = b - a;
    float halfLen = 0.5 * length(ax);
    vec2 dir = ax / (2.0 * halfLen);
    vec2 nrm = vec2(dir.y, -dir.x);
    if (nrm.y > 0.0) nrm = -nrm;
    return mid + dir * sh.x * halfLen + nrm * sh.y;
}

float insideAt(vec2 px) {
    float hl;
    vec2 sh = frame(px, hl);
    float up = lidCurve(sh.x, uUpper), lo = -lidCurve(sh.x, uLower);
    return -min(min(up - sh.y, sh.y - lo), (1.0 - abs(sh.x)) * hl);
}

vec3 photo(vec2 px) { vec2 uv = px / uImg; return pow(texture(uPhoto, vec2(uv.x, 1.0 - uv.y)).rgb, vec3(2.2)); }
// Fora da foto a pele continua: a borda mais próxima, muito desfocada (só cor e luz, sem detalhes repetidos)
vec3 photoSoft(vec2 px, float lod) {
    vec2 uv = clamp(px / uImg, 0.01, 0.99);
    return pow(textureLod(uPhoto, vec2(uv.x, 1.0 - uv.y), lod).rgb, vec3(2.2));
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
    vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
    vec2 px = uAnchor + vec2(p.x - uEyePos.x, -(p.y - uEyePos.y)) * uScale;

    float halfLen;
    vec2 sh = frame(px, halfLen);
    float up = lidCurve(sh.x, uUpper);
    float lo = -lidCurve(sh.x, uLower);
    // distância (px) até a borda da abertura, negativa dentro
    float inside = -min(min(up - sh.y, sh.y - lo), (1.0 - abs(sh.x)) * halfLen);

    // ---------- Piscar: a borda superior desce até a inferior ----------
    // A borda e os cílios descem inteiros; só a pele acima deles estica.
    float upB = mix(up, lo + 1.5, uBlink);
    float drop = up - upB;
    float lashH = uLidBand * 0.5;
    vec2 src = px;
    bool lid = false;
    float sCl = clamp(sh.x, -1.0, 1.0);
    if (drop > 0.01 && abs(sh.x) < 1.15 && sh.y > upB && sh.y < up + uLidBand) {
        float sy;
        if (sh.y < upB + lashH) sy = sh.y + drop;                       // borda e cílios: translação
        else {
            float k = (sh.y - (upB + lashH)) / max(up + uLidBand - (upB + lashH), 1.0);
            sy = up + lashH + k * (uLidBand - lashH);                   // pele: estica
        }
        // perto dos cantos o efeito some
        float fall = smoothstep(1.15, 0.85, abs(sh.x));
        src = unframe(vec2(sh.x, mix(sh.y, sy, fall)));
        lid = sh.y < up + 0.5 || fall > 0.0;
        lid = true;
    }

    // ---------- Olhar e pupila (só dentro da abertura, fora da pálpebra) ----------
    vec3 col;
    float open = smoothstep(0.0, 6.0, -inside);
    bool eyeVis = !(lid && sh.y > upB) && inside < 18.0;   // borda macia: o globo entra um pouco sob a pálpebra
    if (eyeVis) {
        float R = uIris.z;
        // camada 1: esclera limpa, recriada a partir das laterais da própria foto
        float sL = -(R / halfLen) - 0.08, sR = (R / halfLen) + 0.08;
        vec3 scl = photo(px);
        float synth = smoothstep(sL - 0.12, sL, sh.x) * smoothstep(sR + 0.12, sR, sh.x);
        if (synth > 0.0) {
            // longe dos cílios e com média de 3 amostras para não riscar
            float hn = mix(0.2, 0.75, clamp((sh.y - lo) / max(up - lo, 1.0), 0.0, 1.0));
            float upL = lidCurve(sL, uUpper), loL = -lidCurve(sL, uLower);
            float upR = lidCurve(sR, uUpper), loR = -lidCurve(sR, uLower);
            float dL = (upL - loL) * 0.06, dR = (upR - loR) * 0.06;
            float yL = mix(loL, upL, hn), yR = mix(loR, upR, hn);
            vec3 cL = (photo(unframe(vec2(sL, yL))) + photo(unframe(vec2(sL - 0.03, yL + dL))) + photo(unframe(vec2(sL - 0.06, yL - dL)))) / 3.0;
            vec3 cR = (photo(unframe(vec2(sR, yR))) + photo(unframe(vec2(sR + 0.03, yR + dR))) + photo(unframe(vec2(sR + 0.06, yR - dR)))) / 3.0;
            vec3 syn = mix(cL, cR, smoothstep(0.0, 1.0, clamp((sh.x - sL) / (sR - sL), 0.0, 1.0)));
            scl = mix(scl, syn, synth);
        }
        // camada 2: a íris da foto, deslocada inteira, com a pupila redimensionada
        vec2 rel = px - uGaze - uIris.xy;
        float r = length(rel);
        float p0 = uPupil0, p1 = uPupil;
        float rs = r < p1 ? r * p0 / p1 : (r < R ? p0 + (r - p1) * (R - p0) / (R - p1) : r);
        vec3 iri = photo(uIris.xy + rel / max(r, 1e-4) * rs);
        // anel do limbo: a borda da íris escurece antes de virar esclera
        iri *= mix(0.6, 1.0, smoothstep(R * 1.0, R * 0.86, r));
        float a = smoothstep(R * 1.01, R * 0.95, r);
        // sombra suave do limbo sobre a esclera
        scl *= 1.0 - 0.25 * smoothstep(R * 1.25, R * 1.0, r) * (1.0 - a);
        col = mix(scl, iri, a);
        // a pálpebra superior faz sombra no globo
        col *= mix(0.6, 1.0, smoothstep(0.0, R * 0.3, up - sh.y));
        // e a inferior também, de leve (a borda úmida não é um corte reto)
        col *= mix(0.72, 1.0, smoothstep(0.0, R * 0.14, sh.y - lo));
        col = mix(photo(src), col, smoothstep(18.0, -12.0, inside));
    } else {
        col = photo(src);
    }


    if (lid && sh.y > upB) {
        // pálpebra descendo: leve volume convexo
        float k = clamp((sh.y - upB) / max(drop + lashH, 1.0), 0.0, 1.0);
        float lm = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(lm), col, 0.7);
        col *= (0.85 + 0.15 * sin(k * 3.14159)) * mix(0.75, 1.0, smoothstep(0.0, 0.25, k));
    } else if (eyeVis && drop > 0.01) {
        // sombra da pálpebra que desce sobre o olho
        col *= mix(0.4, 1.0, smoothstep(0.0, uLidBand * 0.6, upB - sh.y));
    }
    lid = lid && sh.y > upB;

    // ---------- A pele além do recorte da foto ----------
    vec2 e = (px / uImg - 0.5) * 2.0;
    vec2 fora = max(abs(e) - 1.0, 0.0);
    float borda = smoothstep(0.0, 0.18, 1.0 - abs(e.x)) * smoothstep(0.0, 0.26, 1.0 - abs(e.y));
    if (borda < 1.0) {
        float lod = 3.5 + 2.0 * clamp(length(fora) * 2.0, 0.0, 1.0);   // pouco desfoque: amostra só a faixa de pele da borda, sem puxar o branco do olho
        vec3 pele = photoSoft(px, lod);
        // poros: ruído fino para a pele desfocada não parecer plástico
        float g = hash(floor(px * 0.35)) - 0.5;
        pele *= (1.0 + g * 0.05) * mix(0.75, 0.4, clamp(length(fora) * 3.0, 0.0, 1.0));
        col = mix(pele, col, borda);
    }
    {
        // luz baixa: a pele escurece conforme se afasta da abertura do olho (sem anel claro na borda)
        float longe = max(inside, 0.0) / uIris.z;
        col *= mix(0.06, 1.0, exp(-longe * longe * 5.0));
        vec2 dc = (px - uIris.xy - vec2(halfLen * 0.12, 0.0)) / vec2(halfLen * 1.1, uIris.z * 1.9);
        col *= mix(0.25, 1.0, exp(-dot(dc, dc) * 1.2));
    }

    // ---------- Luz de quem visita ----------
    vec2 lpx = uAnchor + vec2(uLight.x - uEyePos.x, -(uLight.y - uEyePos.y)) * uScale;
    float dl = length(px - lpx) / uScale;
    col *= 0.78 + 0.45 * uLightI * exp(-dl * dl * 2.2);
    // catchlight na córnea, deslocado na direção da luz
    if (eyeVis) {
        vec2 c1 = uIris.xy + uGaze;
        vec2 toL = lpx - c1;
        vec2 spot = c1 + toL / (length(toL) + uIris.z * 3.0) * uIris.z * 0.55;
        float g = length(px - spot) / uIris.z;
        col += vec3(1.0, 0.98, 0.95) * uLightI * (smoothstep(0.055, 0.035, g) * 2.5 + exp(-g * g * 60.0) * 0.25) * open;
    }

    // ---------- Cena 03: a captura do projeto refletida na córnea ----------
    if (eyeVis && uScreenMix > 0.001) {
        vec2 c1 = uIris.xy + uGaze;
        vec2 rel = (px - c1) / uIris.z;
        float rr = dot(rel, rel);
        // imagem pequena, espelhada e curvada pela esfera
        vec2 suv = rel / (0.62 * (1.0 + 0.55 * rr));
        suv = vec2(0.5 - suv.x * 0.5, 0.5 - suv.y * 0.5 * 1.45);
        float inside2 = step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0);
        vec3 scr = pow(texture(uScreen, suv).rgb, vec3(2.2));
        float fres = 0.14 + 0.32 * rr;
        float m = inside2 * smoothstep(1.0, 0.86, sqrt(rr)) * fres * uScreenMix * open;
        col += scr * m * 1.4;
    }

    // ---------- Some no escuro: vinheta dentro da própria foto ----------
    // o rosto some no escuro bem longe do olho, sem recorte visível
    float fade = 1.0 - smoothstep(0.45, 1.6, length(e * vec2(0.8, 1.0)));
    fade = fade * fade * (3.0 - 2.0 * fade);
    // gradação mais fria: a pele perde saturação, o azul fica
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, 0.8) * vec3(0.97, 0.99, 1.02);

    // grade de depuração: curvas das pálpebras e íris
    if (uDebug > 0.5) {
        float lw = uScale / uRes.y * 1.5;
        float a1 = smoothstep(lw * 2.0, 0.0, abs(sh.y - up)) + smoothstep(lw * 2.0, 0.0, abs(sh.y - lo));
        float a2 = smoothstep(lw * 2.0, 0.0, abs(length(px - uIris.xy) - uIris.z)) + smoothstep(lw * 2.0, 0.0, abs(length(px - uIris.xy) - uPupil0));
        col = mix(col, vec3(1.0, 0.2, 0.1), clamp(a1, 0.0, 1.0) * step(abs(sh.x), 1.0));
        col = mix(col, vec3(0.1, 1.0, 0.4), clamp(a2, 0.0, 1.0));
    }

    col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
    col = pow(col, vec3(1.0 / 2.2));
    // funde com a cor exata do fundo da página
    col = mix(uBg, col, fade * uOpacity);
    outColor = vec4(col, 1.0);
}`;

export class PhotoEyeRenderer {
    constructor(canvas, { preserve = false } = {}) {
        this.canvas = canvas;
        this.gl = createContext(canvas, { preserveDrawingBuffer: preserve });
    }
    get supported() { return !!this.gl; }

    async init(image, config) {
        const gl = this.gl;
        const [prog, post] = await Promise.all([createProgram(gl, PHOTO), createProgram(gl, POST)]);
        this.prog = prog;
        this.post = post;
        this.tex = createTexture(gl, 1, 1);
        uploadImage(gl, this.tex, image);
        this.img = [image.naturalWidth || image.width, image.naturalHeight || image.height];
        this.config = config;
        this.frame = createTarget(gl, 2, 2);
        this.screen = createTexture(gl, 1, 1);
    }

    setScreen(source) { uploadImage(this.gl, this.screen, source); }

    resize(cssW, cssH, dpr, scale) {
        const w = Math.max(2, Math.round(cssW * dpr));
        const h = Math.max(2, Math.round(cssH * dpr));
        if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
        this.frame = resizeTarget(this.gl, this.frame, Math.round(w * scale), Math.round(h * scale));
    }
    get bufferSize() { return [this.frame.w, this.frame.h]; }

    render(s) {
        const gl = this.gl, c = this.config, u = this.prog.uniforms;
        gl.useProgram(this.prog.prog);
        gl.uniform2f(u.uRes, this.frame.w, this.frame.h);
        gl.uniform2f(u.uImg, this.img[0], this.img[1]);
        gl.uniform2f(u.uAnchor, c.iris.x, c.iris.y);
        gl.uniform2f(u.uEyePos, s.offset[0], s.offset[1]);
        gl.uniform1f(u.uScale, s.scale);
        gl.uniform3f(u.uIris, c.iris.x, c.iris.y, c.iris.r);
        gl.uniform1f(u.uPupil0, c.pupil);
        gl.uniform1f(u.uPupil, s.pupilPx);
        gl.uniform4f(u.uCorners, c.inner[0], c.inner[1], c.outer[0], c.outer[1]);
        gl.uniform3f(u.uUpper, c.upper.h, c.upper.p, c.upper.skew);
        gl.uniform3f(u.uLower, c.lower.h, c.lower.p, c.lower.skew);
        gl.uniform1f(u.uLidBand, c.lidBand);
        gl.uniform2f(u.uGaze, s.gazePx[0], s.gazePx[1]);
        gl.uniform1f(u.uBlink, s.blink);
        gl.uniform2f(u.uLight, s.light[0], s.light[1]);
        gl.uniform1f(u.uLightI, s.lightI);
        gl.uniform1f(u.uDebug, s.debug ? 1 : 0);
        gl.uniform1f(u.uOpacity, s.opacity == null ? 1 : s.opacity);
        const bg = s.bg || [10 / 255, 14 / 255, 21 / 255];
        gl.uniform3f(u.uBg, bg[0], bg[1], bg[2]);
        gl.uniform1f(u.uScreenMix, s.screenMix || 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.screen); gl.uniform1i(u.uScreen, 1);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(u.uPhoto, 0);
        draw(gl, this.frame, this.frame.w, this.frame.h);

        const p = this.post.uniforms;
        gl.useProgram(this.post.prog);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.frame.tex); gl.uniform1i(p.uSrc, 0);
        gl.uniform2f(p.uRes, this.canvas.width, this.canvas.height);
        gl.uniform1f(p.uTime, s.time);
        gl.uniform1f(p.uGrain, s.grain);
        gl.uniform1f(p.uBlur, s.blur);
        gl.uniform1f(p.uNoise, s.noise);
        draw(gl, null, this.canvas.width, this.canvas.height);
    }
}
