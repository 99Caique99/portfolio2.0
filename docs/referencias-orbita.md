# Referências do "Órbita" e plano técnico

Data: 15/12/2026. Branch: `redesign-orbita`.

## Como foi estudado (e o limite disso)

O prompt pede abrir cada site num navegador de verdade, gravar a tela e inspecionar canvas e shaders. **Isso ainda não foi possível:**

- A rede do ambiente de desenvolvimento bloqueia orbita.bar, portfolio-zxc.com, josesentis.com, awwwards.com e os CDNs de imagem deles (static.tildacdn.com, assets.awwwards.com).
- Não havia Chrome do Caíque conectado.
- Só deu para ler cada página por um leitor de texto (HTML convertido, sem CSS, sem scripts executados, sem imagens) e a ficha do Awwwards.

Foi criado um ambiente de nuvem pessoal chamado **portfolio2.0** que libera exatamente esses hosts. Ao selecioná-lo em Configurações do projeto → Ambiente de nuvem, a próxima sessão consegue abrir os três sites num Chromium, gravar e inspecionar (Spector.js) e completar as seções marcadas com **A VERIFICAR** abaixo.

Regra do prompt: se algo não bater com o site, vale o site. Onde não deu para ver o site, segui o prompt e marquei.

## 1. orbita.bar (globo)

O que o HTML confirma:

| Item | Site | Situação |
|---|---|---|
| Plataforma | Tilda (imagens em static.tildacdn.com / thb.tildacdn.com) | Confirmado |
| Bar Órbita, Moscou | "Орбита", Yauzskaya 1/15, Kitay-gorod; slogan "Move together with Orbita" | Confirmado |
| Globo em WebGL | O leitor não mostra nenhum `<canvas>` nem vídeo. A primeira imagem depois dos logos é `photo.png` (sem alt), seguida de `Ellipse_34.png` | **Divergência provável:** o globo parece ser imagem (talvez animada por um Zero Block do Tilda, com rotação em CSS), não uma cena 3D |
| Programa "Орбитальность" | Seção com elipses (`Ellipse_45`), `Subtract.png` e grupos SVG (anéis orbitais?) | A VERIFICAR (visual) |

**A VERIFICAR com o navegador:** o que `photo.png` mostra, se gira (e em quanto tempo), se reage ao mouse ou ao scroll, e como fica no celular.

**Consequência para o plano:** como a referência provavelmente não é 3D, o globo vai seguir o ponto de partida do prompt (esfera de pontos com continentes amostrados de uma máscara equirretangular, atmosfera fresnel em `--iris`, anel orbital em latão com satélite). Quando eu conseguir ver a imagem, ajusto a aparência (densidade de pontos, contorno, cor) para lembrar a do Órbita, sem copiar o arquivo.

## 2. portfolio-zxc.com (olho-relógio)

O que o HTML e o Awwwards confirmam:

| Item | Site | Situação |
|---|---|---|
| Ficha | PORTFOLIO ZXC, J. Zhixin Chen, Menção Honrosa em 03/08/2026; "A tactile keyboard metamorphosed through playful project interactions" | Confirmado |
| Stack | Three.js, Blender, Vite | Confirmado |
| Elemento "Clockwork Iris Entry Screen" | Categoria **Loading**, na home | Confirmado (nome e categoria) |
| Tela de carregamento | Texto "Loading scene..." com "0%" | Confirmado |
| Entrada | Ano 2026, nome, botão "Enter Portfolio" e opção "enter without music" | Confirmado. **Diferença:** o site tem música; o nosso não tem (não foi pedido). O botão vira "Entrar" |
| Depois da entrada | Cena de sala com teclado, contador "INTERACTIONS 0/12", "click table to view projects" | Fora do escopo (não estamos copiando a sala) |

**A VERIFICAR com o navegador:** o desenho real do olho (quantos anéis, se a pupila é diafragma, se há pálpebra), os tempos da abertura, a reação ao mouse e a transição para a cena. A ficha do Awwwards não descreve o visual.

## 3. josesentis.com (vitrine de projetos)

| Item | Site | Situação |
|---|---|---|
| Fundo | `theme-color` #e3e7ea | Confirmado |
| Navegação | "[Featured]" (home), "[About]", "[Archive]" (página `/archive/`), "LET'S TALK!" (mailto), menu com "Close" | Confirmado. Os colchetes fazem parte do estilo |
| Lista em loop | O bloco de 10 projetos aparece **duas vezes** no HTML | Confirmado (loop infinito por repetição) |
| Numeração | 01 a 05, depois um item sem número "[:)] Surprise, it's me!" que leva ao About, depois 06 a 10 | Confirmado. **Detalhe que o prompt não citava:** o cartão-surpresa no meio da lista |
| Detalhe do projeto | "Visit project" e linha "Client Year" | Confirmado |
| Featured x Archive | São **páginas diferentes** (home = Featured, `/archive/` = Archive) | **Diferença:** no nosso site as duas formas ficam na mesma página (lista primeiro, vitrine depois), como o prompt pede |

**A VERIFICAR com o navegador:** se as imagens são planos WebGL, a curvatura com a velocidade, o easing do scroll, o cursor e o comportamento no celular.

**Sugestão:** usar a ideia do cartão-surpresa na nossa vitrine: com 3 projetos duplicados, um cartão "[:)] Sou eu" entre eles (levando ao Sobre) deixa o loop menos óbvio. Só faço se você aprovar.

## Plano técnico

### Arquitetura

- **Vite 8.4** (build estático; o Netlify roda `npm run build` e publica `dist/`), **Three.js 0.187**, **GSAP 3.15** + ScrollTrigger, **Lenis 1.3**, **lil-gui 0.21** só com `?debug`. Versões conferidas no npm em 15/12/2026.
- Um renderer, uma cena, um `requestAnimationFrame` (o ticker do GSAP). Pausa com a aba oculta (`visibilitychange`) e com o canvas fora da tela (IntersectionObserver).
- Máquina de estados: `intro → hero → arquivo → vitrine → resto`. Cada estado tem câmera, uniforms e quais objetos desenham. O ScrollTrigger move a câmera; o DOM não é animado para fazer parallax.
- Estrutura: `js/scene/{Renderer,Eye,Globe,Showcase,Transitions}.js`, `js/fx/{Dither,ColorReveal}.js`, `shaders/**.glsl` (importados com `?raw`), parâmetros em `js/config.js` (`ORBITA`).
- JS inicial < 200 KB gzip: o HTML e o CSS chegam primeiro com o texto real; Three e as cenas entram por `import()` dinâmico. A abertura nunca segura o conteúdo por mais de 4 s.

### Olho-relógio (feito, ver protótipo)

Shader único em tela cheia, sem modelo 3D (zero KB de geometria), com interseções analíticas:

- **Globo ocular** (esfera r = 1) e **córnea** (esfera r = 0,62, centro z = 0,52, IOR 1,376, fresnel de Schlick com F0 ≈ 0,025). O raio refrata na córnea e atinge o **plano da íris**; um segundo plano 0,05 mais fundo guarda as **engrenagens**, então a paralaxe entre camadas é real quando o olho gira.
- **Íris-mecanismo:** anel externo em guilhochê raiado (fibras da íris + mostrador) girando no sentido horário (1 volta/90 s), anel médio vazado com 3 janelas para as engrenagens e 60 dentes, girando ao contrário (1 volta/40 s), anel interno de escape dando um tranco por segundo, anel de minutos com 60 marcas e 12 índices em latão. Brilho anisotrópico de metal escovado.
- **Pupila = diafragma** de 7 lâminas que abre com o progresso real do `THREE.LoadingManager`, com duração mínima de 2,4 s e teto de 4 s.
- **Ponteiros** na hora de Brasília (`Intl.DateTimeFormat`, fuso `America/Sao_Paulo`), não na hora do visitante.
- **Olhar:** segue o cursor com lerp 0,08 (independente de fps), micro-saccades a cada 2 a 4 s, piscar a cada 3,5 a 7 s (170 ms), pálpebras por máscara no shader com oclusão sobre o globo.
- **Ao chegar a 100 %:** os anéis travam no índice mais próximo com ressalto (`back.out`) e um flash nas marcas, aparece "Entrar" (entra sozinho em 0,9 s), a pupila dilata e cobre a tela, e a câmera atravessa (1,4 s) até um campo de estrelas, onde a etapa 2 encaixa o globo.
- **Acessível:** `aria-hidden` no canvas, `role="progressbar"` com `aria-valuenow`, anúncios a cada 25 %, botões reais "Entrar" e "Pular abertura", foco visível. Visitas seguintes na sessão pulam a abertura (`sessionStorage`). Com `prefers-reduced-motion` ou sem WebGL2, não há abertura.

### Globo (etapa 2)

Esfera de pontos instanciados (`InstancedMesh` ou `Points`) amostrados de uma máscara equirretangular própria (gerada de dados abertos Natural Earth, 1-bit, ~20 KB WebP), atmosfera fresnel `--iris` num shell aditivo, rotação de 1 volta a cada 75 s, arraste com inércia, anel orbital em latão com satélite, Brasília com pulso `--iris-claro` e a hora ao lado (DOM, ancorado por projeção). No scroll, o ScrollTrigger afasta a câmera e escurece o globo, que vira fundo. A foto do hero continua com o dithering e a lente que já existem, só com a paleta nova.

### Projetos (etapa 3)

- **Arquivo:** `<ol>` real com links, número em mono latão, nome, descrição, categoria, ano e seta; funciona sem JS. Hover acende a linha e mostra a miniatura em dithering que segue o cursor, com a cor acendendo de dentro para fora (máscara radial, 600 ms, expo.out, RGB ≤ 2 px).
- **Vitrine:** planos WebGL na mesma cena, sequência duplicada para o loop, scroll + arraste + roda com inércia, curvatura no vertex shader proporcional à velocidade (com limite), título com split por letras, clique com FLIP para tela cheia, cursor anel "Arraste"/"Ver". No celular, swipe com snap e sem curvatura pesada.

### Contraste (WCAG AA)

| Par | Razão | Uso |
|---|---|---|
| `--papel` sobre `--noite` | 16,1 | texto principal |
| `--noite` sobre `--iris-claro` | 10,8 | CTA |
| `--nevoa` sobre `--noite` | 6,1 | texto secundário |
| `--iris` sobre `--noite` | 5,1 | links |
| `--noite` sobre `--iris` | 5,1 | botão alternativo |
| `--papel` sobre `--iris` | **3,1** | **não usar em texto** (só passa para texto grande) |
| `--latao` sobre `--noite` | 8,4 | números e marcações |
