// Faixa de projetos da vitrine: uma tira infinita de capturas vista por dentro
// de um cilindro. O recorte em ampulheta (mais estreita no meio, alta nas
// pontas) vem da perspectiva; a velocidade da roda vira borrão e aberração de cor.
precision highp float;

uniform sampler2D uTex0, uTex1, uTex2, uTex3;
uniform vec4  uAspecto;     // proporção (largura/altura) de cada imagem
uniform vec4  uRect;        // retângulo do palco em px CSS (x, y, w, h), origem no topo
uniform vec2  uView;        // tamanho da janela em px CSS
uniform float uDpr;
uniform float uPos;         // posição na tira (1 = um painel)
uniform float uVel;         // velocidade (painéis por quadro, suavizada)
uniform float uN;           // quantos painéis
uniform float uAlpha;
uniform float uHover;       // 0..1 cursor sobre o painel do meio
uniform float uTime;
uniform vec3  uFundo;
uniform float uCel;         // 1 no celular

varying vec2 vUv;

vec3 amostra(float i, vec2 uv) {
    if (i < 0.5) return texture2D(uTex0, uv).rgb;
    if (i < 1.5) return texture2D(uTex1, uv).rgb;
    if (i < 2.5) return texture2D(uTex2, uv).rgb;
    return texture2D(uTex3, uv).rgb;
}
float aspecto(float i) {
    if (i < 0.5) return uAspecto.x;
    if (i < 1.5) return uAspecto.y;
    if (i < 2.5) return uAspecto.z;
    return uAspecto.w;
}

// meia altura da tira em função de x (unidades de altura do palco): estreita no meio
float meiaAltura(float x) {
    float h0 = mix(0.16, 0.13, uCel);
    return h0 + (0.66 - h0) * smoothstep(0.0, 1.0, pow(abs(x) / mix(1.0, 0.55, uCel), 1.5));
}

// cor da tira num ponto (x, y) do palco, deslocado em u por du (para borrão/aberração)
vec3 tira(vec2 p, float du, out float m) {
    float x = p.x;
    // inclinação leve: a tira desce da esquerda para a direita
    float y = p.y + x * 0.08;
    float h = meiaAltura(x);
    // dentro do cilindro: as laterais esticam
    float s = x * (1.0 + 0.55 * x * x);
    float largura = mix(0.95, 0.62, uCel);   // largura de um painel no centro
    float u = s / largura + uPos + 0.5 + du;
    float i = mod(floor(u), uN);
    vec2 luv = vec2(fract(u), y / h * 0.5 + 0.5);
    // fresta entre painéis, inclinada como no vídeo
    float fresta = 0.012 / largura;
    float borda = min(luv.x, 1.0 - luv.x);
    float aa = fwidth(u) * 1.5;
    m = smoothstep(fresta, fresta + aa, borda);
    // a imagem cobre o painel (cover), ancorada no topo
    float aspP = largura * (1.0 + 0.55 * 3.0 * x * x) / (2.0 * h);   // proporção local do painel
    float aspI = aspecto(i);
    vec2 t = luv;
    if (aspI > aspP) t.x = 0.5 + (t.x - 0.5) * aspP / aspI;
    else t.y = 1.0 - (1.0 - t.y) * aspI / aspP;       // ancora o topo da captura
    return amostra(i, clamp(t, 0.001, 0.999));
}

void main() {
    // pixel em px CSS, origem no topo
    vec2 px = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr;
    vec2 q = (px - uRect.xy) / uRect.zw;
    if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) discard;
    // palco: centro (0,0), altura 1
    vec2 p = vec2((q.x - 0.5) * uRect.z / uRect.w, 0.5 - q.y - 0.02);
    float x = p.x;

    // recorte em ampulheta com borda suave
    float yInc = p.y + x * 0.08;
    float h = meiaAltura(x);
    float dentro = smoothstep(0.0, 2.0 / uRect.w, h - abs(yInc));
    if (dentro <= 0.0) discard;

    // borrão de movimento + aberração de cor proporcionais à velocidade
    float v = clamp(uVel, -0.6, 0.6);
    float lado = smoothstep(0.15, 1.1, abs(x));          // as pontas borram mais
    float esp = v * (0.06 + 0.25 * lado);
    vec3 cor = vec3(0.0);
    float mm = 0.0;
    for (int k = -2; k <= 2; k++) {
        float o = float(k) / 2.0 * esp;
        float m;
        vec3 c = tira(p, o, m);
        cor += c * m;
        mm += m;
    }
    cor /= max(mm, 0.001);
    float m0; vec3 cr = tira(p, esp * 0.9 + 0.004 * lado, m0);
    float m1; vec3 cb = tira(p, -esp * 0.9 - 0.004 * lado, m1);
    cor = vec3(mix(cor.r, cr.r, 0.7), cor.g, mix(cor.b, cb.b, 0.7));
    float mascara = mm / 5.0;

    // laterais mais escuras e veladas (profundidade), o painel do meio acende no hover
    float centro = 1.0 - smoothstep(0.0, 0.9, abs(x));
    cor *= mix(0.55, 1.0, centro) * (1.0 + uHover * 0.08 * centro);
    cor = mix(cor, uFundo, lado * 0.35);
    cor = mix(uFundo, cor, mascara);

    gl_FragColor = vec4(cor, dentro * uAlpha);
}
