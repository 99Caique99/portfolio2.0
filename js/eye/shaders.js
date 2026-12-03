// Shaders do olho (GLSL ES 3.00). Três programas:
//  1. BAKE_IRIS   -> textura polar da íris, assada uma vez (1024²)
//  2. BAKE_SCLERA -> textura esférica da esclera com vasos, assada uma vez (1024²)
//  3. EYE         -> traçado analítico raio-esfera por pixel, com refração da córnea
//  4. POST        -> foco, aberração cromática nas bordas, grão e vinheta

const COMMON = `
precision highp float;
#define PI 3.14159265
#define TAU 6.2831853

float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
}
float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
}
vec3 hash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx) * 2.0 - 1.0;
}
// Ruído de gradiente 3D
float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(mix(dot(hash33(i), f),
                       dot(hash33(i + vec3(1,0,0)), f - vec3(1,0,0)), u.x),
                   mix(dot(hash33(i + vec3(0,1,0)), f - vec3(0,1,0)),
                       dot(hash33(i + vec3(1,1,0)), f - vec3(1,1,0)), u.x), u.y),
               mix(mix(dot(hash33(i + vec3(0,0,1)), f - vec3(0,0,1)),
                       dot(hash33(i + vec3(1,0,1)), f - vec3(1,0,1)), u.x),
                   mix(dot(hash33(i + vec3(0,1,1)), f - vec3(0,1,1)),
                       dot(hash33(i + vec3(1,1,1)), f - vec3(1,1,1)), u.x), u.y), u.z);
}
float fbm(vec3 p, int oct) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 8; i++) {
        if (i >= oct) break;
        s += a * noise(p);
        p = p * 2.03 + vec3(1.7, 9.2, 4.1);
        a *= 0.5;
    }
    return s;
}
`;

export const BAKE_IRIS = `#version 300 es
${COMMON}
in vec2 vUv;
out vec4 outColor;
uniform float uFibers;

// u = ângulo (0..1), v = raio normalizado (0 = borda da pupila, 1 = limbo)
void main() {
    float u = vUv.x, v = vUv.y;
    float a = u * TAU;
    vec2 cs = vec2(cos(a), sin(a));

    // As fibras ondulam: torce o ângulo com ruído lento
    float w1 = fbm(vec3(cs * 3.0, v * 2.2), 4);
    float aw = a + 0.07 * w1 + 0.025 * sin(v * 18.0 + w1 * 6.0);
    vec2 cw = vec2(cos(aw), sin(aw));

    // Estroma: ruído muito esticado no sentido radial, em três escalas
    float f1 = fbm(vec3(cw * 55.0, v * 2.4), 4);
    float f2 = fbm(vec3(cw * 130.0, v * 3.6 + 5.0), 3);
    float f3 = noise(vec3(cw * 280.0, v * 5.0 + 9.0));
    float stroma = smoothstep(-0.16, 0.30, f1 * 0.55 + f2 * 0.32 + f3 * 0.2);

    // Fibras individuais (contáveis): uFibers trabéculas claras com largura e brilho aleatórios
    float fa = u * uFibers + w1 * 9.0 + 0.9 * sin(v * 4.0 + w1 * 5.0);
    float cell = mod(floor(fa), uFibers);
    float h = hash11(cell + 7.0), h2 = hash11(cell * 3.1 + 1.0);
    float fiber = smoothstep(0.16 + 0.22 * h, 0.0, abs(fract(fa) - 0.5));
    fiber *= smoothstep(0.02, 0.1, v - 0.06 * h) * smoothstep(0.98, 0.7 - 0.25 * h2, v) * (0.4 + 0.6 * h2);

    // Feixes: regiões onde as fibras se agrupam
    float bundle = smoothstep(-0.25, 0.25, fbm(vec3(cw * 13.0, v * 1.4 + 2.0), 4));
    float light = clamp(stroma * (0.45 + 0.55 * bundle) + fiber * 0.6, 0.0, 1.0);

    // Paleta (linear)
    vec3 cLight = pow(vec3(0.561, 0.706, 0.851), vec3(2.2));   // #8FB4D9
    vec3 cDeep  = pow(vec3(0.165, 0.310, 0.478), vec3(2.2));   // #2A4F7A
    vec3 cLimb  = pow(vec3(0.055, 0.106, 0.169), vec3(2.2));   // #0E1B2B
    vec3 cAmber = pow(vec3(0.60, 0.46, 0.24), vec3(2.2));
    vec3 cSage  = pow(vec3(0.50, 0.56, 0.46), vec3(2.2));
    vec3 cRuff  = pow(vec3(0.22, 0.13, 0.07), vec3(2.2));

    // Fundo escuro, fibras claras por cima (nada de gradiente liso)
    vec3 base = cDeep * mix(0.22, 0.5, smoothstep(1.0, 0.3, v));
    vec3 fib = mix(cLight * 0.8, cLight * 1.25, h2);
    vec3 col = mix(base, fib, pow(light, 1.15));

    // Colarete: fronteira serrilhada a ~1/3 do raio
    float vc = 0.31 + 0.05 * fbm(vec3(cs * 5.0, 2.0), 4) + 0.025 * fbm(vec3(cs * 24.0, 4.0), 3);
    float ring = exp(-pow((v - vc) / 0.028, 2.0)) * smoothstep(-0.2, 0.2, fbm(vec3(cs * 16.0, 8.0), 3));
    float inner = smoothstep(vc + 0.015, vc - 0.05, v);
    // heterocromia central: âmbar e verde-acinzentado em manchas
    float hn = fbm(vec3(cs * 11.0, v * 4.0), 4) * 0.5 + 0.5;
    vec3 het = mix(cSage, cAmber, smoothstep(0.35, 0.7, hn));
    col = mix(col, het * (0.35 + 0.9 * light), inner * (0.55 + 0.35 * hn));
    col = mix(col, mix(cLight, cAmber, 0.3) * (0.7 + 0.5 * stroma), ring * 0.6);

    // Criptas: buracos escuros alongados entre o colarete e a borda
    float cr = fbm(vec3(cw * 16.0, v * 3.2 + 20.0), 4);
    float crypts = smoothstep(0.12, 0.26, cr) * smoothstep(vc + 0.03, vc + 0.12, v) * smoothstep(0.9, 0.62, v);
    col = mix(col, cDeep * 0.08, crypts * 0.85);

    // Sulcos de contração: anéis finos e quebrados na periferia
    float furrow = 0.0;
    for (int i = 0; i < 3; i++) {
        float rr = 0.6 + float(i) * 0.1 + 0.015 * fbm(vec3(cs * 7.0, float(i) * 3.0), 3);
        furrow += exp(-pow((v - rr) / 0.007, 2.0)) * smoothstep(-0.05, 0.2, fbm(vec3(cs * 10.0, float(i) * 7.0), 3));
    }
    col *= 1.0 - 0.5 * clamp(furrow, 0.0, 1.0);

    // Anel limbal escuro
    float limb = smoothstep(0.72, 0.98, v + 0.05 * fbm(vec3(cs * 24.0, 5.0), 3));
    col = mix(col, cLimb * (0.6 + 0.6 * stroma), limb * 0.95);

    // Ruff pupilar: faixa marrom fina e serrilhada na borda da pupila
    float ruffEdge = 0.03 + 0.025 * (fbm(vec3(cs * 70.0, 1.0), 3) * 0.5 + 0.5);
    col = mix(col, cRuff * (0.6 + 0.8 * stroma), smoothstep(ruffEdge, ruffEdge * 0.3, v));

    float height = clamp(light * 0.7 + ring * 0.4 - crypts * 0.6, 0.0, 1.0);
    outColor = vec4(pow(col, vec3(1.0 / 2.2)), height);
}`;

export const BAKE_SCLERA = `#version 300 es
${COMMON}
in vec2 vUv;
out vec4 outColor;

// u = longitude, v = ângulo a partir do eixo frontal (0 = centro da córnea, 1 = nuca do olho)
void main() {
    float phi = (vUv.x - 0.5) * TAU;
    float th = vUv.y * PI;
    vec3 d = vec3(sin(th) * cos(phi), sin(th) * sin(phi), cos(th));

    // Branco quente, nunca puro, com manchas suaves
    vec3 base = vec3(0.74, 0.69, 0.64);
    float blot = fbm(d * 3.0 + 4.0, 5);
    base *= 1.0 + 0.06 * blot;
    base = mix(base, vec3(0.80, 0.68, 0.64), smoothstep(1.0, 2.4, th) * 0.35);     // mais rosado longe da córnea
    base = mix(base, vec3(0.80, 0.76, 0.62), smoothstep(0.2, 0.6, fbm(d * 2.0 + 9.0, 4)) * 0.18);

    base = mix(base, vec3(0.62, 0.64, 0.68), smoothstep(0.75, 0.5, th) * 0.6);      // limbo acinzentado

    // Vasos: ruído com domain warp; densos nas bordas, quase ausentes perto do limbo
    vec3 q = d * 2.2;
    q += 0.55 * vec3(fbm(q * 1.6, 4), fbm(q * 1.6 + 5.2, 4), fbm(q * 1.6 + 9.1, 4));
    float n1 = fbm(q * 2.0, 6);
    float big = 1.0 - smoothstep(0.0, 0.03, abs(n1));
    vec3 q2 = d * 5.0 + 0.4 * vec3(fbm(d * 6.0, 3), fbm(d * 6.0 + 3.3, 3), fbm(d * 6.0 + 7.7, 3));
    float n2 = fbm(q2 * 2.0, 5);
    float fine = 1.0 - smoothstep(0.0, 0.018, abs(n2));

    float densBig = smoothstep(0.62, 1.45, th);
    float densFine = smoothstep(0.56, 1.2, th);
    // os vasos somem e reaparecem ao longo do caminho
    float gate = smoothstep(-0.15, 0.25, fbm(d * 4.0 + 13.0, 3));
    float vessel = clamp(big * densBig * (0.55 + 0.45 * gate) + fine * densFine * 0.55 * gate, 0.0, 1.0);

    outColor = vec4(pow(base, vec3(1.0 / 2.2)), vessel);
}`;

export const EYE = `#version 300 es
${COMMON}
in vec2 vUv;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uOffset;      // centro do olho na tela (unidades de altura)
uniform float uRs;         // raio do olho na tela (unidades de altura)
uniform mat3 uRot;         // rotação do olho (local -> mundo)
uniform vec2 uLightP;      // ponto de luz na tela, relativo ao centro do olho
uniform float uLightI;
uniform float uPupil;      // raio da pupila (0.10 .. 0.26)
uniform float uIOR;
uniform float uHue;        // giro de matiz da íris (radianos)
uniform float uVessels;
uniform float uCorneaR;
uniform float uScreenMix;  // reflexo da captura do projeto (cena 03)
uniform float uBlink;      // 0 = aberto, 1 = fechado
uniform float uLidLook;    // olhar vertical (-1 baixo .. 1 cima): a pálpebra acompanha
uniform sampler2D uIris;
uniform sampler2D uSclera;
uniform sampler2D uScreen;

const float CAM_D = 4.0;
const float IRIS_R = 0.48;
const float LIGHT_Z = 1.9;

vec3 dec(vec3 c) { return pow(c, vec3(2.2)); }

// Amostra sem costura na emenda do ângulo (evita a linha do mipmap em u = 0/1)
vec4 polar(sampler2D t, vec2 uv) {
    vec2 uv2 = vec2(fract(uv.x + 0.5), uv.y);
    vec2 dx = dFdx(uv), dy = dFdy(uv), dx2 = dFdx(uv2), dy2 = dFdy(uv2);
    if (abs(dx2.x) < abs(dx.x)) dx.x = dx2.x;
    if (abs(dy2.x) < abs(dy.x)) dy.x = dy2.x;
    return textureGrad(t, uv, dx, dy);
}

vec3 hueRotate(vec3 c, float a) {
    const mat3 toYIQ = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
    const mat3 toRGB = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
    vec3 y = toYIQ * c;
    float h = atan(y.z, y.y) + a, ch = length(y.yz);
    return max(toRGB * vec3(y.x, ch * cos(h), ch * sin(h)), 0.0);
}

float sphere(vec3 ro, vec3 rd, vec3 c, float r) {
    vec3 oc = ro - c;
    float b = dot(oc, rd);
    float h = b * b - dot(oc, oc) + r * r;
    if (h < 0.0) return -1.0;
    return -b - sqrt(h);
}

vec3 lightWorld;
vec3 softboxDir = normalize(vec3(-0.62, 0.58, 0.55));

// Ambiente procedural refletido na córnea (direção em espaço de mundo)
vec3 env(vec3 d, vec3 pw) {
    vec3 c = vec3(0.010, 0.014, 0.024) * (0.7 + 0.5 * d.y);

    // Softbox: janela retangular no alto à esquerda, com caixilho em cruz
    vec3 sx = normalize(cross(vec3(0.0, 1.0, 0.0), softboxDir));
    vec3 sy = cross(softboxDir, sx);
    float dd = dot(d, softboxDir);
    if (dd > 0.0) {
        vec2 q = vec2(dot(d, sx), dot(d, sy)) / dd;
        vec2 b = abs(q) - vec2(0.24, 0.17);
        float box = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0);
        float win = smoothstep(0.03, -0.01, box);
        float bars = smoothstep(0.008, 0.003, abs(q.x + 0.01)) + smoothstep(0.008, 0.003, abs(q.y - 0.02));
        win *= 1.0 - 0.85 * clamp(bars, 0.0, 1.0);
        float grad = 0.75 + 0.25 * smoothstep(-0.3, 0.3, q.y);
        c += vec3(38.0, 40.0, 43.0) * win * grad;
        c += vec3(0.05, 0.06, 0.08) * exp(-max(box, 0.0) * 6.0);
    }

    // A luz de quem visita: catchlight nítido
    vec3 ld = normalize(lightWorld - pw);
    float cl = dot(d, ld);
    c += uLightI * (vec3(14.0) * smoothstep(0.99915, 0.99975, cl) + vec3(0.9, 0.95, 1.0) * pow(max(cl, 0.0), 300.0));

    // Cena 03: a tela do projeto, atrás de quem olha
    if (uScreenMix > 0.001) {
        vec3 sd = normalize(vec3(0.05, 0.02, 1.0));
        vec3 tx = normalize(cross(vec3(0.0, 1.0, 0.0), sd));
        vec3 ty = cross(sd, tx);
        float sdd = dot(d, sd);
        if (sdd > 0.0) {
            vec2 q = vec2(dot(d, tx), dot(d, ty)) / sdd;
            vec2 suv = q / vec2(1.05, 0.66) * 0.5 + 0.5;
            if (all(greaterThan(suv, vec2(0.0))) && all(lessThan(suv, vec2(1.0)))) {
                vec3 s = dec(texture(uScreen, vec2(1.0 - suv.x, suv.y)).rgb);
                c = mix(c, s * 5.0, uScreenMix);
            }
        }
    }
    return c;
}

// ---------- Pálpebras (espaço da cabeça: centro do olho na origem, câmera em +z) ----------
const float LID_W = 0.97;

float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }

// Curvas das bordas das pálpebras em q = xy/|p| (x < 0 é o canto interno)
float lidLowOpen(float x) {
    float s = clamp(x / LID_W, -1.0, 1.0);
    return -0.37 * pow(max(1.0 - s * s, 0.0), 0.95) * (1.0 + 0.1 * s) + 0.04 * s - 0.01;
}
float lidUpOpen(float x) {
    float s = clamp(x / LID_W, -1.0, 1.0);
    return 0.30 * pow(max(1.0 - s * s, 0.0), 0.72) * (1.0 - 0.12 * s) + 0.04 * s - 0.01;
}
float lidLow(float x) {
    float s = clamp(x / LID_W, -1.0, 1.0);
    return lidLowOpen(x) + uLidLook * 0.035 * (1.0 - s * s) + uBlink * 0.03 * (1.0 - s * s);
}
float lidUp(float x) {
    float s = clamp(x / LID_W, -1.0, 1.0);
    float open = lidUpOpen(x) + uLidLook * (uLidLook > 0.0 ? 0.05 : 0.12) * (1.0 - s * s);
    float closed = lidLow(x) + 0.008 * (1.0 - s * s);
    return mix(open, closed, smoothstep(0.0, 1.0, uBlink));
}
// distância aproximada até a abertura do olho (negativa dentro)
float aperture(vec2 q) {
    float a = max(q.y - lidUp(q.x), lidLow(q.x) - q.y);
    return max(a, (abs(q.x) - LID_W) * 2.0);
}

vec2 qOf(vec3 p) { return p.xy / 1.08; }

float skin(vec3 p) {
    float r = length(p);
    vec2 q = qOf(p);
    float s = clamp(q.x / LID_W, -1.0, 1.0);
    float shell = r - 1.12;
    float face = p.z - 0.6 + 0.08 * dot(p.xy, p.xy) * 0.15;
    float d = smin(shell, face, 0.32);
    // dobra da pálpebra superior e sulco abaixo da inferior
    float crease = exp(-pow((q.y - lidUpOpen(q.x) - 0.2) / 0.045, 2.0)) * (1.0 - s * s);
    float under = exp(-pow((q.y - lidLowOpen(q.x) + 0.2) / 0.06, 2.0)) * (1.0 - s * s);
    d += crease * 0.028 * (1.0 - 0.6 * uBlink) + under * 0.012;
    // cavidade do globo
    d = max(d, -(r - 1.028));
    // abertura com borda arredondada
    float ap = max(aperture(q) * 0.95, r - 1.4);
    return smax(d, -ap, 0.022);
}
vec3 skinNormal(vec3 p) {
    const vec2 e = vec2(0.0025, -0.0025);
    return normalize(e.xyy * skin(p + e.xyy) + e.yyx * skin(p + e.yyx) + e.yxy * skin(p + e.yxy) + e.xxx * skin(p + e.xxx));
}

// Cílios: fios curvos que nascem na borda das pálpebras (q-space)
float lashes(vec2 q, float pxq) {
    float a = 0.0;
    // superiores
    float d = q.y - lidUp(q.x) + 0.006;
    if (d > -0.01 && d < 0.24 && abs(q.x) < LID_W) {
        const float N = 120.0;
        float i0 = floor((q.x + LID_W) / (2.0 * LID_W) * N);
        for (int j = -2; j <= 2; j++) {
            float i = i0 + float(j);
            float h1 = hash11(i * 1.31 + 3.0), h2 = hash11(i * 7.7 + 1.0);
            float xb = ((i + 0.5 + (h1 - 0.5) * 0.7) / N) * 2.0 * LID_W - LID_W;
            float sb = xb / LID_W;
            float clump = 0.6 + 0.4 * sin(i * 0.9 + h1 * 2.0);
            float len = (0.07 + 0.09 * h2 * clump) * pow(max(1.0 - sb * sb, 0.0), 0.4) * (0.7 + 0.3 * smoothstep(-0.6, 0.4, sb)) * (1.0 - 0.45 * uBlink);
            float hh = clamp(d, 0.0, len);
            float slant = 0.6 * sb + (h1 - 0.5) * 0.4 + 0.25 * sin(i * 0.9);
            float xc = xb + slant * hh + sb * hh * hh * 6.0;
            float w = mix(0.005, 0.0007, pow(hh / max(len, 1e-3), 0.7));
            float dist = abs(q.x - xc);
            float cov = clamp((w - dist) / pxq + 0.5, 0.0, 1.0) * min(1.0, w * 2.0 / pxq + 0.25);
            a = max(a, cov * step(d, len) * smoothstep(-0.01, 0.0, d));
        }
    }
    // inferiores: curtos e esparsos
    float d2 = lidLow(q.x) - q.y + 0.004;
    if (d2 > -0.01 && d2 < 0.08 && abs(q.x) < LID_W * 0.9) {
        const float N2 = 60.0;
        float i0 = floor((q.x + LID_W) / (2.0 * LID_W) * N2);
        for (int j = -1; j <= 1; j++) {
            float i = i0 + float(j);
            float h1 = hash11(i * 3.7 + 9.0), h2 = hash11(i * 5.3 + 2.0);
            float xb = ((i + 0.5 + (h1 - 0.5) * 0.8) / N2) * 2.0 * LID_W - LID_W;
            float sb = xb / LID_W;
            float len = (0.025 + 0.035 * h2) * max(sb + 0.4, 0.0);
            float hh = clamp(d2, 0.0, len);
            float xc = xb + (0.35 * sb + (h1 - 0.5) * 0.3) * hh;
            float w = mix(0.0025, 0.0006, hh / max(len, 1e-3));
            float cov = clamp((w - abs(q.x - xc)) / pxq + 0.5, 0.0, 1.0) * min(1.0, w * 2.0 / pxq + 0.2);
            a = max(a, cov * 0.55 * step(d2, len) * smoothstep(-0.01, 0.0, d2));
        }
    }
    return a;
}

void main() {
    vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y - uOffset;
    float k = (1.0 / sqrt(CAM_D * CAM_D - 1.0)) / uRs;

    vec3 roW = vec3(0.0, 0.0, CAM_D);
    vec3 rdW = normalize(vec3(p * k, -1.0));

    vec3 ldir = normalize(vec3(uLightP * k, -1.0));
    lightWorld = roW + ldir * ((LIGHT_Z - CAM_D) / ldir.z);

    mat3 inv = transpose(uRot);
    vec3 ro = inv * roW;
    vec3 rd = inv * rdW;
    vec3 L = inv * lightWorld;
    vec3 K = inv * softboxDir;

    // Fundo: vazio azul-marinho quase preto
    vec3 bg = vec3(0.0045, 0.0065, 0.011);
    vec3 col = bg;

    float zi = sqrt(1.0 - IRIS_R * IRIS_R);
    float rc = uCorneaR;
    float zc = zi - sqrt(rc * rc - IRIS_R * IRIS_R);

    float tS = sphere(ro, rd, vec3(0.0), 1.0);
    float tC = sphere(ro, rd, vec3(0.0, 0.0, zc), rc);
    bool hitC = tC > 0.0 && (ro + rd * tC).z > zi;
    bool hitS = tS > 0.0 && (ro + rd * tS).z <= zi;

    vec3 lightCol = vec3(1.0, 0.97, 0.93) * uLightI;
    vec3 keyCol = vec3(0.85, 0.9, 1.0) * 0.55;

    bool isC = hitC && (!hitS || tC < tS);
    float tEye = isC ? tC : (hitS ? tS : 1e9);

    // Pele: raymarch do SDF das pálpebras
    float tSkin = -1.0;
    {
        float tb = sphere(roW, rdW, vec3(0.0), 1.6);
        float t = tb > 0.0 ? tb : (CAM_D - 0.75) / -rdW.z;
        for (int i = 0; i < 64; i++) {
            float d = skin(roW + rdW * t);
            if (d < 0.0012) { tSkin = t; break; }
            t += d * 0.85;
            if (t > CAM_D + 1.0) break;
        }
    }
    bool eyeCovered = false;
    if (tEye < 1e8) {
        vec3 pe = roW + rdW * tEye;
        eyeCovered = aperture(qOf(pe)) > 0.0;
    }
    bool isSkin = tSkin > 0.0 && (tSkin < tEye || eyeCovered);
    if (isSkin) { isC = false; hitS = false; }

    if (isSkin) {
        // ---------- Pele ----------
        vec3 P = roW + rdW * tSkin;
        vec3 N = skinNormal(P);
        float r = length(P);
        vec2 q = qOf(P);
        float s = clamp(q.x / LID_W, -1.0, 1.0);
        // poros e textura fina
        vec3 pn = vec3(noise(P * 90.0), noise(P * 90.0 + 17.0), noise(P * 90.0 + 31.0));
        N = normalize(N + pn * 0.16 + vec3(noise(P * 24.0), noise(P * 24.0 + 5.0), 0.0) * 0.08);

        float apd = aperture(q);
        float margin = smoothstep(0.03, 0.0, apd);
        vec3 alb = vec3(0.42, 0.27, 0.22);
        alb *= 1.0 + 0.18 * fbm(P * 6.0, 4) + 0.1 * fbm(P * 40.0, 3);
        alb = mix(alb, vec3(0.44, 0.24, 0.21), smoothstep(0.2, 0.0, apd) * 0.4);          // pálpebra mais rosada
        alb = mix(alb, vec3(0.40, 0.25, 0.26), exp(-pow((q.y - lidLowOpen(q.x) + 0.17) / 0.12, 2.0)) * 0.35); // olheira leve
        alb = mix(alb, vec3(0.55, 0.26, 0.24), margin * 0.6);                                // borda úmida

        vec3 Ls = normalize(lightWorld - P);
        float dL = length(lightWorld - P);
        float atten = 1.0 / (1.0 + 0.5 * dL * dL);
        float nl = dot(N, Ls);
        float wrap = max((nl + 0.45) / 1.45, 0.0);
        float lam = max(nl, 0.0);
        float nk = dot(N, softboxDir);
        float wrapK = max((nk + 0.45) / 1.45, 0.0);

        float keyFall = exp(-dot(P.xy, P.xy) * 0.6);
        vec3 lit = alb * (lightCol * wrap * atten + keyCol * wrapK * 0.45 * keyFall + vec3(0.006, 0.008, 0.014));
        lit += alb * vec3(1.0, 0.32, 0.22) * (wrap - lam) * 0.6 * atten * uLightI;   // subsuperfície
        // oclusão na dobra e junto ao olho
        float crease = exp(-pow((q.y - lidUpOpen(q.x) - 0.2) / 0.035, 2.0)) * (1.0 - s * s) * (1.0 - uBlink);
        lit *= 1.0 - 0.55 * crease;
        lit *= mix(0.4, 1.0, smoothstep(-0.005, 0.05, apd));

        // brilho: oleosidade leve + borda molhada
        vec3 H = normalize(Ls - rdW);
        vec3 HK = normalize(softboxDir - rdW);
        float sp = pow(max(dot(N, H), 0.0), 30.0) * 0.05 + pow(max(dot(N, H), 0.0), 500.0) * 1.2 * margin;
        sp += pow(max(dot(N, HK), 0.0), 60.0) * 0.05 + pow(max(dot(N, HK), 0.0), 600.0) * 1.2 * margin;
        lit += (lightCol * atten + keyCol * 0.5) * sp;

        // some no escuro longe do olho
        lit *= 1.0 - smoothstep(0.9, 2.0, length(P.xy * vec2(0.8, 1.0)) + max(-P.z + 0.6, 0.0));
        col = lit;
    } else if (isC) {
        // ---------- Córnea ----------
        vec3 P = ro + rd * tC;
        vec3 N = normalize(P - vec3(0.0, 0.0, zc));
        float cosi = clamp(-dot(rd, N), 0.0, 1.0);
        float F = 0.025 + 0.975 * pow(1.0 - cosi, 5.0);
        vec3 R = reflect(rd, N);
        vec3 refl = env(uRot * R, uRot * P);

        // Refração (Snell) e interseção com a íris levemente côncava
        vec3 T = refract(rd, N, 1.0 / uIOR);
        float t = (zi - 0.03 - P.z) / T.z;
        vec3 Q = P + T * t;
        for (int i = 0; i < 2; i++) {
            float rr = clamp(length(Q.xy) / IRIS_R, 0.0, 1.0);
            float zq = zi - 0.012 - 0.05 * (1.0 - rr * rr);
            t = (zq - P.z) / T.z;
            Q = P + T * t;
        }
        float r = length(Q.xy);
        vec3 inside;
        vec3 Lq = normalize(L - Q);
        float distL = length(L - Q);
        float atten = 1.0 / (1.0 + 0.15 * distL * distL);

        if (r < uPupil) {
            // pupila: quase preta, com leve reflexo de retina quando a luz está alinhada
            float axis = pow(max(dot(normalize(L), vec3(0.0, 0.0, 1.0)), 0.0), 40.0);
            inside = vec3(0.0012, 0.0011, 0.0014) + vec3(0.0025, 0.0006, 0.0004) * axis;
        } else if (r < IRIS_R) {
            float v = (r - uPupil) / (IRIS_R - uPupil);
            float u = atan(Q.y, Q.x) / TAU + 0.5;
            vec4 tex = polar(uIris, vec2(u, v));
            vec3 alb = hueRotate(dec(tex.rgb), uHue);
            float hgt = tex.a;
            vec2 dir2 = Q.xy / max(r, 1e-4);
            // relevo das fibras: gradiente da altura vira normal
            float gT = textureLod(uIris, vec2(u + 0.0015, v), 1.0).a - textureLod(uIris, vec2(u - 0.0015, v), 1.0).a;
            float gR = textureLod(uIris, vec2(u, v + 0.006), 1.0).a - textureLod(uIris, vec2(u, v - 0.006), 1.0).a;
            vec2 tng = vec2(-dir2.y, dir2.x);
            vec3 nI = normalize(vec3(-(tng * gT * 1.6 + dir2 * gR * 0.8), 1.0) + vec3(-dir2 * 0.25, 0.0));

            float diff = max(dot(nI, Lq) * 0.75 + 0.25, 0.0) * atten;
            float key = max(dot(nI, K) * 0.7 + 0.3, 0.0);
            // sombra do limbo do lado da luz, cáustica do lado oposto
            vec2 l2 = normalize(L.xy + 1e-4);
            float shadow = 1.0 - 0.65 * smoothstep(0.6, 1.0, v) * max(dot(dir2, l2), 0.0);
            float caustic = pow(max(dot(dir2, -l2), 0.0), 2.0) * smoothstep(0.25, 0.95, v) * 0.9 * atten;
            float relief = 0.75 + 0.5 * hgt;
            inside = alb * (lightCol * (diff * shadow + caustic) * relief + keyCol * key * relief * 0.55 + vec3(0.03, 0.04, 0.06));
            // pequena oclusão junto à pupila
            inside *= smoothstep(0.0, 0.05, v) * 0.5 + 0.5;
        } else {
            inside = vec3(0.02, 0.025, 0.03);
        }

        // Limbo: a córnea fica leitosa e encontra a esclera num degradê
        float rp = length(P.xy);
        float limbus = smoothstep(IRIS_R - 0.02, IRIS_R + 0.004, rp);
        vec3 scl = dec(polar(uSclera, vec2(atan(P.y, P.x) / TAU + 0.5, 0.17)).rgb);
        float sd = max(dot(normalize(P), Lq), 0.0) * 0.6 + 0.4;
        inside = mix(inside, scl * (lightCol * sd * atten + keyCol * 0.4) * 0.5, limbus * 0.8);

        col = inside * (1.0 - F) + refl * F;

        // Filme lacrimal: um segundo brilho, muito fino
        vec3 H = normalize(Lq - rd);
        col += lightCol * pow(max(dot(N, H), 0.0), 2200.0) * 6.0;
        col += keyCol * pow(max(dot(N, normalize(K - rd)), 0.0), 900.0) * 1.5;
    } else if (hitS) {
        // ---------- Esclera ----------
        vec3 P = ro + rd * tS;
        vec3 N = P;
        float th = acos(clamp(N.z, -1.0, 1.0));
        float ph = atan(N.y, N.x);
        vec4 tex = polar(uSclera, vec2(ph / TAU + 0.5, th / PI));
        vec3 vesselCol = vec3(0.38, 0.045, 0.035);
        vec3 alb = mix(dec(tex.rgb), vesselCol, clamp(tex.a * uVessels * 0.95, 0.0, 1.0));

        vec3 Lv = normalize(L - P);
        float distL = length(L - P);
        float atten = 1.0 / (1.0 + 0.15 * distL * distL);
        float w = 0.3;
        float nl = dot(N, Lv);
        float wrap = max((nl + w) / (1.0 + w), 0.0);
        // espalhamento subsuperficial aproximado: avermelha o terminador
        float sss = smoothstep(-0.35, 0.1, nl) * smoothstep(0.45, -0.05, nl);
        float nk = dot(N, K);
        float wrapK = max((nk + w) / (1.0 + w), 0.0);

        vec3 lit = alb * (lightCol * wrap * atten + keyCol * wrapK * 0.7 + vec3(0.02, 0.03, 0.05));
        lit += vec3(0.55, 0.10, 0.06) * sss * 0.22 * atten * uLightI;
        lit += vec3(0.30, 0.06, 0.04) * smoothstep(-0.3, 0.1, nk) * smoothstep(0.4, 0.0, nk) * 0.15;

        // escurece nas bordas e oclusão na junção com a córnea
        float facing = max(dot(N, -rd), 0.0);
        lit *= mix(0.08, 1.0, pow(facing, 0.8));
        float thL = asin(IRIS_R);
        lit *= 1.0 - 0.4 * exp(-pow((th - thL - 0.02) / 0.07, 2.0));

        // esclera também é molhada
        float F = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        vec3 refl = env(uRot * reflect(rd, N), uRot * P);
        col = lit + refl * F * 0.3;
        vec3 H = normalize(Lv - rd);
        col += lightCol * pow(max(dot(N, H), 0.0), 900.0) * 1.2 * atten;
    }

    if (!isSkin && tEye < 1e8) {
        vec3 pe = roW + rdW * tEye;
        vec2 qe = qOf(pe);
        float up = lidUp(qe.x), lo = lidLow(qe.x);
        // sombra da pálpebra superior e dos cílios, e um pouco da inferior
        col *= mix(0.12, 1.0, smoothstep(0.0, 0.2, up - qe.y));
        col *= mix(0.35, 1.0, smoothstep(LID_W * 0.98, LID_W * 0.55, abs(qe.x)));
        col *= mix(0.7, 1.0, smoothstep(0.0, 0.035, qe.y - lo));
        // carúncula: o canto interno é rosado e úmido
        float car = smoothstep(-0.72, -0.92, qe.x);
        col = mix(col, vec3(0.30, 0.09, 0.08) * (lightCol * 0.6 + 0.2) * 0.5, car * 0.8);
        // menisco lacrimal: linha de brilho sobre a pálpebra inferior
        float men = exp(-pow((qe.y - lo - 0.012) / 0.006, 2.0)) * smoothstep(LID_W, LID_W * 0.6, abs(qe.x));
        col += lightCol * men * 0.25 + keyCol * men * 0.15;
    }

    // cílios por cima de tudo (q na casca das pálpebras)
    {
        float tL = sphere(roW, rdW, vec3(0.0), 1.17);
        if (tL > 0.0) {
            vec3 pl = roW + rdW * tL;
            float pxq = 0.85 * k / uRes.y;
            float la = lashes(qOf(pl), pxq);
            vec3 lashCol = vec3(0.012, 0.009, 0.008) + lightCol * 0.01;
            col = mix(col, lashCol, la * 0.96);
        }
    }

    // Tonemapping ACES (aprox. de Narkowicz) e gama
    col *= 1.15;
    col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
    outColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;

export const POST = `#version 300 es
${COMMON}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSrc;
uniform vec2 uRes;
uniform float uTime;
uniform float uGrain;
uniform float uBlur;      // 0 = nítido, 1 = bem fora de foco
uniform float uNoise;     // ruído pesado da abertura (cena 01)

vec3 tap(vec2 uv) {
    if (uBlur < 0.01) return texture(uSrc, uv).rgb;
    vec3 s = vec3(0.0);
    float rad = uBlur * 0.025;
    for (int i = 0; i < 16; i++) {
        float a = float(i) * 2.39996;
        float r = sqrt((float(i) + 0.5) / 16.0) * rad;
        s += texture(uSrc, uv + vec2(cos(a), sin(a)) * r * vec2(uRes.y / uRes.x, 1.0)).rgb;
    }
    return s / 16.0;
}

void main() {
    vec2 uv = vUv;
    vec2 c = uv - 0.5;
    float edge = dot(c, c);

    // aberração cromática mínima, só nas bordas
    vec2 ca = c * edge * 0.012;
    vec3 col;
    col.r = tap(uv - ca).r;
    col.g = tap(uv).g;
    col.b = tap(uv + ca).b;

    // vinheta
    col *= 1.0 - 0.55 * smoothstep(0.1, 0.75, edge * 1.6);

    // grão de filme (2–3 %) e o ruído pesado da abertura
    float g = hash13(vec3(gl_FragCoord.xy, floor(uTime * 24.0))) - 0.5;
    col += g * (uGrain + uNoise * 0.35);
    col = mix(col, vec3(hash13(vec3(gl_FragCoord.xy * 0.5, floor(uTime * 24.0) + 7.0))) * 0.18, uNoise * 0.55);

    outColor = vec4(col, 1.0);
}`;
