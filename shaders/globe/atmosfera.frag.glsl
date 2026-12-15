// Atmosfera fresnel em --iris. uModo 0 = borda fina na esfera; 1 = halo largo (BackSide)
uniform vec3 uIris, uIrisClaro;
uniform float uAlpha, uModo;
uniform vec3 uSolW;         // Sol (mundo): o lado do dia brilha mais
uniform sampler2D uSilhueta;
uniform vec4  uRect;
uniform vec2  uView;
uniform float uDpr, uUsaSilhueta;
varying vec3 vN;
varying vec3 vV;
void main() {
    float f = dot(normalize(vN), normalize(vV));
    float a;
    vec3 col;
    if (uModo < 0.5) {
        a = pow(1.0 - max(f, 0.0), 3.2) * 0.75;
        col = mix(uIris, uIrisClaro, pow(1.0 - max(f, 0.0), 5.0));
    } else {
        // lado de dentro da casca maior: f é negativo, mais forte rente ao globo
        a = pow(smoothstep(0.0, 0.6, -f), 2.4) * 0.22;
        col = mix(uIris, uIrisClaro, pow(smoothstep(0.0, 0.6, -f), 4.0) * 0.5);
    }
    a *= mix(0.5, 1.3, smoothstep(-0.4, 0.7, dot(normalize(vN), uSolW)));
    // atrás do Caíque a atmosfera some (a foto fica limpa)
    if (uUsaSilhueta > 0.001) {
        vec2 css = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr;
        vec2 uv = (css - uRect.xy) / uRect.zw;
        if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0)
            a *= 1.0 - smoothstep(0.05, 0.5, texture2D(uSilhueta, vec2(uv.x, 1.0 - uv.y)).a) * uUsaSilhueta;
    }
    gl_FragColor = vec4(col * a * uAlpha, 1.0);
}
