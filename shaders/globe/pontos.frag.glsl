uniform vec3 uPapel, uNevoa, uIrisClaro, uIris, uLatao;
varying float vAlpha;
varying float vKind;
varying float vPerto;
varying float vDia;
varying float vCidade;
varying float vBrilho;
varying float vToque;

void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.3, d);
    vec3 col;
    if (vKind < 0.5) {
        // terra: papel no dia, azul frio na noite, latão nas cidades acesas
        col = mix(mix(uIris, uNevoa, 0.5), uPapel, vDia);
        col = mix(col, uLatao * 1.15, clamp(vCidade * 1.2, 0.0, 1.0));
        col = mix(col, uIrisClaro, vBrilho * 0.5);
    } else if (vKind < 1.5) {
        col = mix(uNevoa, uIrisClaro, vBrilho * 0.6);
    } else {
        col = mix(uIris, mix(uIrisClaro, vec3(1.0), 0.4), clamp(vBrilho, 0.0, 1.0));
    }
    col = mix(col, uIrisClaro, clamp(vPerto * 0.85 + vToque * 0.7, 0.0, 1.0));
    float alpha = a * vAlpha;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
}
