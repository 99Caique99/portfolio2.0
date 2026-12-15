uniform vec3 uIrisClaro, uLatao;
uniform float uTime, uAlpha;
varying float vT;
varying float vArco;
varying float vVis;
void main() {
    // cada arco tem seu ciclo; a cabeça corre de 0 a 1,3 e o rastro fica para trás
    float ciclo = fract(uTime * 0.16 + vArco * 0.37);
    float cabeca = ciclo * 1.35;
    float atras = cabeca - vT;
    float rastro = step(0.0, atras) * exp(-atras * 5.0);
    float base = 0.09;
    vec3 col = mix(uIrisClaro, uLatao, smoothstep(0.6, 1.0, vT) * 0.6);
    float a = (base + rastro * 0.95) * vVis * uAlpha;
    gl_FragColor = vec4(col, a);
}
