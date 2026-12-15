// Pontos do globo: continentes (aKind = 0) e graticulado de 15° (aKind = 1).
// Esfera unitária; a câmera é quem se move (ScrollTrigger).
uniform float uTime, uDpr, uSize, uAlpha, uScaleH;
uniform vec3  uAlvo;          // direção de Brasília (espaço do objeto)
attribute float aKind;
attribute float aRand;
varying float vAlpha;
varying float vKind;
varying float vPerto;

void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 nW = normalize(mat3(modelMatrix) * position);
    vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
    vec3 toCam = normalize(cameraPosition - wp);
    float facing = dot(nW, toCam);

    float frente = smoothstep(-0.15, 0.35, facing);
    float borda = smoothstep(0.35, 0.0, abs(facing)) * step(0.0, facing);   // brilho no limbo
    if (aKind < 0.5) {
        vAlpha = mix(0.06, 0.78, frente) + borda * 0.2;
        // cintila de leve, cada ponto no seu tempo
        vAlpha *= 0.85 + 0.15 * sin(uTime * 1.3 + aRand * 40.0);
    } else {
        vAlpha = mix(0.03, 0.22, frente);
    }
    vAlpha *= uAlpha;
    vKind = aKind;
    // halo azul ao redor de Brasília
    vPerto = smoothstep(0.985, 0.9995, dot(normalize(position), uAlvo));

    float s = uSize * (aKind < 0.5 ? 1.0 : 0.75) * mix(0.8, 1.15, aRand);
    gl_PointSize = max(1.0, s * uDpr * uScaleH / -mv.z);
    gl_Position = projectionMatrix * mv;
}
