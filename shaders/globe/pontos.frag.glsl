uniform vec3 uPapel, uNevoa, uIrisClaro;
uniform sampler2D uSilhueta;  // alfa da foto do Caíque (o globo some atrás dele)
uniform vec4  uRect;          // quadro da foto em px CSS (x, y, largura, altura)
uniform vec2  uView;          // px CSS
uniform float uDpr, uUsaSilhueta;
varying float vAlpha;
varying float vKind;
varying float vPerto;

void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.32, d);
    vec3 col = vKind < 0.5 ? uPapel : uNevoa;
    col = mix(col, uIrisClaro, vPerto * 0.85);
    float alpha = a * vAlpha;
    if (uUsaSilhueta > 0.001) {
        vec2 css = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr;
        vec2 uv = (css - uRect.xy) / uRect.zw;
        if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
            float s = texture2D(uSilhueta, vec2(uv.x, 1.0 - uv.y)).a;
            alpha *= 1.0 - smoothstep(0.05, 0.5, s) * uUsaSilhueta;
        }
    }
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
}
