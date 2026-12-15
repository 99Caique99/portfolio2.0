// Ponto quadrado de borda dura (gl_PointSize sem recorte já é um quadrado).
uniform vec3 uInk, uPink, uRed, uSombra;
uniform float uOpacity;
varying float vAlpha;
varying float vTint;
void main(){
  vec3 tint = mix(uPink, uRed, smoothstep(0.4, 1.0, vTint));
  // pontos mais apagados (sombras) puxam para o azul claro
  vec3 ink = mix(uInk, uSombra, smoothstep(0.75, 0.45, vAlpha) * 0.55);
  vec3 col = mix(ink, tint, clamp(vTint * 0.85, 0.0, 1.0));
  gl_FragColor = vec4(col, vAlpha * uOpacity);
}
