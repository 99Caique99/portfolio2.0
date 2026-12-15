/* ==========================================================================
   Configuração editável do site. Tudo que depende do Caíque mora aqui.
   Regra: nada de número inventado. Se não sabe, deixe null ou vazio.
   ========================================================================== */

/* Links das redes sociais: troque '#' pelos endereços reais. */
export const LINKS = {
    whatsapp: '#',
    instagram: '#',
    linkedin: '#'
};

/* Serviços. A CONFIRMAR: o Caíque revisa os textos e preenche preço (aPartirDe, em R$) e prazo.
   aPartirDe: null => "Sob consulta". prazo: null => não aparece. Nada de número inventado.
   captura: imagem de um projeto entregue que mostra esse tipo de trabalho. */
export const SERVICOS = [
    {
        id: 'landing', numero: '01', categoria: 'Lançar', titulo: 'Landing page',
        descricao: 'Uma página feita para converter: estrutura, texto, design e código, no ar e pronta para receber clientes.',
        aPartirDe: null, prazo: null,
        captura: 'https://i.ibb.co/HT0hfPRK/Captura-de-tela-2026-03-28-212042.png'
    },
    {
        id: 'institucional', numero: '02', categoria: 'Construir', titulo: 'Site institucional',
        descricao: 'Algumas páginas para apresentar o seu negócio com clareza, aparecer no Google e passar confiança.',
        aPartirDe: null, prazo: null,
        captura: 'https://i.ibb.co/mV9h6fqc/Captura-de-tela-2026-03-28-210550.png'
    },
    {
        id: 'portfolio', numero: '03', categoria: 'Mostrar', titulo: 'Portfólio',
        descricao: 'Um lugar para o seu trabalho brilhar: galeria rápida, leve e com cara de você.',
        aPartirDe: null, prazo: null,
        captura: 'https://i.ibb.co/B5HNGsWr/Captura-de-tela-2026-03-28-211221.png'
    }
];

/* Depoimentos reais apenas. Vazio => a seção não aparece. */
export const DEPOIMENTOS = [];

/* Scores do Lighthouse mobile, só depois de medir o site novo de verdade.
   Formato: { data: 'DD/MM/AAAA', performance, acessibilidade, boasPraticas, seo } */
export const SCORES = null;

/* Hero ------------------------------------------------------------------ */
export const HERO = {
    // Foto do hero: enviada pelo Caíque em 04/12/2026 (fundo removido aqui, com canal alfa).
    // Arquivo local, então o WebGL não depende de CORS.
    foto: new URL('../assets/caique-hero.webp', import.meta.url).href,
    // Reserva: a foto antiga do site (i.ibb.co), se o arquivo local faltar.
    fotoLocal: 'https://i.ibb.co/qLGzsQvd/eusembgnew.png',
    // Imagem provisória (só para testes).
    fotoProvisoria: new URL('../assets/placeholder-busto.png', import.meta.url).href,
    // Lente revelando a foto colorida (true) ou em P&B tipo mármore (false).
    lenteColorida: true,   // aprovado pelo Caíque em 04/12
    // Pontos do rosto para o passeio da lente, em proporção da foto (0..1).
    rosto: [
        { nome: 'olho esquerdo', u: 0.305, v: 0.43 },
        { nome: 'olho direito', u: 0.415, v: 0.425 },
        { nome: 'nariz', u: 0.32, v: 0.5 },
        { nome: 'boca', u: 0.335, v: 0.575 },
        { nome: 'orelha', u: 0.68, v: 0.48 },
        { nome: 'testa', u: 0.44, v: 0.3 }
    ],
    // Enquadramento da foto, em frações da viewport (x, y e largura).
    // A altura sai da proporção da imagem.
    quadro: {
        celular: { x: -0.12, y: -0.02, w: 1.3 },
        desktop: { x: 0.4, y: -0.1, w: 0.66 }
    }
};

/* Órbita: parâmetros dos efeitos (o painel ?debug edita uma cópia destes valores) */
export const ORBITA = {
    paleta: {
        noite: '#0A0B0F', grafite: '#15171D', papel: '#ECE8E1', nevoa: '#8A8F9C',
        iris: '#3D7BFF', irisClaro: '#9CC2FF', latao: '#C8A46A'
    },
    olho: {
        fusoHorario: 'America/Sao_Paulo', // ponteiros na hora de Brasília
        seguir: 0.08,          // lerp do olhar atrás do cursor (por quadro a 60 fps)
        alcance: [0.42, 0.14], // quanto a íris anda (fração do raio da íris): horizontal, vertical
        saccadeIntervalo: [2, 4],
        saccadeAmplitude: 0.04,
        piscarIntervalo: [3.5, 7],
        piscarDuracao: 0.26,
        laminas: 7,            // lâminas do diafragma
        voltaAnelExterno: 90,  // segundos por volta (sentido horário)
        voltaAnelMedio: 40,    // (anti-horário)
        exposicao: 1.0,
        grao: 0.018,
        duracaoMinima: 2.4,    // s: a pupila nunca abre mais rápido que isso
        limite: 4,             // s: a abertura nunca segura o conteúdo além disso
        travessia: 1.7         // s: pupila cobre a tela e a câmera atravessa
    },
    globo: {
        pontos: 60000,          // pontos da esfera de Fibonacci (terra + 1/3 do oceano)
        pontosCelular: 30000,
        tamanhoPonto: 0.0082,   // diâmetro em unidades do globo (raio 1)
        inclinacao: -18,        // eixo (graus)
        voltaSegundos: 75,      // 1 volta a cada 75 s
        inercia: 2.4,           // quanto o arraste demora para parar
        arrasteSensibilidade: 0.012,
        giroInicial: 28,        // Brasília começa 28° à esquerda do centro e cruza a frente
        marco: { nome: 'Brasília', lat: -15.79, lon: -47.88 },
        orbitas: [
            { raio: 1.42, inclinacao: [74, -16], voltaSegundos: 22, satelite: 0.034, cor: 'latao' },
            { raio: 1.72, inclinacao: [100, 22, 0.4], voltaSegundos: 38, satelite: 0.022, cor: 'irisClaro', tracejado: true, sentido: -1, fase: 2 }
        ],
        // arcos de Brasília (decorativos): Lisboa, Nova York, Cidade do México, Buenos Aires, Luanda, Londres, Tóquio
        arcos: [[38.7, -9.1], [40.7, -74.0], [19.4, -99.1], [-34.6, -58.4], [-8.8, 13.2], [51.5, -0.1], [35.7, 139.7]],
        // enquadramento (centro em fração da tela, raio em fração da altura)
        hero: { desktop: { x: 0.7, y: 0.5, r: 0.44 }, celular: { x: 0.5, y: 0.3, r: 0.56 } },
        fundo: { desktop: { x: 0.74, y: 0.52, r: 0.34, alpha: 0.38 }, celular: { x: 0.6, y: 0.42, r: 0.42, alpha: 0.3 } },
        chegada: 1.8            // s: a câmera chega de longe depois da pupila
    },
    // Foto real do olho (enviada pelo Caíque em 03/12/2026; origem/licença: ver assets/CREDITOS.md).
    // Pontos em px da imagem original (2028 x 1352).
    fotoOlho: {
        src: new URL('../assets/olho-real.webp', import.meta.url).href,
        iris: { x: 940, y: 595, r: 392 },
        inner: [101, 710],
        outer: [1943, 794],
        upper: { h: 450, p: 0.6, skew: -0.15 },
        lower: { h: 275, p: 0.8, skew: -0.2 },
        lidBand: 330
    }
};
