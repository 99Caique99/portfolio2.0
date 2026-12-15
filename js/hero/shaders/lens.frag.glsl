uniform sampler2D uPhoto;
uniform vec4  uRect;
uniform vec2  uLensPos;
uniform float uLensR, uMag, uBarrel, uCA, uIrid, uGridW, uGridAmt, uAlpha, uTime;
uniform mat3  uRot;
uniform vec3  uLine, uBg, uMeridiano;
varying vec2 vLocal;
varying vec2 vOff;

vec4 photo(vec2 px){
  vec2 uv = (px - uRect.xy) / uRect.zw;
  vec4 c = texture2D(uPhoto, vec2(uv.x, 1.0 - uv.y));
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  return c * inside;
}

float aaLine(float d, float w){
  float fw = fwidth(d) * w;
  return 1.0 - smoothstep(fw * 0.5, fw * 1.5, abs(d));
}

float gridLines(vec2 q, float z){
  vec3 s = uRot * vec3(q.x, -q.y, z);
  float l = 0.0;
  l = max(l, aaLine(s.y - 0.42, uGridW));
  l = max(l, aaLine(s.y + 0.05, uGridW));
  l = max(l, aaLine(s.y + 0.55, uGridW));
  // círculo pequeno e fixo perto da borda superior direita
  l = max(l, aaLine(length(q - vec2(0.46, -0.52)) - 0.11, uGridW));
  return l;
}

void main(){
  vec2 q = vLocal;
  float r = length(q);

  // sombra externa: anel escuro bem suave fora da borda
  if (r > 1.0) {
    float sh = (1.0 - smoothstep(1.0, 1.0 + 20.0 / uLensR, r)) * 0.03;
    if (sh <= 0.0) discard;
    gl_FragColor = vec4(0.0, 0.0, 0.0, sh * uAlpha);
    return;
  }

  float z = sqrt(max(1.0 - r * r, 0.0));

  // 1. ampliação + barril esférico: as bordas puxam conteúdo de mais longe
  vec2 refr = vOff / uMag * (1.0 + uBarrel * pow(r, 2.2));

  // 2. aberração cromática radial, crescendo com r^3
  float ca = uCA * pow(r, 3.0);
  vec4 cr = photo(uLensPos + refr * (1.0 + ca));
  vec4 cg = photo(uLensPos + refr);
  vec4 cb = photo(uLensPos + refr * (1.0 - ca));
  vec3 col = vec3(cr.r, cg.g, cb.b);
  float a = cg.a;
  col = mix(uBg, col, a);

  // 3. franja iridescente (filme fino) só na borda, mais forte longe da luz (luz no topo esquerdo)
  float rim = smoothstep(0.80, 1.0, r);
  float away = 0.6 + 0.4 * dot(normalize(q + 1e-4), normalize(vec2(1.0, 1.0)));
  vec3 irid = 0.5 + 0.5 * cos(6.2831 * (r * 3.0 + vec3(0.0, 0.33, 0.67) + uTime * 0.05));
  col = mix(col, col + irid * 0.35, rim * uIrid * away);

  // 4. Fresnel + sombra interna na base
  col += pow(1.0 - z, 3.0) * 0.25;
  col *= 1.0 - smoothstep(0.2, 1.0, q.y) * 0.25;

  // 5. grade em wireframe girando como bola rolando
  col = mix(col, uLine, gridLines(q, z) * uGridAmt);
  // meridiano tracejado em latão (ecoa o globo)
  {
    vec3 sm = uRot * vec3(q.x, -q.y, z);
    float traco = step(0.5, fract(sm.y * 9.0));
    col = mix(col, uMeridiano, aaLine(sm.x, uGridW * 1.2) * step(0.0, sm.z) * traco * min(1.0, uGridAmt * 1.4));
  }

  // 6. contorno de 1 px
  col = mix(col, uLine, smoothstep(1.0 - 1.5 / uLensR, 1.0, r));

  float edge = 1.0 - smoothstep(1.0 - 0.75 / uLensR, 1.0, r);
  gl_FragColor = vec4(col, uAlpha * max(edge, 0.0001));
}
