# Referência: askane.agency (etapa 1)

Data: 04/12/2026.

## Como foi estudado

- **Site ao vivo:** o ambiente de desenvolvimento não abre askane.agency (rede bloqueada) e o Chrome do Caíque não estava conectado. Só deu para ler o HTML da home por um leitor de páginas, sem CSS, scripts ou imagens.
- **Vídeo de referência:** não veio junto com o pedido. **Pendente:** o Caíque enviar o vídeo.
- Por isso, o visual (cores, fontes, lente, dissolução) segue a descrição do prompt (seção 2). Quando o vídeo chegar, confiro item por item e anoto aqui.

## O que o HTML do site confirma

| Item do prompt | Site ao vivo | Situação |
|---|---|---|
| Hero com busto | Imagem `home-hero-buste.avif`, alt "Hero section representing a greek statue enhanced by AI" | Confirmado (estátua grega) |
| Eyebrow + título 2 linhas + linha em serifa | Eyebrow "Studio de design augmenté", H1 "Taillé par des humains. Poli par l'IA." | Confirmado |
| Dois botões + showreel | "Réserver 15 minutes", "Voir les projets" e showreel no Vimeo | Confirmado |
| Nav: logo, 3 links, CTA | Projets, Offres, Méthode + "Réserver un appel"; painel no celular com Contact | Confirmado |
| Faixa de logos (11) | "Ils nous font confiance" com **12** logos | **Divergência:** são 12, não 11. Não muda nada aqui (usamos os 3 projetos) |
| Manifesto | Texto curto logo após a faixa | Confirmado |
| Projetos em linhas com lente | 7 linhas com tags e ano; a lente mostra o projeto "en couleur" no hover | Confirmado |
| Serviços em carrossel + estimador | 7 cards em 3 grupos (Lancer, Construire, Produire en continu) com preço e prazo; painel "Mon brief" com total | Confirmado (7 serviços, agrupados) |
| Método + Lighthouse | 3 passos e 4 scores | Confirmado |
| Equipe | 2 pessoas | Confirmado; aqui vira "Sobre" |
| Depoimentos | 4 citações | Confirmado; aqui só se `DEPOIMENTOS` tiver conteúdo |
| Agendamento + indicação | Calendário de 15 min e indicação de 10 % | Confirmado; fora até o Caíque decidir |
| CTA final | "Une idée qui traîne ? On la taille." | Confirmado |
| Rodapé com wordmark | Logo, links e "© 2026 Askane Agency" | Confirmado; holofote não verificável sem CSS/JS |

- O site é feito em **Webflow** (meta generator). O HTML não mostra se o hero usa WebGL: pode ser imagem com efeito em JS. Isso não muda a nossa implementação.

## Decisões técnicas do protótipo (e por quê)

- **`aHome` normalizado (0..1) no quadro da foto**, não em pixels: o mesmo atributo serve de UV para a lente e um resize só muda um uniforme (`uRect`). A geometria só é refeita quando o breakpoint muda.
- **Dissolução:** o fator `uProgress * 1.6` do prompt deixava parte dos pontos visíveis no fim do scroll. Usei `1.85`, para que todo ponto some em `uProgress = 1`.
- **Barril:** a fórmula do prompt (`mix(1.0, 0.55, r^2.2)`) encolhe as bordas, o que vira almofada (pincushion). Para parecer esfera de vidro, as bordas puxam conteúdo de mais longe: `1 + barril * r^2.2`, com o parâmetro `barril` no painel.
- **Pontos em pixel inteiro:** tamanho arredondado e centro alinhado aos pixels do aparelho. Sem isso, pontos vizinhos se fundiam em linhas (moiré).
- **Lente num quad do tamanho dela** (com sobra para a sombra), em vez de tela inteira: só os pixels perto da lente rodam o shader de vidro.
- **Textura da lente** tratada uma vez na CPU (P&B, contraste, nitidez), em vez de FBO: o custo é único e o código fica menor.
- **Raio da lente:** `clamp(11vw, 120px, 170px)` no desktop (≈ 300 px de diâmetro em 1354 px, como no vídeo) e 20 % da largura no celular.
- **Glitch RGB:** dois clones do título (vermelho e ciano) em vez de `::before/::after`, porque o título tem três linhas e uma delas com gradiente.
