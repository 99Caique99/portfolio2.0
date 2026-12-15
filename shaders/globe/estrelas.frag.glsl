uniform vec3 uPapel;
uniform float uAlpha;
varying float vA;
void main() {
    float d = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(uPapel, smoothstep(0.5, 0.2, d) * vA * uAlpha * 0.7);
}
