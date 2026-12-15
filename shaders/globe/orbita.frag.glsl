uniform vec3 uLatao;
uniform float uAlpha, uPonto;
varying float vVis;
varying float vRastro;
void main() {
    float a;
    if (uPonto > 0.5) {
        float d = length(gl_PointCoord - 0.5);
        a = smoothstep(0.5, 0.15, d) + smoothstep(0.5, 0.0, d) * 0.4;
    } else {
        a = 0.22 + vRastro * 0.6;
    }
    gl_FragColor = vec4(uLatao, a * vVis * uAlpha);
}
