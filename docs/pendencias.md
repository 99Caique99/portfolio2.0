# Pendências do Caíque (site novo)

## Site-história (branch historia-3d)

- **Boneco 3D**: hoje é o boneco feito em código (`js/avatar/Boneco.js`). Para trocar pelo modelo do Meshy:
  1. Exportar `.glb` com textura, malha reduzida (20 a 30 mil faces) e as animações Walking, Idle e Wave.
  2. Salvar como `assets/avatar.glb`.
  3. Em `js/config.js`, trocar `modelo: null` por `modelo: new URL('../assets/avatar.glb', import.meta.url).href`.
  Se o arquivo falhar, o site volta sozinho para o boneco de código.
- **Falas do boneco**: as de cada capítulo ficam em `data-fala-cap` no `index.html`; as dos projetos em `data-fala-parada`; as do clique em `FALAS_CLIQUE` (`js/config.js`).
- **Enquadramento da foto x boneco**: a foto do hero e a câmera inicial em `js/avatar/Cena.js` usam a mesma escala (foto com 80vh de altura). Se trocar a foto, ajuste os dois juntos.


Tudo isso fica em `js/config.js`. Enquanto estiver vazio, o site mostra a versão segura (nada inventado).

1. **Links das redes** (`LINKS`): WhatsApp, Instagram e LinkedIn ainda estão com `'#'`.
2. **Preços e prazos** (`SERVICOS`): `aPartirDe` em reais e `prazo` (ex.: "7 dias"). Sem preço, o card mostra "Sob consulta". Revise também os textos dos três serviços.
3. **Depoimentos** (`DEPOIMENTOS`): só aparecem se você colocar depoimentos reais (`{ citacao, nome, cargo, projeto }`).
4. **Scores do Lighthouse** (`SCORES`): medir o site no ar em https://pagespeed.web.dev (celular) e preencher `{ data: 'DD/MM/AAAA', performance, acessibilidade, boasPraticas, seo }`. Só então os anéis aparecem no Método.
5. **"Resposta em até 24 h"**: não foi colocado. Me avise se quiser.
6. **Showreel e indicação**: fora, até você mandar o vídeo ou as regras.

## Observações da verificação (04/12/2026)

- `node js/verify-content.mjs`: 60/60 itens ok (fotos, 3 projetos, formulário Mailchimp, LINKS, SEO).
- Lighthouse no ambiente de teste (WebGL em software, sem acesso ao i.ibb.co): acessibilidade 97, boas práticas 96, SEO 100. Performance 46 não vale como medida: o teste roda o WebGL em software. A medição de verdade é a do item 4.
- O único alerta de contraste é o efeito do manifesto (palavras apagadas antes de rolar), que é proposital.
