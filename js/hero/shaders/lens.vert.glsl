// Quad do tamanho da lente (com sobra para a sombra externa), não a tela inteira:
// só os pixels perto da lente rodam o shader de vidro.
uniform vec2 uLensPos;
uniform float uLensR, uPad;
uniform vec3 uSquash;      // direção (xy) e fator de estiramento (z)
varying vec2 vLocal;       // coordenada normalizada da lente, |q| <= 1 dentro do vidro
varying vec2 vOff;         // deslocamento em px a partir do centro, já com o squash
void main(){
  vec2 local = position.xy * uPad;
  local.y = -local.y;      // y para baixo, como a tela
  vec2 o = local * uLensR;
  vec2 dir = uSquash.xy;
  float s = uSquash.z;
  float along = dot(o, dir);
  o += dir * along * (s - 1.0);
  o -= (o - dir * dot(o, dir)) * (1.0 - inversesqrt(s));
  vLocal = local;
  vOff = o;
  gl_Position = projectionMatrix * vec4(uLensPos + o, 0.0, 1.0);
}
