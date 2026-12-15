// Pontos do globo: terra (aKind 0), graticulado de 15° (1) e oceano esparso (2).
// Efeitos: dia/noite pela posição real do Sol, luzes de cidade no lado escuro,
// reflexo do Sol no oceano, onda onde o cursor toca, varredura de radar e montagem.
uniform float uTime, uDpr, uSize, uAlpha, uScaleH, uMontagem;
uniform vec3  uAlvo;      // Brasília (objeto)
uniform vec3  uSol;       // direção do Sol (objeto)
uniform vec4  uMouse;     // ponto do cursor na esfera (objeto) + força
attribute float aKind;
attribute float aRand;
varying float vAlpha;
varying float vKind;
varying float vPerto;
varying float vDia;
varying float vCidade;
varying float vBrilho;
varying float vToque;

void main() {
    vec3 n = normalize(position);

    // montagem: cada ponto chega de fora com atraso próprio
    float m = clamp(uMontagem * 1.6 - aRand * 0.6, 0.0, 1.0);
    m = 1.0 - pow(1.0 - m, 3.0);
    vec3 p = mix(n * (2.2 + aRand * 3.0), position, m);

    // toque do cursor: os pontos sobem e uma onda corre em volta
    float d = distance(n, uMouse.xyz);
    float bump = exp(-d * d / 0.012) * uMouse.w;
    float onda = sin(d * 38.0 - uTime * 7.0) * exp(-d * 5.0) * uMouse.w;
    p *= 1.0 + bump * 0.07 + onda * 0.012 * step(aKind, 0.5);
    vToque = bump + max(onda, 0.0) * 0.4;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec3 nW = normalize(mat3(modelMatrix) * n);
    vec3 wp = (modelMatrix * vec4(p, 1.0)).xyz;
    vec3 toCam = normalize(cameraPosition - wp);
    float facing = dot(nW, toCam);
    float frente = smoothstep(-0.15, 0.35, facing);
    float borda = smoothstep(0.35, 0.0, abs(facing)) * step(0.0, facing);

    // dia e noite (terminador suave)
    vDia = smoothstep(-0.12, 0.18, dot(n, uSol));
    vCidade = (aKind < 0.5 && aRand > 0.8) ? (1.0 - vDia) * (0.7 + 0.3 * sin(uTime * 2.0 + aRand * 60.0)) : 0.0;

    // varredura: uma faixa de latitude que sobe e desce devagar
    float scan = exp(-pow((n.y - sin(uTime * 0.35) * 0.95) * 14.0, 2.0));

    if (aKind < 0.5) {
        vAlpha = mix(0.06, 0.92, frente) * mix(0.42, 1.0, vDia) + borda * 0.22 + scan * 0.35 * frente;
        vAlpha *= 0.88 + 0.12 * sin(uTime * 1.3 + aRand * 40.0);
        vAlpha = max(vAlpha, vCidade * frente);
        vBrilho = scan;
    } else if (aKind < 1.5) {
        vAlpha = mix(0.03, 0.2, frente) + scan * 0.25 * frente;
        vBrilho = scan;
    } else {
        // oceano: quase invisível, acende no reflexo do Sol (vista da câmera)
        vec3 solW = normalize(mat3(modelMatrix) * uSol);
        float glint = pow(max(dot(reflect(-solW, nW), toCam), 0.0), 40.0);
        vAlpha = (0.05 + glint * 1.4) * frente * vDia + 0.02 * frente;
        vBrilho = glint;
    }
    vAlpha *= uAlpha * m + (1.0 - m) * 0.6 * uAlpha;
    vAlpha += vToque * 0.6 * frente * uAlpha;
    vKind = aKind;
    vPerto = smoothstep(0.985, 0.9995, dot(n, uAlvo));

    float s = uSize * (aKind < 0.5 ? 1.0 : (aKind < 1.5 ? 0.75 : 0.85)) * mix(0.8, 1.15, aRand);
    s *= 1.0 + bump * 0.9 + vCidade * 0.4;
    gl_PointSize = max(1.0, s * uDpr * uScaleH / -mv.z);
    gl_Position = projectionMatrix * mv;
}
