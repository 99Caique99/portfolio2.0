// Anel orbital (linha) e satélite: some atrás do globo (teste de raio contra a esfera unitária)
uniform float uAng;     // posição do satélite no anel (rad)
uniform float uSize, uDpr, uScaleH;
attribute float aAng;   // ângulo do vértice no anel
varying float vVis;
varying float vRastro;
varying float vAngV;
void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec3 ro = cameraPosition;
    vec3 rd = wp.xyz - ro;
    float L = length(rd);
    rd /= L;
    float b = dot(ro, rd);
    float h = b * b - dot(ro, ro) + 1.0;
    float t = -b - sqrt(max(h, 0.0));
    vVis = (h > 0.0 && t > 0.0 && t < L) ? 0.12 : 1.0;
    float dA = mod(uAng - aAng + 6.28318, 6.28318);
    vRastro = exp(-dA * 2.2);
    vAngV = aAng;
    vec4 mv = viewMatrix * wp;
    gl_PointSize = max(1.0, uSize * uDpr * uScaleH / -mv.z);
    gl_Position = projectionMatrix * mv;
}
