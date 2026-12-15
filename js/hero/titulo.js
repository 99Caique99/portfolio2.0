/* Título do hero: máscara por linha para a entrada e fantasmas do glitch RGB. */

/* Fantasmas vermelho e ciano para o glitch RGB. */
export function prepararGlitch(titulo) {
    const base = titulo.querySelector('.glitch__base');
    return ['r', 'c'].map((tipo) => {
        const f = base.cloneNode(true);
        f.className = `glitch__fantasma glitch__fantasma--${tipo}`;
        f.setAttribute('aria-hidden', 'true');
        titulo.appendChild(f);
        return f;
    });
}

/* Máscara por linha para a entrada do título. */
export function mascararLinhas(titulo) {
    return [...titulo.querySelectorAll('.glitch__base [data-linha]')].map((linha) => {
        const dentro = document.createElement('span');
        dentro.style.display = 'block';
        while (linha.firstChild) dentro.appendChild(linha.firstChild);
        linha.appendChild(dentro);
        // máscara só na vertical: a linha em serifa pode passar da largura sem ser cortada
        linha.style.clipPath = 'inset(-0.05em -100vw -0.12em -100vw)';
        return dentro;
    });
}
