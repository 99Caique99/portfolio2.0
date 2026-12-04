// Pontos do busto. Coordenadas em pixels CSS, origem no topo esquerdo, y para baixo.
// aHome está normalizado (0..1) dentro do quadro da foto: assim um resize só muda
// o uniforme uRect e a geometria não precisa ser refeita (aHome também é o UV da foto).
uniform float uTime, uProgress, uDpr, uPointSize, uLensR, uLensAlpha, uHalo, uBulge;
uniform vec2  uLensPos;
uniform vec4  uRect;          // x, y, largura, altura do quadro da foto
attribute vec2 aHome;
attribute float aLum;
attribute vec4 aRand;
varying float vAlpha;
varying float vTint;

void main(){
  vec2 home = uRect.xy + aHome * uRect.zw;
  vec2 p = home;

  // 1. respiração: jitter sub-pixel
  p += curl(home * 0.004, uTime * 0.15) * 0.4;

  // 2. bojo perto da lente
  vec2 d = p - uLensPos;
  float r = length(d) + 1e-4;
  float ring = smoothstep(uLensR * 1.35, uLensR, r) * step(uLensR, r);
  p += (d / r) * ring * uBulge * uLensAlpha;

  // 3. dissolução: atraso individual + varredura diagonal (de baixo para cima)
  //    1.85 (e não 1.6) para que todo ponto chegue a k = 1 quando uProgress = 1
  float sweep = clamp(uProgress * 1.85 - aRand.x * 0.6 - (1.0 - aHome.y) * 0.25, 0.0, 1.0);
  float k = sweep * sweep;
  if (k > 0.0) {
    vec2 wind = vec2(0.9, -1.0) * (180.0 + aRand.z * 420.0);
    p += wind * k + curl(home * 0.01 + aRand.zw * 3.0, uTime * 0.4) * 140.0 * k;
  }
  vAlpha = (1.0 - k) * (0.55 + aLum * 0.45);

  // 4. halo rosa
  vTint = smoothstep(uLensR * 1.4, uLensR, r) * uLensAlpha * uHalo;

  // 5. dentro da lente os pontos somem (o vidro cobre)
  float inside = 1.0 - step(uLensR - 1.0, r);
  vAlpha *= 1.0 - inside * uLensAlpha;

  // 6. pixel de verdade: tamanho inteiro e centro alinhado à grade de pixels do aparelho,
  //    senão pontos vizinhos se fundem em linhas (moiré)
  float s = max(1.0, floor(uPointSize * uDpr * mix(0.9, 1.4, aLum) * (1.0 + k * 0.8)));
  vec2 dev = p * uDpr;
  dev = mod(s, 2.0) > 0.5 ? floor(dev) + 0.5 : floor(dev + 0.5);
  p = dev / uDpr;

  gl_PointSize = s;
  gl_Position = projectionMatrix * vec4(p, 0.0, 1.0);
}
