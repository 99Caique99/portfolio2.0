// Quad em tela cheia: a faixa é desenhada só no retângulo do palco (uRect)
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
