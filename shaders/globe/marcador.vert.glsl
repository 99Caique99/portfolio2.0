uniform float uSize, uDpr;
varying float vFrente;
void main() {
    vec3 nW = normalize(mat3(modelMatrix) * position);
    vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
    vFrente = smoothstep(0.05, 0.3, dot(nW, normalize(cameraPosition - wp)));
    gl_PointSize = uSize * uDpr;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
