# Pendências do Caíque (site novo)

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
