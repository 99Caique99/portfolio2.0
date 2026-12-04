// Campo de estrelas fixo atrás do site todo, com parallax leve no scroll.
uniform float uTime, uDpr, uScroll, uAlpha;
uniform vec2 uView;
attribute vec2 aPos;   // 0..1 na viewport (com sobra para o parallax)
attribute vec4 aRand;
attribute float aKind;  // 0 = estrela, 1 = ponto da grade de fundo (fixo, bem apagado)
varying float vA;
void main(){
  vec2 p = aPos * uView;
  if (aKind > 0.5) {
    vA = mix(0.05, 0.13, aRand.x) * uAlpha;
    gl_PointSize = max(1.0, floor(uDpr));
    gl_Position = projectionMatrix * vec4(p, 0.0, 1.0);
    return;
  }
  p.y = mod(p.y - uScroll * 0.05, uView.y * 1.1) - uView.y * 0.05;
  float tw = 0.5 + 0.5 * sin(uTime * (0.6 + aRand.y * 2.4) + aRand.z * 6.2831);
  float base = mix(0.15, 0.5, aRand.x);
  vA = base * mix(1.0, tw, step(0.6, aRand.w)) * uAlpha;
  gl_PointSize = max(1.0, uDpr);
  gl_Position = projectionMatrix * vec4(p, 0.0, 1.0);
}
