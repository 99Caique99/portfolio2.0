/* ==========================================================================
   Boneco 3D do Caíque, modelado em código (sem arquivo externo).
   Inspirado na foto: cabelo ondulado e volumoso jogado para trás,
   barba curta, sobrancelhas marcadas, camisa preta de botão.
   Eixos: y para cima, o boneco olha para +z. Unidade ~ metro.
   ========================================================================== */
import * as THREE from 'three';

const CORES = {
    pele: 0xEDBF9F,
    peleSombra: 0xC98F70,
    cabelo: 0x3F2A1C,
    cabeloClaro: 0x7A5636,
    barba: 0x8F6A48,
    sobrancelha: 0x3E2A1C,
    olho: 0x1E1714,
    camisa: 0x17161A,
    camisaDetalhe: 0x2A282E,
    calca: 0x2B3142,
    tenis: 0xEDEAE4,
    sola: 0x2A2A2A
};

function mat(cor, rough = 0.62, extra = {}) {
    return new THREE.MeshStandardMaterial({ color: cor, roughness: rough, metalness: 0, ...extra });
}

/* Pseudo-aleatório com semente, para o cabelo sair sempre igual */
function rng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* Membro em forma de cápsula pendurado a partir do pivô (desce em -y) */
function membro(raioTopo, raioBase, comprimento, material) {
    const g = new THREE.Group();
    const geo = new THREE.CylinderGeometry(raioBase, raioTopo, comprimento, 18, 1);
    const m = new THREE.Mesh(geo, material);
    m.position.y = -comprimento / 2;
    g.add(m);
    const topo = new THREE.Mesh(new THREE.SphereGeometry(raioTopo, 18, 12), material);
    g.add(topo);
    const base = new THREE.Mesh(new THREE.SphereGeometry(raioBase, 18, 12), material);
    base.position.y = -comprimento;
    g.add(base);
    return g;
}

export class Boneco {
    constructor() {
        this.raiz = new THREE.Group();
        this.raiz.name = 'boneco';
        this.materiais = [];
        this.altura = 1.82;

        const m = {
            pele: mat(CORES.pele, 0.55),
            cabelo: mat(CORES.cabelo, 0.8),
            barba: mat(CORES.barba, 1.0, { transparent: true, opacity: 0.7, depthWrite: false }),
            sobrancelha: mat(CORES.sobrancelha, 0.9),
            olho: mat(CORES.olho, 0.25),
            brilho: new THREE.MeshBasicMaterial({ color: 0xffffff }),
            camisa: mat(CORES.camisa, 0.78),
            camisaDetalhe: mat(CORES.camisaDetalhe, 0.7),
            calca: mat(CORES.calca, 0.85),
            tenis: mat(CORES.tenis, 0.5),
            sola: mat(CORES.sola, 0.8),
            boca: mat(0x8E4F45, 0.6)
        };
        this.m = m;
        this.materiais = Object.values(m);

        // Corpo que balança (bob) ---------------------------------------
        this.corpo = new THREE.Group();
        this.raiz.add(this.corpo);

        this.quadril = new THREE.Group();
        this.quadril.position.y = 0.93;
        this.corpo.add(this.quadril);

        // Pélvis (calça)
        const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), m.calca);
        pelvis.scale.set(1.0, 0.62, 0.72);
        pelvis.position.y = 0.02;
        this.quadril.add(pelvis);

        // Tronco ---------------------------------------------------------
        this.tronco = new THREE.Group();
        this.tronco.position.y = 0.04;
        this.quadril.add(this.tronco);

        const perfil = [
            [0.0, -0.02], [0.165, -0.02], [0.172, 0.08], [0.165, 0.2],
            [0.18, 0.33], [0.2, 0.43], [0.195, 0.5], [0.15, 0.555],
            [0.08, 0.585], [0.0, 0.59]
        ].map(([r, y]) => new THREE.Vector2(r, y));
        const peito = new THREE.Mesh(new THREE.LatheGeometry(perfil, 32), m.camisa);
        peito.scale.set(1.08, 1, 0.66);
        this.tronco.add(peito);

        // Faixa do cinto
        const cinto = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.018, 8, 32), m.sola);
        cinto.rotation.x = Math.PI / 2;
        cinto.scale.set(1.08, 0.68, 1);
        cinto.position.y = 0.0;
        this.tronco.add(cinto);

        // Vista da camisa (faixa dos botões) + botões
        const vista = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.46, 0.01), m.camisaDetalhe);
        vista.position.set(0, 0.26, 0.128);
        vista.rotation.x = -0.08;
        this.tronco.add(vista);
        for (let i = 0; i < 3; i++) {
            const b = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), m.camisaDetalhe);
            b.position.set(0, 0.12 + i * 0.12, 0.137 - i * 0.005);
            this.tronco.add(b);
        }

        // Gola aberta: V de pele + duas abas
        const v = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 3), m.pele);
        v.rotation.z = Math.PI;
        v.rotation.y = Math.PI / 6 + Math.PI;
        v.scale.z = 0.35;
        v.position.set(0, 0.53, 0.088);
        this.tronco.add(v);
        for (const lado of [-1, 1]) {
            const aba = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, 0.012), m.camisaDetalhe);
            aba.position.set(lado * 0.05, 0.545, 0.082);
            aba.rotation.set(-0.45, lado * -0.35, lado * 0.55);
            this.tronco.add(aba);
        }

        // Pescoço e cabeça ----------------------------------------------
        const pescoco = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.13, 16), m.pele);
        pescoco.position.y = 0.62;
        this.tronco.add(pescoco);

        this.cabeca = new THREE.Group();
        this.cabeca.position.y = 0.67;
        this.cabeca.scale.setScalar(1.14);
        this.tronco.add(this.cabeca);
        this.#montarCabeca(m);

        // Braços ----------------------------------------------------------
        this.ombroE = new THREE.Group(); // esquerdo do boneco (+x)
        this.ombroD = new THREE.Group(); // direito (-x)
        this.cotoveloE = new THREE.Group();
        this.cotoveloD = new THREE.Group();
        for (const [ombro, cotovelo, lado] of [[this.ombroE, this.cotoveloE, 1], [this.ombroD, this.cotoveloD, -1]]) {
            ombro.position.set(lado * 0.2, 0.49, 0);
            this.tronco.add(ombro);
            const braco = membro(0.062, 0.052, 0.27, m.camisa);
            ombro.add(braco);
            cotovelo.position.y = -0.27;
            ombro.add(cotovelo);
            const antebraco = membro(0.052, 0.044, 0.21, m.camisa);
            cotovelo.add(antebraco);
            // punho dobrado da manga
            const punho = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 16), m.camisaDetalhe);
            punho.position.y = -0.2;
            cotovelo.add(punho);
            const mao = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 12), m.pele);
            mao.scale.set(0.8, 1.15, 0.95);
            mao.position.y = -0.27;
            cotovelo.add(mao);
            const polegar = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.03, 4, 8), m.pele);
            polegar.position.set(lado * -0.0, -0.255, 0.04);
            polegar.rotation.x = 0.6;
            cotovelo.add(polegar);
        }

        // Pernas ----------------------------------------------------------
        this.coxaE = new THREE.Group();
        this.coxaD = new THREE.Group();
        this.joelhoE = new THREE.Group();
        this.joelhoD = new THREE.Group();
        this.peE = new THREE.Group();
        this.peD = new THREE.Group();
        for (const [coxa, joelho, pe, lado] of [[this.coxaE, this.joelhoE, this.peE, 1], [this.coxaD, this.joelhoD, this.peD, -1]]) {
            coxa.position.set(lado * 0.09, -0.02, 0);
            this.quadril.add(coxa);
            coxa.add(membro(0.085, 0.068, 0.43, m.calca));
            joelho.position.y = -0.43;
            coxa.add(joelho);
            joelho.add(membro(0.068, 0.056, 0.4, m.calca));
            pe.position.y = -0.42;
            joelho.add(pe);
            // tênis
            const tenis = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.13, 6, 14), m.tenis);
            tenis.rotation.x = Math.PI / 2;
            tenis.scale.set(0.95, 1, 0.75);
            tenis.position.set(0, -0.02, 0.055);
            pe.add(tenis);
            const sola = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.022, 0.27), m.sola);
            sola.position.set(0, -0.062, 0.055);
            pe.add(sola);
        }

        // sombras falsas não fazem parte do boneco; ver Cena
        this.raiz.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });

        this.estado = { fase: 0, andar: 0, tempo: 0, aceno: 0, olhar: 0, inclinar: 0 };
    }

    #montarCabeca(m) {
        const c = this.cabeca;
        const R = 0.118;

        // crânio + rosto
        const cranio = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 32), m.pele);
        cranio.scale.set(0.9, 1.1, 1.0);
        cranio.position.y = 0.11;
        c.add(cranio);
        // queixo/maxilar um pouco à frente
        const maxilar = new THREE.Mesh(new THREE.SphereGeometry(0.085, 32, 24), m.pele);
        maxilar.scale.set(1.0, 0.85, 1.0);
        maxilar.position.set(0, 0.045, 0.03);
        c.add(maxilar);

        // barba curta: casca levemente maior cobrindo maxilar e queixo
        const barba = new THREE.Mesh(
            new THREE.SphereGeometry(0.089, 32, 24, Math.PI * 0.1, Math.PI * 0.8, Math.PI * 0.47, Math.PI * 0.45),
            m.barba
        );
        barba.scale.set(1.0, 0.88, 1.0);
        barba.position.set(0, 0.045, 0.032);
        c.add(barba);
        // costeletas
        for (const lado of [-1, 1]) {
            const cost = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.045, 4, 8), m.barba);
            cost.position.set(lado * 0.093, 0.1, 0.0);
            cost.rotation.z = lado * 0.12;
            c.add(cost);
        }
        // bigode
        const bigode = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.05, 4, 8), m.barba);
        bigode.rotation.z = Math.PI / 2;
        bigode.position.set(0, 0.078, 0.114);
        c.add(bigode);
        // boca: sorriso de canto
        const boca = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0045, 8, 20, Math.PI * 0.8), m.boca);
        boca.rotation.z = Math.PI + Math.PI * 0.1;
        boca.position.set(0, 0.07, 0.111);
        boca.scale.set(1, 0.55, 1);
        c.add(boca);

        // nariz
        const nariz = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), m.pele);
        nariz.scale.set(0.85, 1.5, 1.1);
        nariz.rotation.x = 0.5;
        nariz.position.set(0, 0.1, 0.126);
        c.add(nariz);

        // olhos azuis: esclera, íris, pupila, brilho e pálpebra
        this.olhos = [];
        const esclera = mat(0xF7F3EE, 0.3);
        const iris = new THREE.MeshStandardMaterial({ color: 0x3F86C9, roughness: 0.25, emissive: 0x0C2C4E, emissiveIntensity: 0.6 });
        const irisAro = mat(0x1F4E7A, 0.3);
        this.materiais.push(esclera, iris, irisAro);
        for (const lado of [-1, 1]) {
            const g = new THREE.Group();
            g.position.set(lado * 0.042, 0.128, 0.098);
            c.add(g);
            const bola = new THREE.Mesh(new THREE.SphereGeometry(0.0175, 20, 16), esclera);
            bola.scale.set(1.05, 0.9, 0.7);
            g.add(bola);
            const aro = new THREE.Mesh(new THREE.CircleGeometry(0.0108, 24), irisAro);
            aro.position.z = 0.0124;
            g.add(aro);
            const ir = new THREE.Mesh(new THREE.CircleGeometry(0.0094, 24), iris);
            ir.position.z = 0.0126;
            g.add(ir);
            const pupila = new THREE.Mesh(new THREE.CircleGeometry(0.0046, 20), m.olho);
            pupila.position.z = 0.0128;
            g.add(pupila);
            const brilho = new THREE.Mesh(new THREE.CircleGeometry(0.0026, 12), m.brilho);
            brilho.position.set(0.0035, 0.004, 0.013);
            g.add(brilho);
            // pálpebra superior (dá um olhar mais calmo)
            const palpebra = new THREE.Mesh(new THREE.SphereGeometry(0.0188, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.3), m.pele);
            palpebra.scale.set(1.08, 0.95, 0.76);
            palpebra.rotation.x = -0.05;
            g.add(palpebra);
            this.olhos.push(g);
            // sobrancelha marcada
            const sob = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, 0.04, 4, 8), m.sobrancelha);
            sob.rotation.z = Math.PI / 2 + lado * 0.14;
            sob.position.set(lado * 0.045, 0.162, 0.104);
            c.add(sob);
            // orelha
            const orelha = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), m.pele);
            orelha.scale.set(0.45, 1.1, 0.8);
            orelha.position.set(lado * 0.106, 0.11, -0.005);
            c.add(orelha);
            // bochecha rosada bem leve
            const bochecha = new THREE.Mesh(new THREE.CircleGeometry(0.016, 16), new THREE.MeshBasicMaterial({ color: 0xE88C7A, transparent: true, opacity: 0.12, depthWrite: false }));
            bochecha.position.set(lado * 0.062, 0.092, 0.098);
            bochecha.rotation.y = lado * 0.55;
            c.add(bochecha);
            this.materiais.push(bochecha.material);
        }

        // cabelo: calota + cachos (instanciados)
        const calota = new THREE.Mesh(
            new THREE.SphereGeometry(R * 1.045, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.5),
            m.cabelo
        );
        calota.scale.set(0.93, 1.14, 1.04);
        calota.position.set(0, 0.112, -0.008);
        calota.rotation.x = -0.5; // mais cabelo atrás, testa livre
        c.add(calota);
        // nuca
        const nuca = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 16), m.cabelo);
        nuca.scale.set(1.0, 0.95, 0.7);
        nuca.position.set(0, 0.1, -0.055);
        c.add(nuca);

        const aleatorio = rng(385);
        const qtd = 230;
        const geo = new THREE.SphereGeometry(1, 10, 8);
        const cachos = new THREE.InstancedMesh(geo, mat(0xffffff, 0.82), qtd);
        const corA = new THREE.Color(CORES.cabelo);
        const corB = new THREE.Color(CORES.cabeloClaro);
        const d = new THREE.Object3D();
        const fluxo = new THREE.Vector3(0, -0.35, -1).normalize(); // penteado para trás
        const eixoZ = new THREE.Vector3(0, 0, 1);
        let i = 0;
        while (i < qtd) {
            const th = aleatorio() * Math.PI * 2;
            const y = aleatorio() * 1.15 - 0.2;
            if (y > 1) continue;
            const r = Math.sqrt(Math.max(0, 1 - y * y));
            const n = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
            // rosto e testa livres; orelhas aparecendo
            if (n.z > 0.25 && n.y < 0.66) continue;
            if (n.z > -0.1 && n.y < 0.12) continue;
            if (Math.abs(n.x) > 0.8 && n.y < 0.2 && n.z > -0.5) continue;
            // volume: maior no topo e atrás, topete na frente
            let vol = 1.02 + Math.max(0, n.y) * 0.16 + aleatorio() * 0.05;
            if (n.z > 0.25 && n.y > 0.45) vol += 0.08;
            d.position.set(n.x * R * 0.93 * vol, 0.118 + n.y * R * 1.12 * vol, -0.012 + n.z * R * 1.02 * vol);
            // mecha alongada, deitada na direção do penteado
            const t = fluxo.clone().sub(n.clone().multiplyScalar(fluxo.dot(n)));
            if (t.lengthSq() < 1e-4) t.set(0, -1, 0);
            t.normalize();
            d.quaternion.setFromUnitVectors(eixoZ, t);
            d.rotateZ(aleatorio() * Math.PI);
            const tam = 0.018 + aleatorio() * 0.014;
            d.scale.set(tam * 1.25, tam * 0.75, tam * (2.3 + aleatorio() * 1.2));
            // pontas onduladas caindo na nuca
            if (n.y < 0.1) d.scale.z *= 0.8;
            d.updateMatrix();
            cachos.setMatrixAt(i, d.matrix);
            const mix = Math.min(1, Math.max(0, (n.y + 0.2) * 0.65 + (aleatorio() - 0.3) * 0.5));
            cachos.setColorAt(i, corA.clone().lerp(corB, mix));
            i++;
        }
        cachos.instanceMatrix.needsUpdate = true;
        c.add(cachos);
        this.materiais.push(cachos.material);
    }

    /* Plano de recorte compartilhado (efeito de transformação) */
    setRecorte(planos) {
        for (const mt of this.materiais) {
            mt.clippingPlanes = planos;
            mt.needsUpdate = true;
        }
    }

    /*  Atualiza a pose.
        fase: ângulo do ciclo de passo (rad). andar: 0..1 (mistura parado/andando).
        tempo: segundos (respiração). aceno: 0..1. olhar: giro da cabeça (rad). */
    pose({ fase = 0, andar = 0, tempo = 0, aceno = 0, olhar = 0, olharY = 0, calmo = false, pulo = 0 }) {
        const s = Math.sin(fase);
        const c = Math.cos(fase);
        const w = andar;
        const resp = calmo ? 0 : Math.sin(tempo * 1.6);

        // pernas: E e D em oposição
        const passo = 0.52;
        this.coxaE.rotation.x = -s * passo * w;
        this.coxaD.rotation.x = s * passo * w;
        // joelho dobra quando a perna vai à frente (fase de balanço)
        const joelho = (f) => (0.08 + 0.85 * Math.max(0, Math.sin(f + 1.3))) * w;
        this.joelhoE.rotation.x = joelho(fase);
        this.joelhoD.rotation.x = joelho(fase + Math.PI);
        // pé acompanha
        this.peE.rotation.x = (-0.35 * Math.max(0, -Math.sin(fase - 0.6)) + 0.2 * Math.max(0, s)) * w - this.joelhoE.rotation.x * 0.15;
        this.peD.rotation.x = (-0.35 * Math.max(0, Math.sin(fase - 0.6)) + 0.2 * Math.max(0, -s)) * w - this.joelhoD.rotation.x * 0.15;

        // quadril sobe e desce, gira um pouco
        this.corpo.position.y = (Math.abs(c) * 0.035 - 0.02) * w + resp * 0.003 * (1 - w);
        this.quadril.rotation.y = s * 0.12 * w;
        this.quadril.rotation.z = c * 0.03 * w;
        this.tronco.rotation.y = -s * 0.2 * w;
        this.tronco.rotation.x = 0.06 * w + resp * 0.01 * (1 - w);

        // braços balançam ao contrário das pernas
        const repousoZ = 0.1;
        this.ombroE.rotation.x = s * 0.45 * w + resp * 0.02 * (1 - w);
        this.ombroD.rotation.x = -s * 0.45 * w + resp * 0.02 * (1 - w);
        this.ombroE.rotation.z = repousoZ;
        this.ombroD.rotation.z = -repousoZ;
        this.ombroE.rotation.y = 0;
        this.ombroD.rotation.y = 0;
        this.cotoveloE.rotation.x = -(0.15 + 0.35 * Math.max(0, s)) * w - 0.12 * (1 - w);
        this.cotoveloD.rotation.x = -(0.15 + 0.35 * Math.max(0, -s)) * w - 0.12 * (1 - w);
        this.cotoveloD.rotation.z = 0;

        // aceno com a mão direita
        if (aceno > 0.001) {
            const a = aceno;
            this.ombroD.rotation.z = THREE.MathUtils.lerp(this.ombroD.rotation.z, -2.5, a);
            this.ombroD.rotation.x = THREE.MathUtils.lerp(this.ombroD.rotation.x, -0.15, a);
            this.cotoveloD.rotation.x = THREE.MathUtils.lerp(this.cotoveloD.rotation.x, -0.1, a);
            this.cotoveloD.rotation.z = Math.sin(tempo * 9) * 0.45 * a - 0.35 * a;
        }

        // pulinho (quando clicam nele)
        if (pulo > 0) {
            const arco = Math.sin(pulo * Math.PI);
            this.corpo.position.y += arco * 0.22;
            this.coxaE.rotation.x -= arco * 0.5; this.coxaD.rotation.x -= arco * 0.5;
            this.joelhoE.rotation.x += arco * 0.9; this.joelhoD.rotation.x += arco * 0.9;
            this.ombroE.rotation.z += arco * 1.2; this.ombroD.rotation.z -= arco * 1.2;
        }

        // cabeça: olha para os lados, contrabalança o tronco
        this.cabeca.rotation.y = olhar - this.tronco.rotation.y * 0.8;
        this.cabeca.rotation.x = olharY - 0.04 * w + resp * 0.012 * (1 - w);
        this.cabeca.rotation.z = -this.quadril.rotation.z * 0.6;
    }
}
