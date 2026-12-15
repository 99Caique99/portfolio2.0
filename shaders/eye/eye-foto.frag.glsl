// ==========================================================================
// Olho-relógio fotográfico (abertura do "Órbita")
// Base: a foto real de olho azul (assets/olho-real.webp). Tudo o que se mexe
// sai da própria foto, para não ter "cara de render":
//  - os anéis da íris são as fibras reais da foto girando em sentidos opostos
//  - a pupila vira um diafragma escuro de lâminas
//  - ponteiros, 60 marcas e 12 índices ficam por baixo do reflexo da córnea
//  - olhar, piscar e pele fora do recorte vêm do protótipo "O olho" (03/12)
// Coordenadas "px" = pixels da foto (y para baixo).
// ==========================================================================
precision highp float;

uniform sampler2D uPhoto;
uniform vec2  uRes;
uniform vec2  uImg;
uniform vec2  uAnchor;      // ponto da foto no centro de uEyePos
uniform vec2  uEyePos;
uniform float uScale;       // px da foto por unidade de altura da tela
uniform vec3  uIris;        // x, y, raio
uniform vec4  uCorners;
uniform vec3  uUpper;
uniform vec3  uLower;
uniform float uLidBand;
uniform vec2  uGaze;        // deslocamento da íris (px)
uniform float uBlink;
uniform vec2  uLight;       // cursor (unidades de altura)
uniform float uLightI;
uniform float uTime;
uniform float uAperture;
uniform float uDilate;
uniform float uZoom;
uniform float uLock;
uniform float uIntro;
uniform float uFade;        // 0..1 a abertura some sobre a cena do globo
uniform vec4  uRings;       // externo, médio, interno, engrenagens
uniform vec3  uHands;      // horas, minutos, segundos (rad, 0 = 12h)
uniform sampler2D uDial;    // mostrador (marcas, índices, números) desenhado em canvas
uniform float uBlades;
uniform float uMech;        // 0..1 quanto do mecanismo aparece
uniform float uExposure;
uniform float uGrain;
uniform vec3  cNoite;
uniform vec3  cPapel;
uniform vec3  cIris;
uniform vec3  cIrisClaro;
uniform vec3  cLatao;

varying vec2 vUv;

#define PI 3.14159265359
#define TAU 6.28318530718

vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float aa(float d, float w) { return clamp(0.5 - d / max(w, 1e-5), 0.0, 1.0); }

vec3 photo(vec2 px) { vec2 uv = px / uImg; return pow(texture2D(uPhoto, vec2(uv.x, 1.0 - uv.y)).rgb, vec3(2.2)); }
vec3 photoSoft(vec2 px, float bias) {
    vec2 uv = clamp(px / uImg, 0.01, 0.99);
    return pow(texture2D(uPhoto, vec2(uv.x, 1.0 - uv.y), bias).rgb, vec3(2.2));
}

// ---------- abertura do olho (cantos + curvas das pálpebras)
vec2 frame(vec2 px, out float halfLen) {
    vec2 a = uCorners.xy, b = uCorners.zw;
    vec2 mid = 0.5 * (a + b);
    vec2 ax = b - a;
    halfLen = 0.5 * length(ax);
    vec2 dir = ax / (2.0 * halfLen);
    vec2 nrm = vec2(dir.y, -dir.x);
    if (nrm.y > 0.0) nrm = -nrm;
    vec2 d = px - mid;
    return vec2(dot(d, dir) / halfLen, dot(d, nrm));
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
float lidCurve(float s, vec3 p) {
    float t = max(1.0 - s * s, 0.0);
    return p.x * pow(t, p.y) * (1.0 + p.z * s);
}

// distância (px) até a borda da abertura, negativa dentro
float insideAt(vec2 px) {
    float hl;
    vec2 sh = frame(px, hl);
    float up = lidCurve(sh.x, uUpper), lo = -lidCurve(sh.x, uLower);
    return -min(min(up - sh.y, sh.y - lo), (1.0 - abs(sh.x)) * hl);
}

// ---------- engrenagem (silhueta) para as janelas do anel médio
float gear(vec2 p, vec2 c, float r, float n, float a) {
    vec2 q = rot(a) * (p - c);
    float ang = atan(q.y, q.x);
    float len = length(q);
    float tooth = smoothstep(-0.25, 0.25, cos(ang * n)) * r * 0.14;
    float ring = max(len - (r + tooth), r * 0.74 - len);
    float seg = TAU / 5.0;
    float sa = mod(ang, seg) - seg * 0.5;
    float spokes = max(abs(sa) * len - r * 0.07, len - r * 0.78);
    return min(ring, min(spokes, len - r * 0.2));
}

// ---------- íris: fibras reais girando por anéis + mecanismo
// rel = posição relativa ao centro da íris (px, y para baixo), R = raio
vec3 irisMecanica(vec2 rel, float R, float wpx, vec2 lightDir, out float hole) {
    float r = length(rel);
    float rn = r / R;
    float w = wpx / R;                         // largura de 1 px em unidades da íris
    // ângulo de relógio: 0 em cima, sentido horário (y da foto é para baixo)
    float ang = atan(rel.x, -rel.y);

    // anéis: cada um amostra a foto girada (as fibras de verdade andam)
    float r1 = 0.50, r2 = 0.74, r3 = 0.88;
    float a = rn < r1 ? uRings.z : (rn < r2 ? uRings.y : (rn < r3 ? uRings.x : 0.0));
    a *= uMech;
    vec2 src = rot(a) * rel;
    vec3 c = photo(uIris.xy + src);
    // a amostra girada não pode trazer o reflexo da janela (que é da córnea, parado)
    // nem a pele/cílios que cobrem a íris na foto: procura outro ângulo limpo
    float bad = max(smoothstep(0.09, 0.22, luma(c)) * step(0.28, rn),
                    smoothstep(-60.0, -10.0, insideAt(uIris.xy + src)));
    if (bad > 0.0) {
        vec3 best = c; float bBad = bad;
        for (int k = 1; k < 6; k++) {
            vec2 s2 = rot(a + float(k) * TAU / 6.0) * rel;
            vec3 c2 = photo(uIris.xy + s2);
            float b2 = max(smoothstep(0.09, 0.22, luma(c2)) * step(0.28, rn),
                           smoothstep(-60.0, -10.0, insideAt(uIris.xy + s2)));
            if (b2 < bBad) { bBad = b2; best = c2; }
        }
        c = mix(c, best, bad);
    }
    float lc = luma(c);
    c *= min(1.0, 0.2 / max(lc, 1e-4));
    vec3 orig = photo(uIris.xy + rel);

    // sulcos entre os anéis (o mecanismo aparece pela separação)
    float g1 = aa(abs(rn - r1) - 0.007, w * 1.5);
    float g2 = aa(abs(rn - r2) - 0.007, w * 1.5);
    float g3 = aa(abs(rn - r3) - 0.005, w * 1.5);
    float groove = clamp(g1 + g2 + g3, 0.0, 1.0) * uMech;
    c *= 1.0 - 0.8 * groove;
    // aro de latão polido entre o anel médio e o externo
    float aro = aa(abs(rn - r2 - 0.012) - 0.004, w * 1.5);
    // fio de luz na borda de cada sulco (lado da luz)
    float lit = 0.5 + 0.5 * dot(normalize(rel + 1e-4), lightDir);
    float edge = aa(abs(rn - r1 - 0.009) - 0.0015, w * 1.5) + aa(abs(rn - r2 - 0.009) - 0.0015, w * 1.5);
    c += lin(cIrisClaro) * 0.12 * edge * (0.3 + lit) * uMech;
    c = mix(c, mix(lin(cLatao), lin(cPapel), 0.2) * (0.25 + 0.6 * lit), aro * uMech);

    // janelas no anel médio com engrenagens (bem discretas, quase no escuro)
    float aM = ang - uRings.y * uMech;
    float win = smoothstep(0.0, 0.05, cos(aM * 3.0) - 0.55) * aa(abs(rn - 0.62) - 0.088, w * 2.0) * uMech;
    if (win > 0.0) {
        vec2 pg = vec2(sin(ang), -cos(ang)) * rn;
        float d = 1e3;
        for (int i = 0; i < 3; i++) {
            float fi = float(i);
            // as engrenagens andam junto com as janelas do anel médio
            float pa = uRings.y * uMech + fi * TAU / 3.0;
            vec2 c1 = vec2(sin(pa + 0.06), -cos(pa + 0.06)) * 0.6;
            vec2 c2 = vec2(sin(pa - 0.2), -cos(pa - 0.2)) * 0.67;
            d = min(d, gear(pg, c1, 0.115, 18.0, uRings.w * (mod(fi, 2.0) < 0.5 ? 1.2 : -1.2) + fi));
            d = min(d, gear(pg, c2, 0.06, 10.0, -uRings.w * 2.3 + fi));
        }
        float gm = aa(d, w * 1.5);
        vec3 fundo = lin(cNoite) * 0.6 + c * 0.08;
        // aço escovado com brilho do lado da luz
        vec3 aco = mix(mix(lin(cPapel), lin(cLatao), 0.35) * 0.08, mix(lin(cPapel), lin(cLatao), 0.35) * 0.34, lit) + lin(cIrisClaro) * 0.03;
        c = mix(c, mix(fundo, aco, gm), win);
        // borda da janela (chanfro)
        c *= 1.0 - 0.5 * (1.0 - win) * smoothstep(0.0, 0.05, cos(aM * 3.0) - 0.45) * aa(abs(rn - 0.62) - 0.095, w * 2.0) * uMech;
    }

    // mostrador: 60 marcas, 12 índices em latão e 12/3/6/9 (textura de canvas, nítida em qualquer zoom)
    vec2 duv = rel / R * 0.5 + 0.5;
    vec4 dial = texture2D(uDial, vec2(duv.x, 1.0 - duv.y));
    vec3 latao = mix(lin(cLatao), lin(cPapel), 0.15);
    vec3 dialC = lin(dial.rgb) * (0.55 + 0.75 * lit) * (1.0 + 0.9 * uLock);
    // sombra fina do relevo das marcas
    vec4 dialS = texture2D(uDial, vec2(duv.x - 0.004, 1.0 - duv.y + 0.005));
    c *= 1.0 - 0.45 * dialS.a * uMech;
    c = mix(c, dialC, dial.a * uMech);

    // diafragma no lugar da pupila
    float N = uBlades;
    float holeR = mix(0.10, 0.27, uAperture);
    holeR = mix(holeR, 0.97, uDilate);
    float seg = TAU / N;
    float rotB = -uAperture * 1.3 - uDilate * 0.8;
    float aa2 = mod(ang - rotB, seg) - seg * 0.5;
    float poly = mix(holeR * cos(seg * 0.5) / cos(aa2), holeR, 0.65);
    float housing = 0.30;
    if (rn < housing + 0.02) {
        float tSeam = (ang - acos(clamp(poly / max(rn, 1e-4), -1.0, 1.0)) - rotB) * N / TAU;
        float id = mod(floor(tSeam), N);
        float seam = abs(fract(tSeam) - 0.5);
        // lâminas quase pretas, com um brilho frio que muda de lâmina para lâmina
        vec3 blade = vec3(0.010, 0.012, 0.016) * (0.7 + 0.6 * hash(vec2(id, 4.0)));
        blade += lin(cIrisClaro) * 0.012 * pow(max(0.0, cos(ang - 2.4 - id * 0.3)), 6.0);
        blade *= 1.0 - 0.7 * smoothstep(0.5 - 0.03 / max(rn, 0.06), 0.5, seam);
        float inH = smoothstep(housing + 0.015, housing - 0.01, rn);
        c = mix(c, blade, inH * uMech + (1.0 - uMech) * smoothstep(0.27, 0.24, rn));
    }
    hole = aa(rn - poly, w * 3.0 + 0.006);
    float sobre = 0.0;

    // ponteiros saindo do centro da pupila (horas, minutos e segundos), com cubo e sombra
    float hand = 1e3, shadow = 1e3, sec = 1e3, secS = 1e3;
    vec2 q = rel / R;
    for (int i = 0; i < 3; i++) {
        float ah = i == 0 ? uHands.x : (i == 1 ? uHands.y : uHands.z);
        float len = i == 0 ? 0.56 : (i == 1 ? 0.84 : 0.9);
        float tail = i == 2 ? 0.22 : 0.1;
        float wid = i == 0 ? 0.026 : (i == 1 ? 0.017 : 0.0045);
        vec2 dir = vec2(sin(ah), -cos(ah));
        vec2 nrm = vec2(-dir.y, dir.x);
        for (int sdw = 0; sdw < 2; sdw++) {
            vec2 qq = sdw == 0 ? q : q - vec2(0.014, 0.02);
            float along = dot(qq, dir);
            // lança: larga no meio, fina na ponta e na cauda
            float taper = wid * (1.0 - smoothstep(len * 0.6, len, along) * 0.85) * (along < 0.0 ? 0.8 : 1.0);
            float dh = max(abs(dot(qq, nrm)) - taper, max(-tail - along, along - len));
            if (i == 2) dh = min(dh, length(qq + dir * (tail - 0.03)) - 0.022);  // contrapeso
            if (i < 2) { if (sdw == 0) hand = min(hand, dh); else shadow = min(shadow, dh); }
            else { if (sdw == 0) sec = dh; else secS = dh; }
        }
    }
    float hub = length(q) - 0.05;
    shadow = min(shadow, min(secS, length(q - vec2(0.014, 0.02)) - 0.05));
    c *= 1.0 - 0.55 * aa(shadow, w * 6.0) * uMech;
    float sheen = pow(max(0.0, dot(normalize(rel + 1e-4), -lightDir)), 2.0);
    vec3 brass = latao * (0.35 + 0.55 * sheen + 0.25 * lit) * (1.0 + 0.6 * uLock);
    c = mix(c, brass, aa(hand, w * 1.2) * uMech);
    c = mix(c, lin(cIrisClaro) * 0.85, aa(sec, w * 1.2) * uMech);
    c = mix(c, latao * (0.5 + 0.6 * lit), aa(hub, w * 1.2) * uMech);
    c = mix(c, lin(cIrisClaro) * 1.2, aa(length(q) - 0.016, w * 1.2) * uMech);
    // os ponteiros ficam por cima da pupila (o "outro lado" só aparece entre eles)
    sobre = max(max(aa(hand, w * 1.2), aa(sec, w * 1.2)), aa(hub, w * 1.2)) * uMech * (1.0 - uDilate);
    hole *= 1.0 - sobre;

    // o reflexo da córnea da foto fica por cima de tudo (ele está na superfície)
    float hl = smoothstep(0.16, 0.42, luma(orig)) * step(0.28, rn);
    c = mix(c, max(c, orig), hl);
    return c;
}

// ---------- cílios nítidos por cima dos da foto (que estão fora de foco)
// cada fio sai da borda da pálpebra, sobe curvando para fora e afina até a ponta.
// X, Y em px no sistema da abertura (X ao longo dos cantos, Y para cima).
float cilios(vec2 P, float halfLen, float blink, float wpx, bool superior, out float realce) {
    realce = 0.0;
    float N = superior ? 120.0 : 70.0;
    float s0 = P.x / halfLen;
    float acc = 0.0;
    float di = 1.84 / N;
    float baseI = floor((s0 + 0.92) / di);
    for (int k = -9; k <= 9; k++) {
        float i = baseI + float(k) - (superior ? sign(s0) * 3.0 : sign(s0) * 2.0);
        if (i < 0.0 || i >= N) continue;
        float h1 = hash(vec2(i, superior ? 11.0 : 29.0));
        float h2 = hash(vec2(i, superior ? 5.0 : 41.0));
        float h3 = hash(vec2(i, superior ? 17.0 : 3.0));
        float si = -0.92 + (i + 0.5 + (h1 - 0.5) * 0.8) * di;
        float bell = max(1.0 - si * si, 0.0);
        float ys;
        if (superior) ys = mix(lidCurve(si, uUpper), -lidCurve(si, uLower) + 1.5, blink) + 6.0;
        else ys = -lidCurve(si, uLower) - 4.0;
        vec2 root = vec2(si * halfLen, ys);
        // inclinação para fora (mais nos cantos) + variação de cada fio
        float tilt = si * (superior ? 0.75 : 0.6) + (h2 - 0.5) * 0.35;
        vec2 dir = superior ? vec2(sin(tilt), cos(tilt)) : vec2(sin(tilt), -cos(tilt));
        // pálpebra fechada: os cílios de cima apontam para baixo
        if (superior) dir = normalize(vec2(dir.x, mix(dir.y, -0.55, blink)));
        vec2 nrm = vec2(dir.y, -dir.x) * sign(si + 1e-3) * (superior ? 1.0 : -1.0);
        float L = (superior ? mix(95.0, 185.0, h3) : mix(35.0, 85.0, h3)) * (0.35 + 0.65 * bell);
        float curv = (superior ? 0.42 : 0.18) * (0.6 + 0.8 * h1);
        vec2 v = P - root;
        float t = clamp(dot(v, dir) / L, 0.0, 1.0);
        vec2 pt = root + dir * t * L + nrm * curv * t * t * L;
        float d = length(P - pt);
        float th = mix(superior ? 3.4 : 2.2, 0.5, pow(t, 0.8)) * (0.75 + 0.5 * h2);
        float a = aa(d - th, wpx * 1.1 + 0.6) * (superior ? 1.0 : 0.75) * smoothstep(1.0, 0.0, t * 0.15);
        acc = max(acc, a);
        // brilho fino ao longo do fio (o cabelo reflete a janela)
        realce = max(realce, a * smoothstep(0.2, 0.6, t) * (1.0 - t) * h1);
    }
    return acc;
}

// pontos dentro da pupila que se afastam durante a travessia
vec3 stars(vec2 p, float k, float px) {
    vec3 acc = vec3(0.0);
    for (int l = 0; l < 2; l++) {
        float esc = (l == 0 ? 26.0 : 48.0) / k;
        vec2 uv = p * esc;
        vec2 id = floor(uv);
        vec2 f = fract(uv) - 0.5;
        float h = hash(id + float(l) * 17.0);
        vec2 o = vec2(hash(id + 7.1), hash(id + 3.7)) - 0.5;
        float r = length(f - o * 0.7) / esc;
        acc += mix(lin(cPapel), lin(cIrisClaro), hash(id + 1.3)) * smoothstep(px * 1.6, px * 0.4, r) * step(0.82, h) * (l == 0 ? 1.2 : 0.6);
    }
    return acc;
}

void main() {
    vec2 frag = vUv * uRes;
    vec2 p = (frag - 0.5 * uRes) / uRes.y;
    float pxs = 1.0 / uRes.y;

    // zoom exponencial: a velocidade aparente fica constante (o linear parece acelerar no fim)
    float zoomE = uZoom;
    float scale = uScale * pow(0.012, zoomE);
    vec2 anchor = mix(uAnchor, uIris.xy + uGaze, zoomE);
    vec2 px = anchor + vec2(p.x - uEyePos.x, -(p.y - uEyePos.y)) * scale;
    float wpx = scale * pxs;   // 1 px da tela em px da foto

    float halfLen;
    vec2 sh = frame(px, halfLen);
    float up = lidCurve(sh.x, uUpper);
    float lo = -lidCurve(sh.x, uLower);
    float inside = -min(min(up - sh.y, sh.y - lo), (1.0 - abs(sh.x)) * halfLen);

    // ---------- piscar: borda e cílios descem, a pele acima estica
    float blink = max(uBlink, 1.0 - uIntro);
    float upB = mix(up, lo + 1.5, blink);
    float drop = up - upB;
    float lashH = uLidBand * 0.5;
    vec2 src = px;
    bool lid = false;
    if (drop > 0.01 && abs(sh.x) < 1.15 && sh.y > upB && sh.y < up + uLidBand) {
        float sy;
        if (sh.y < upB + lashH) sy = sh.y + drop;
        else {
            float k = (sh.y - (upB + lashH)) / max(up + uLidBand - (upB + lashH), 1.0);
            sy = up + lashH + k * (uLidBand - lashH);
        }
        float fall = smoothstep(1.15, 0.85, abs(sh.x));
        src = unframe(vec2(sh.x, mix(sh.y, sy, fall)));
        lid = true;
    }

    vec2 lpx = anchor + vec2(uLight.x - uEyePos.x, -(uLight.y - uEyePos.y)) * scale;
    vec2 lightDir = normalize(lpx - (uIris.xy + uGaze) + 1e-3);

    vec3 col;
    float holeM = 0.0;
    float open = smoothstep(0.0, 6.0, -inside);
    bool eyeVis = !(lid && sh.y > upB) && inside < 18.0;
    if (eyeVis) {
        float R = uIris.z;
        // esclera limpa, recriada das laterais da própria foto (a íris pode andar)
        float sL = -(R / halfLen) - 0.08, sR = (R / halfLen) + 0.08;
        vec3 scl = photo(px);
        float synth = smoothstep(sL - 0.12, sL, sh.x) * smoothstep(sR + 0.12, sR, sh.x);
        if (synth > 0.0) {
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
        vec2 rel = px - uGaze - uIris.xy;
        float r = length(rel);
        vec3 iri = irisMecanica(rel, R, wpx, lightDir, holeM);
        iri *= mix(0.6, 1.0, smoothstep(R * 1.0, R * 0.86, r));
        float a = smoothstep(R * 1.01, R * 0.95, r);
        scl *= 1.0 - 0.25 * smoothstep(R * 1.25, R * 1.0, r) * (1.0 - a);
        col = mix(scl, iri, a);
        // pupila dilatada além da íris: cobre a esclera também
        holeM *= a;
        col *= mix(0.6, 1.0, smoothstep(0.0, R * 0.3, up - sh.y));
        col *= mix(0.72, 1.0, smoothstep(0.0, R * 0.14, sh.y - lo));
        col = mix(photo(src), col, smoothstep(18.0, -12.0, inside));
    } else {
        col = photo(src);
    }

    if (lid && sh.y > upB) {
        float k = clamp((sh.y - upB) / max(drop + lashH, 1.0), 0.0, 1.0);
        float lm = luma(col);
        col = mix(vec3(lm), col, 0.7);
        col *= (0.85 + 0.15 * sin(k * PI)) * mix(0.75, 1.0, smoothstep(0.0, 0.25, k));
    } else if (eyeVis && drop > 0.01) {
        col *= mix(0.4, 1.0, smoothstep(0.0, uLidBand * 0.6, upB - sh.y));
    }

    // ---------- cílios (de cima acompanham o piscar)
    {
        vec2 P = vec2(sh.x * halfLen, sh.y);
        float realce;
        float ciU = 0.0, ciL = 0.0;
        if (abs(sh.x) < 1.08 && sh.y > upB - 60.0 && sh.y < up + 260.0) ciU = cilios(P, halfLen, blink, wpx, true, realce);
        float realceL;
        if (abs(sh.x) < 1.0 && sh.y < lo + 30.0 && sh.y > lo - 110.0) ciL = cilios(P, halfLen, blink, wpx, false, realceL);
        vec3 fio = vec3(0.016, 0.011, 0.009);
        col = mix(col, fio + vec3(0.06, 0.05, 0.045) * realce, ciU * 0.92 * (1.0 - zoomE));
        col = mix(col, fio * 1.6, ciL * 0.7 * (1.0 - zoomE));
    }

    // ---------- pele além do recorte da foto
    vec2 e = (px / uImg - 0.5) * 2.0;
    vec2 fora = max(abs(e) - 1.0, 0.0);
    float borda = smoothstep(0.0, 0.18, 1.0 - abs(e.x)) * smoothstep(0.0, 0.26, 1.0 - abs(e.y));
    if (borda < 1.0) {
        float bias = 3.5 + 2.0 * clamp(length(fora) * 2.0, 0.0, 1.0);
        vec3 pele = photoSoft(px, bias);
        float g = hash(floor(px * 0.35)) - 0.5;
        pele *= (1.0 + g * 0.05) * mix(0.75, 0.4, clamp(length(fora) * 3.0, 0.0, 1.0));
        col = mix(pele, col, borda);
    }
    {
        // luz baixa: a pele cai no escuro longe da abertura
        float longe = max(inside, 0.0) / uIris.z;
        col *= mix(0.06, 1.0, exp(-longe * longe * 5.0));
        vec2 dc = (px - uIris.xy - vec2(halfLen * 0.12, 0.0)) / vec2(halfLen * 1.1, uIris.z * 1.9);
        col *= mix(0.25, 1.0, exp(-dot(dc, dc) * 1.2));
    }

    // ---------- luz de quem visita (o cursor) e catchlight que acompanha
    float dl = length(px - lpx) / scale;
    col *= 0.8 + 0.4 * uLightI * exp(-dl * dl * 2.2);
    if (eyeVis) {
        vec2 c1 = uIris.xy + uGaze;
        vec2 toL = lpx - c1;
        vec2 spot = c1 + toL / (length(toL) + uIris.z * 3.0) * uIris.z * 0.55;
        float g = length(px - spot) / uIris.z;
        col += mix(vec3(1.0), lin(cIrisClaro), 0.3) * uLightI * (smoothstep(0.05, 0.03, g) * 1.6 + exp(-g * g * 60.0) * 0.2) * open * (1.0 - zoomE);
    }

    // ---------- pupila: o outro lado
    vec3 inside3 = stars(p, 1.0 + uZoom * 1.5, pxs) * smoothstep(0.1, 0.8, uDilate);
    col = mix(col, inside3, holeM);

    // ---------- gradação fria + fundo da página
    float fade = 1.0 - smoothstep(0.5, 1.02, length(e * vec2(1.0, 0.92)));
    fade = fade * fade * (3.0 - 2.0 * fade);
    fade = max(fade, holeM);
    float l = luma(col);
    col = mix(vec3(l), col, 0.78) * vec3(0.96, 0.99, 1.03);
    col *= uExposure * mix(0.1, 1.0, uIntro);
    col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
    col = pow(col, vec3(1.0 / 2.2));
    col = mix(cNoite, col, fade);
    col += (hash(frag + fract(uTime) * 91.0) - 0.5) * uGrain;
    gl_FragColor = vec4(col, 1.0 - uFade);
}
