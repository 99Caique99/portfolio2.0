uniform float uTime, uDpr;
attribute float aRand;
varying float vA;
void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vA = (0.25 + 0.75 * aRand) * (0.6 + 0.4 * sin(uTime * (0.6 + aRand) + aRand * 50.0));
    gl_PointSize = max(1.0, (aRand > 0.94 ? 2.0 : 1.2) * uDpr);
    gl_Position = projectionMatrix * mv;
}
