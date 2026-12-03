// "Como esta página é feita": leituras medidas no aparelho de quem visita. Sem medida, mostra "—".

export function initLeituras() {
    const el = Object.fromEntries([...document.querySelectorAll('[data-leitura]')].map((d) => [d.dataset.leitura, d]));
    let bytes = 0;

    const somar = (lista) => {
        for (const e of lista) bytes += e.transferSize || 0;
        if (bytes > 0) el.dados.textContent = bytes > 1e6 ? `${(bytes / 1e6).toFixed(2)} MB` : `${Math.round(bytes / 1000)} KB`;
    };
    try {
        somar(performance.getEntriesByType('navigation'));
        somar(performance.getEntriesByType('resource'));
        new PerformanceObserver((l) => somar(l.getEntries())).observe({ type: 'resource' });
    } catch { /* navegador sem PerformanceObserver: fica "—" */ }

    // média móvel de 1 s, calculada no próprio loop de render
    let acc = 0, n = 0;
    return {
        quadro(dt) {
            acc += dt; n++;
            if (acc >= 1) {
                el.fps.textContent = Math.round(n / acc);
                acc = 0; n = 0;
            }
        },
        resolucao(w, h) { el.resolucao.textContent = `${w} × ${h}`; },
        olho(saccades, piscadas) {
            el.saccades.textContent = saccades;
            el.piscadas.textContent = piscadas;
        }
    };
}
