// Pontos da foto (em px da imagem original). Ajuste com "Mostrar marcações da foto" ligado.
export const FOTO = {
    src: new URL('../../assets/olho.jpg', import.meta.url).href,
    origem: 'Foto enviada pelo Caíque em 2026-12-03. Origem e licença: PENDENTE (registrar em assets/CREDITOS.md).',
    iris: { x: 940, y: 595, r: 392 },
    pupil: 100,
    inner: [101, 710],
    outer: [1943, 794],
    upper: { h: 450, p: 0.6, skew: -0.15 },
    lower: { h: 275, p: 0.8, skew: -0.2 },
    lidBand: 330
};
