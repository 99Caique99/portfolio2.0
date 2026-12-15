// Brasília: ponto firme + dois anéis que se expandem (pulso)
uniform vec3 uIrisClaro;
uniform float uTime, uAlpha;
varying float vFrente;
void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c) * 2.0;
    float nucleo = smoothstep(0.16, 0.1, r);
    float a = nucleo;
    for (int i = 0; i < 2; i++) {
        float k = fract(uTime * 0.55 + float(i) * 0.5);
        float rr = mix(0.12, 1.0, k);
        a += smoothstep(0.05, 0.0, abs(r - rr)) * (1.0 - k) * 0.9;
    }
    a *= vFrente * uAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uIrisClaro, a);
}
