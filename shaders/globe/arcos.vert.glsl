// Arcos de luz saindo de Brasília: um cometa corre em cada arco
uniform float uTime;
attribute float aT;      // 0..1 ao longo do arco
attribute float aArco;   // índice do arco
varying float vT;
varying float vArco;
varying float vVis;
void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec3 ro = cameraPosition;
    vec3 rd = wp.xyz - ro;
    float L = length(rd);
    rd /= L;
    float b = dot(ro, rd);
    float h = b * b - dot(ro, ro) + 1.0;
    float t = -b - sqrt(max(h, 0.0));
    vVis = (h > 0.0 && t > 0.0 && t < L) ? 0.0 : 1.0;
    vT = aT;
    vArco = aArco;
    gl_Position = projectionMatrix * viewMatrix * wp;
}
