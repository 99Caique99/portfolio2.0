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

/* Avatar 3D ---------------------------------------------------------------
   modelo: caminho de um .glb com rig e animações (Walking, Idle, Wave), por
   exemplo gerado no Meshy a partir da foto. Enquanto for null, o site usa o
   boneco feito em código (js/avatar/Boneco.js).
   Exemplo: modelo: new URL('../assets/avatar.glb', import.meta.url).href */
export const AVATAR = {
    modelo: null
};

/* Falas do boneco quando clicam nele (sorteadas) */
export const FALAS_CLIQUE = [
    'Ei! Isso faz cócegas.',
    'Bora continuar?',
    'Rola mais um pouco.',
    'Opa! Tô aqui.',
    'Clica em pedir orçamento, vai.'
];
