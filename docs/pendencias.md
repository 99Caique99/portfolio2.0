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

## Órbita (15/12/2026, branch redesign-orbita)

O site inteiro agora sai do Vite (`npm run build` gera `dist/`). O `netlify.toml` já manda o Netlify rodar o build e publicar `dist/`. Nada disso está na `main` ainda.

Pendências novas:

7. **Licença da foto do olho** (`assets/olho-real.webp`): falta o link de origem e a licença em `assets/CREDITOS.md` antes de publicar.
8. **Globo igual ao orbita.bar**: este ambiente não abre o orbita.bar nem as imagens dele. O globo foi feito sem ver a referência. Falta um print ou vídeo do globo de lá.
9. **Vitrine (Destaques)**: refeita na linha do josesentis.com: abas [Destaques]/[Arquivo], roda de nomes numerados em loop infinito, cartão no meio, ficha (cliente, tipo, ano), "Visitar projeto" e o cartão "[:)] Surpresa, sou eu!" levando ao Sobre. Feita sem ver o site (só o texto dele); um print ou vídeo do josesentis ajudaria a acertar o movimento.

Verificação:

- `node js/verify-content.mjs`: 60/60. O `theme-color` passou para `#0A0B0F` (paleta nova), e o inventário foi atualizado junto.
- Lighthouse (celular simulado, WebGL em software, sem acesso ao i.ibb.co): acessibilidade 97, boas práticas 96, SEO 92 (o robots.txt foi acrescentado depois e deve levar a 100). Performance 36, com LCP de 5,9 s e TBT inflado pelo WebGL em software. **Não vale como medida.** O LCP espera a abertura do olho terminar na primeira visita; na segunda visita da sessão a abertura é pulada. Medir no ar em https://pagespeed.web.dev.
- JS inicial: cerca de 208 KB gzip (three.js + GSAP somam 174 KB). Passa um pouco da meta de 200 KB; o próximo corte é carregar o olho só na primeira visita e importar só as partes usadas do three.
- Contraste: o único alerta continua sendo o efeito proposital do texto que acende com o scroll (Manifesto e Sobre).
