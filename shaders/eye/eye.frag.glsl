// ==========================================================================
// Olho-relógio (abertura do "Órbita")
// Um único quad em tela cheia. Tudo é analítico (sem raymarching):
//   globo ocular (esfera r=1) + córnea (esfera menor, IOR 1.376) + plano da íris
//   + segundo plano 0,05 mais fundo com as engrenagens (paralaxe real pela refração).
// Pálpebras e moldura em espaço de tela. Cores da paleta "relojoaria noturna".
// ==========================================================================
precision highp float;

uniform vec2  uRes;        // px do buffer
uniform float uFocal;      // distância focal (ajustada pela proporção da tela)
uniform float uTime;
uniform vec2  uGaze;       // yaw, pitch (rad)
uniform float uBlink;      // 0 aberto .. 1 fechado
uniform float uAperture;   // abertura da pupila 0..1 (progresso do carregamento)
uniform float uDilate;     // 0..1 pupila cobre tudo
uniform float uZoom;       // 0..1 câmera atravessa a pupila
uniform float uLock;       // 0..1 flash do travamento
uniform float uIntro;      // 0..1 o olho "acorda" (pálpebras abrem, luz sobe)
uniform vec4  uRings;      // ângulos: externo, médio, interno, engrenagens
uniform vec2  uHands;      // ângulo das horas, minutos (rad, 0 = 12h, sentido horário)
uniform float uSeconds;    // segundos (para o satélite da moldura)
uniform float uBlades;     // número de lâminas do diafragma
uniform float uExposure;
uniform float uGrain;
uniform float uFrame;      // 0..1 moldura orbital
uniform vec3  cNoite;
uniform vec3  cGrafite;
uniform vec3  cPapel;
uniform vec3  cNevoa;
uniform vec3  cIris;
uniform vec3  cIrisClaro;
uniform vec3  cLatao;

varying vec2 vUv;

#define PI 3.14159265359
#define TAU 6.28318530718

const float IOR = 1.376;
const float RC = 0.62;        // raio da córnea
const float CZ = 0.52;        // centro da córnea no eixo z
const float ZL = 0.8519;      // z do limbo (interseção córnea x globo)
const float ZI = 0.80;        // plano da íris
const float RI = 0.50;        // raio da íris
const float ZG = 0.75;        // plano das engrenagens (mais fundo)

// ---------------------------------------------------------------- util
float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
// passo suave com largura de pixel
float aa(float d, float w) { return clamp(0.5 - d / max(w, 1e-5), 0.0, 1.0); }

float sphere(vec3 ro, vec3 rd, vec3 c, float r) {
    vec3 oc = ro - c;
    float b = dot(oc, rd);
    float h = b * b - dot(oc, oc) + r * r;
    if (h < 0.0) return -1.0;
    return -b - sqrt(h);
}

// ---------------------------------------------------------------- ambiente (reflexos)
// Estúdio escuro: uma janela retangular suave em cima à esquerda (o "catchlight"),
// um rebatedor fino embaixo à direita e um anel de luz fraca (a órbita).
vec3 env(vec3 d) {
    vec3 col = lin(cNoite) * 0.6 + lin(cGrafite) * 0.5 * smoothstep(-0.2, 0.8, d.y);
    // janela principal
    vec3 w = normalize(vec3(-0.42, 0.48, 1.0));
    vec3 wu = normalize(cross(vec3(0.0, 1.0, 0.0), w));
    vec3 wv = cross(w, wu);
    float k = dot(d, w);
    if (k > 0.0) {
        vec2 q = vec2(dot(d, wu), dot(d, wv)) / k;
        vec2 b = abs(q) - vec2(0.13, 0.09);
        float box = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.035;
        float win = smoothstep(0.035, -0.03, box);
        // softbox: mais forte em cima, cai para baixo
        win *= mix(0.55, 1.0, smoothstep(-0.12, 0.1, q.y));
        col += mix(vec3(1.0), lin(cIrisClaro), 0.45) * win * 16.0;
        col += lin(cIrisClaro) * smoothstep(0.35, 0.0, box) * 0.6;
    }
    // rebatedor
    vec3 r2 = normalize(vec3(0.6, -0.35, 1.0));
    col += lin(cIrisClaro) * pow(max(dot(d, r2), 0.0), 220.0) * 6.0;
    return col;
}

// ---------------------------------------------------------------- engrenagem
// distância assinada de uma engrenagem com n dentes, raio r, centro c, girada a
float gear(vec2 p, vec2 c, float r, float n, float a) {
    vec2 q = rot(a) * (p - c);
    float ang = atan(q.y, q.x);
    float len = length(q);
    float tooth = smoothstep(-0.25, 0.25, cos(ang * n)) * r * 0.12;
    float ring = max(len - (r + tooth), r * 0.74 - len);
    float seg = TAU / 5.0;
    float sa = mod(ang, seg) - seg * 0.5;
    float spokes = max(abs(sa) * len - r * 0.07, len - r * 0.78);
    float hub = len - r * 0.2;
    return min(ring, min(spokes, hub));
}

// camada funda: engrenagens que aparecem pelas janelas do anel médio
vec3 gearLayer(vec2 p, float w) {
    vec3 col = lin(cIris) * 0.025;
    float a = uRings.w;
    float d = 1e3;
    for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float pa = fi * TAU / 3.0 + 0.4;
        vec2 c = vec2(cos(pa), sin(pa)) * 0.615;
        float sgn = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
        d = min(d, gear(p, c, 0.1, 14.0, a * sgn * 2.2 + fi));
    }
    float m = aa(d, w);
    // aço escurecido, com brilho fraco por cima
    vec3 steel = mix(lin(cNevoa) * 0.18, lin(cPapel) * 0.45, smoothstep(-0.6, 0.6, p.y - p.x));
    col = mix(col, steel, m);
    // rubi/latão nos eixos
    for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float pa = fi * TAU / 3.0 + 0.4;
        vec2 c = vec2(cos(pa), sin(pa)) * 0.615;
        col = mix(col, lin(cLatao) * 0.6, aa(length(p - c) - 0.014, w));
    }
    return col;
}

// ---------------------------------------------------------------- íris-relógio
// p em unidades da íris (r=1 na borda). l = brilho difuso, s = direção do brilho
vec3 irisDial(vec2 p, vec2 pg, float w, vec2 lightDir, out float pupilMask) {
    float r = length(p);
    float ang = atan(p.y, p.x);
    vec3 col = vec3(0.0);

    vec3 irisDeep = lin(cIris) * 0.22;
    vec3 iris = lin(cIris) * vec3(0.8, 0.85, 0.95);
    vec3 irisHi = lin(cIrisClaro);

    // ---- buraco da pupila (diafragma de N lâminas)
    float N = uBlades;
    float hole = mix(0.06, 0.30, uAperture);
    hole = mix(hole, 2.6, uDilate * uDilate);
    float seg = TAU / N;
    float rotB = -uAperture * 1.2 - uDilate * 0.8;
    float aa2 = mod(ang - rotB, seg) - seg * 0.5;
    float poly = hole * cos(seg * 0.5) / cos(aa2);      // polígono regular
    float holeR = mix(poly, hole, 0.35);                 // lados um pouco curvos
    pupilMask = aa(r - holeR, w);

    // ---- zonas
    float rp = 0.34;   // fim do diafragma
    float r1 = 0.50;   // anel interno -> médio
    float r2 = 0.72;   // médio -> externo
    float r3 = 0.90;   // externo -> anel de minutos

    // anel externo: guilhochê raiado (fibras da íris + mostrador de relógio)
    float aO = ang - uRings.x;
    float fib = 0.5 + 0.5 * sin(aO * 180.0 + sin(r * 40.0) * 0.6);
    fib = mix(fib, 0.5 + 0.5 * sin(aO * 72.0 + 1.3), 0.35);
    float var = 0.65 + 0.35 * hash12(vec2(floor(aO / TAU * 180.0), 1.0));
    vec3 outer = mix(iris * 0.18, iris * 0.62, fib * var);
    outer *= mix(0.7, 1.15, smoothstep(r3, r2, r));
    // brilho anisotrópico (gravata-borboleta do metal escovado radial)
    float aniso = pow(abs(cos(ang - atan(lightDir.y, lightDir.x))), 14.0);
    outer += irisHi * aniso * 0.32 * (0.6 + 0.4 * fib);
    outer *= mix(0.75, 1.0, smoothstep(r3, r2, r));
    // anel médio: vazado, com 6 janelas que mostram as engrenagens
    float aM = ang - uRings.y;
    float win = smoothstep(0.0, 0.0 + w * 6.0, cos(aM * 3.0) - 0.45) *
                smoothstep(r1 + 0.03, r1 + 0.03 + w, r) * smoothstep(r2 - 0.05, r2 - 0.05 - w, r);
    float crypt = 0.5 + 0.5 * sin(aM * 96.0);
    vec3 mid = mix(iris * 0.12, iris * 0.45, crypt * smoothstep(r1, r2, r) * (0.7 + 0.3 * hash12(vec2(floor(aM / TAU * 96.0), 2.0))));
    mid += irisHi * aniso * 0.25;
    // dentes na borda de fora do anel médio (60)
    float teeth = step(0.0, sin(aM * 60.0)) * aa(abs(r - (r2 - 0.012)) - 0.012, w);
    mid = mix(mid, iris * 0.7 + irisHi * 0.1, teeth);
    vec3 deep = gearLayer(pg, w * 1.1);
    mid = mix(mid, deep, win);
    // anel interno: escape, gira aos trancos (1 passo por segundo)
    float aI = ang - uRings.z;
    float slots = aa(abs(fract(aI * 24.0 / TAU) - 0.5) * (TAU / 24.0) * r - 0.006, w) *
                  aa(abs(r - 0.42) - 0.045, w);
    vec3 inner = mix(iris * 0.26, irisDeep * 0.5, slots);
    inner += irisHi * aniso * 0.18;

    col = r < r1 ? inner : (r < r2 ? mid : outer);
    // filetes entre os anéis
    float groove = aa(abs(r - r1) - 0.004, w) + aa(abs(r - r2) - 0.004, w) + aa(abs(r - r3) - 0.005, w);
    col = mix(col, irisDeep * 0.5, clamp(groove, 0.0, 1.0));
    col += irisHi * 0.35 * aa(abs(r - r2 - 0.012) - 0.002, w) * (0.5 + 0.5 * aniso);

    // anel de minutos: base escura, 60 marcas, 12 índices em latão
    if (r > r3) {
        col = mix(lin(cGrafite) * 0.9, irisDeep, 0.6);
        float m = fract(ang / TAU * 60.0 + 0.5) - 0.5;
        float tick = aa(abs(m) * TAU / 60.0 * r - 0.0035, w) * aa(abs(r - 0.955) - 0.025, w);
        col = mix(col, lin(cPapel) * (0.55 + 0.6 * uLock), tick);
        float h = fract(ang / TAU * 12.0 + 0.5) - 0.5;
        float idx = aa(abs(h) * TAU / 12.0 * r - 0.012, w) * aa(abs(r - 0.945) - 0.04, w);
        col = mix(col, mix(lin(cLatao), lin(cPapel), 0.2) * 0.7 * (1.0 + 0.8 * uLock) * (0.75 + 0.5 * aniso), idx);
    }

    // ---- diafragma (lâminas)
    if (r < rp) {
        float tSeam = (ang - acos(clamp(holeR / max(r, 1e-4), -1.0, 1.0)) - rotB) * N / TAU;
        float bladeId = floor(tSeam);
        float seam = abs(fract(tSeam) - 0.5);
        vec3 blade = mix(lin(cGrafite) * 0.9, lin(cNevoa) * 0.35, hash12(vec2(mod(bladeId, N), 3.0)));
        blade += irisHi * 0.08 * pow(abs(cos(ang - 2.1)), 8.0);
        float seamLine = smoothstep(0.5 - 0.02 / max(r, 0.05), 0.5, seam);
        blade *= 1.0 - 0.6 * seamLine;
        // anel da carcaça
        float housing = aa(abs(r - rp + 0.012) - 0.012, w);
        blade = mix(blade, iris * 0.3, housing);
        col = blade;
    }

    // ---- ponteiros (latão), hora real de Brasília
    // 0 = 12h, sentido horário  ->  ângulo matemático = PI/2 - a
    vec2 hp;
    float hand = 1e3;
    for (int i = 0; i < 2; i++) {
        float a = i == 0 ? uHands.x : uHands.y;
        float len = i == 0 ? 0.66 : 0.86;
        float wid = i == 0 ? 0.022 : 0.012;
        vec2 dir = vec2(sin(a), cos(a));
        vec2 nrm = vec2(dir.y, -dir.x);
        float along = dot(p, dir);
        float side = abs(dot(p, nrm));
        // lança: afina na ponta
        float taper = wid * (1.0 - smoothstep(len - 0.12, len, along) * 0.85);
        float dHand = max(side - taper, max(rp + 0.02 - along, along - len));
        hand = min(hand, dHand);
        // sombra deslocada
        vec2 ps = p + vec2(0.012, -0.016);
        float alongS = dot(ps, dir);
        float sideS = abs(dot(ps, nrm));
        float dS = max(sideS - taper, max(rp + 0.02 - alongS, alongS - len));
        col *= 1.0 - 0.45 * aa(dS, w * 4.0);
    }
    vec3 brass = mix(lin(cLatao), lin(cPapel), 0.2) * 0.75 * (0.8 + 0.7 * pow(max(dot(normalize(p + 1e-4), -lightDir), 0.0), 3.0));
    col = mix(col, brass * (1.0 + 0.6 * uLock), aa(hand, w));

    // pupila: preto fundo (por cima de tudo)
    col = mix(col, vec3(0.0), pupilMask);
    return col;
}

// ---------------------------------------------------------------- estrelas dentro da pupila
// em espaço de tela: pontos de ~1,5 px que se afastam do centro enquanto a câmera entra
vec3 stars(vec2 p, float k, float px) {
    vec3 acc = vec3(0.0);
    for (int l = 0; l < 2; l++) {
        float esc = (l == 0 ? 26.0 : 48.0) / k;
        vec2 uv = p * esc;
        vec2 id = floor(uv);
        vec2 f = fract(uv) - 0.5;
        float h = hash12(id + float(l) * 17.0);
        vec2 o = vec2(hash12(id + 7.1), hash12(id + 3.7)) - 0.5;
        float r = length(f - o * 0.7) / esc;
        float s = smoothstep(px * 1.6, px * 0.4, r) * step(0.82, h);
        acc += mix(lin(cPapel), lin(cIrisClaro), hash12(id + 1.3)) * s * (l == 0 ? 1.2 : 0.6);
    }
    return acc;
}

// ---------------------------------------------------------------- tonemap (ACES aprox.)
vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
    vec2 frag = vUv * uRes;
    vec2 p = (frag - 0.5 * uRes) / uRes.y;
    float px = 1.0 / uRes.y;

    // câmera: recua no início, atravessa a pupila no fim
    float zoomE = uZoom * uZoom * (3.0 - 2.0 * uZoom);
    float camD = mix(4.2, 1.2, zoomE);
    float focal = uFocal * mix(1.0, 3.0, zoomE);
    vec3 ro = vec3(0.0, 0.0, camD);
    vec3 rd = normalize(vec3(p, -focal));

    // coordenadas do "rosto" (para pálpebras), em unidades do olho no plano z=1
    vec2 s = p * (camD - 1.0) / focal;
    float sw = px * (camD - 1.0) / focal;   // tamanho do pixel nessas unidades

    // gira o olho: aplicamos a rotação inversa no raio
    mat2 ry = rot(uGaze.x);
    mat2 rx = rot(-uGaze.y);
    vec3 o = ro, d = rd;
    o.xz = ry * o.xz; d.xz = ry * d.xz;
    o.yz = rx * o.yz; d.yz = rx * d.yz;

    vec3 L = normalize(vec3(-0.42, 0.48, 1.0));
    vec3 Le = L; Le.xz = ry * Le.xz; Le.yz = rx * Le.yz;

    vec3 col = lin(cNoite);
    float hit = 0.0;

    float tE = sphere(o, d, vec3(0.0), 1.0);
    float tC = sphere(o, d, vec3(0.0, 0.0, CZ), RC);
    vec3 pc = o + d * tC;
    bool onCornea = tC > 0.0 && pc.z > ZL;
    vec3 pe = o + d * tE;
    bool onSclera = !onCornea && tE > 0.0 && pe.z <= ZL + 0.002;

    if (onCornea) {
        hit = 1.0;
        vec3 n = normalize(pc - vec3(0.0, 0.0, CZ));
        float cosi = clamp(dot(-d, n), 0.0, 1.0);
        float F0 = pow((IOR - 1.0) / (IOR + 1.0), 2.0);
        float F = F0 + (1.0 - F0) * pow(1.0 - cosi, 5.0);
        vec3 rr = refract(d, n, 1.0 / IOR);
        // plano da íris
        float ti = (ZI - pc.z) / rr.z;
        vec3 qi = pc + rr * ti;
        float tg = (ZG - pc.z) / rr.z;
        vec3 qg = pc + rr * tg;
        vec2 ip = qi.xy / RI;
        float ir = length(ip);
        float wI = fwidth(ir) * 1.2 + 1e-4;
        vec3 under;
        float pupil = 0.0;
        if (ir < 1.0) {
            under = irisDial(ip, qg.xy / RI, wI, normalize(Le.xy + 1e-4), pupil);
            // luz: a córnea concentra a janela num lóbulo suave na íris
            float lit = 0.55 + 0.9 * smoothstep(0.1, 0.95, dot(ip, -normalize(Le.xy + 1e-4))) * smoothstep(0.35, 0.8, ir);
            under *= lit;
            // escurece perto do limbo (sombra da borda da córnea)
            under *= mix(1.0, 0.35, smoothstep(0.82, 1.0, ir));
        } else {
            // anel limbal: transição escura para a esclera
            under = mix(lin(cIris) * 0.08, lin(cPapel) * 0.35, smoothstep(1.0, 1.12, ir));
            float hole = mix(mix(0.06, 0.30, uAperture), 2.6, uDilate * uDilate);
            pupil = aa(ir - hole, wI);
            under = mix(under, vec3(0.0), pupil);
        }
        // dentro da pupila: o "outro lado" (estrelas) só aparece ao dilatar
        if (pupil > 0.0) {
            vec3 inside = stars(p, 1.0 + uZoom * 1.5, px) * smoothstep(0.1, 0.8, uDilate);
            under = mix(under, inside, pupil);
        }
        col = under * (1.0 - F) + env(reflect(d, n)) * F;
        // brilho fino na borda da córnea
        col += lin(cIrisClaro) * pow(1.0 - cosi, 6.0) * 0.25;
    } else if (onSclera) {
        hit = 1.0;
        vec3 n = normalize(pe);
        float dif = max(dot(n, Le), 0.0);
        float wrap = max((dot(n, Le) + 0.45) / 1.45, 0.0);
        vec3 base = mix(lin(cPapel), lin(cNevoa), 0.35) * 0.36;
        // sombras frias, luz quente
        vec3 sc = base * (0.06 + 0.94 * pow(wrap, 1.6)) + lin(cIris) * 0.025 * (1.0 - wrap);
        // limbo escurecido (anel em volta da íris)
        float lim = smoothstep(0.60, 0.53, length(pe.xy));
        sc = mix(sc, lin(cIris) * 0.06, lim * smoothstep(0.7, 0.85, pe.z));
        // borda do globo some no escuro
        sc *= smoothstep(0.1, 0.85, pe.z) * (0.55 + 0.45 * smoothstep(0.75, 0.2, abs(pe.x)));
        float cosi = clamp(dot(-d, n), 0.0, 1.0);
        float F = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
        col = sc * (1.0 - F) + env(reflect(d, n)) * F * 0.6;
    }

    // ---------------- pálpebras (espaço do rosto, não giram com o olho)
    float W = 0.98;
    float xn = clamp(s.x / W, -1.0, 1.0);
    float bell = max(1.0 - xn * xn, 0.0);
    float tilt = s.x * 0.06;                       // canto externo um pouco mais alto
    float open = uIntro * (1.0 - uBlink);
    float up = 0.58 * pow(bell, 0.6) + tilt + uGaze.y * 0.16;
    float lo = -0.44 * pow(bell, 0.7) + tilt * 0.6 + uGaze.y * 0.07;
    float closeY = mix(lo, up, 0.18);
    up = mix(closeY + 0.004, up, open);
    lo = mix(closeY - 0.004, lo, mix(open, 1.0, 0.35));
    // ao atravessar a pupila, as pálpebras abrem para fora da tela
    up += zoomE * 3.0; lo -= zoomE * 3.0;
    float inUp = up - s.y;
    float inLo = s.y - lo;
    float lid = aa(-min(inUp, inLo), sw * 1.5) * step(abs(s.x), W + zoomE * 4.0);

    // sombra das pálpebras sobre o globo (oclusão)
    float occ = mix(0.12, 1.0, smoothstep(0.0, 0.38, inUp)) * mix(0.45, 1.0, smoothstep(0.0, 0.18, inLo));
    col *= occ;
    // linha d'água / brilho úmido na borda de baixo
    col += lin(cIrisClaro) * 0.06 * aa(abs(inLo - 0.012) - 0.004, sw * 2.0) * hit;

    vec3 skin = lin(cNoite);
    // contornos gráficos das pálpebras e do vinco
    float edgeU = aa(abs(inUp) - sw * 0.9, sw * 1.2) * step(abs(s.x), W);
    float edgeL = aa(abs(inLo) - sw * 0.7, sw * 1.2) * step(abs(s.x), W);
    float crease = aa(abs(s.y - (up * 1.32 + 0.1 - 0.03 * bell)) - sw * 0.7, sw * 1.4) * smoothstep(1.0, 0.55, abs(xn));
    skin += lin(cPapel) * (0.16 * edgeU + 0.07 * edgeL + 0.045 * crease * uIntro) * (1.0 - zoomE);

    // moldura orbital: anel fino com 60 marcas e um "satélite" em latão
    float R = 1.34;
    float rr0 = length(s);
    float ringA = aa(abs(rr0 - R) - sw * 0.6, sw * 1.2);
    float an = atan(s.x, s.y);
    float m60 = fract(an / TAU * 60.0 + 0.5) - 0.5;
    float tk = aa(abs(m60) * TAU / 60.0 * R - sw * 0.6, sw * 1.2) * aa(abs(rr0 - R - 0.03) - 0.025, sw);
    float sa = uSeconds / 60.0 * TAU;
    vec2 sat = vec2(sin(sa), cos(sa)) * R;
    float satM = aa(length(s - sat) - 0.022, sw * 1.2);
    vec3 frame = lin(cNevoa) * (0.10 * ringA + 0.08 * tk) * uFrame;
    frame += mix(lin(cLatao), lin(cPapel), 0.2) * satM * 0.55 * uFrame;
    skin += frame * (1.0 - zoomE);

    col = mix(skin, col, lid);

    // o olho acorda: luz sobe junto com as pálpebras
    col *= mix(0.15, 1.0, uIntro);

    // ---------------- final
    col = aces(col * uExposure);
    col = pow(col, vec3(1.0 / 2.2));
    // vinheta e grão (evita faixas no gradiente escuro)
    col *= 1.0 - 0.35 * smoothstep(0.4, 1.1, length(p));
    col += (hash12(frag + fract(uTime) * 91.0) - 0.5) * uGrain;
    gl_FragColor = vec4(col, 1.0);
}
