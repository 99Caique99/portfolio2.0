// A rolagem nativa é a linha do tempo: diz qual cena está no meio da tela e o progresso dentro dela.

export function initCenas() {
    const cenas = [...document.querySelectorAll('[data-cena]')];
    const ativo = { cena: 1, t: 0, projeto: -1 };
    const projetos = [...document.querySelectorAll('[data-projeto]')];

    return function medir() {
        const meio = window.innerHeight * 0.5;
        for (const el of cenas) {
            const r = el.getBoundingClientRect();
            if (r.top <= meio && r.bottom > meio) {
                ativo.cena = +el.dataset.cena;
                ativo.t = (meio - r.top) / Math.max(r.height, 1);
                break;
            }
        }
        // projeto cuja captura está mais perto do meio da tela
        let melhor = -1, dist = Infinity;
        for (const p of projetos) {
            const r = p.querySelector('.projeto__quadro').getBoundingClientRect();
            const d = Math.abs((r.top + r.bottom) / 2 - meio);
            if (r.bottom > 0 && r.top < window.innerHeight && d < dist) { dist = d; melhor = +p.dataset.projeto; }
        }
        ativo.projeto = ativo.cena === 3 ? melhor : -1;
        return ativo;
    };
}
