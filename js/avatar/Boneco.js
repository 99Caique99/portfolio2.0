/* ==========================================================================
   Boneco 3D do Caíque, modelado em código (sem arquivo externo).
   Inspirado na foto: cabelo ondulado e volumoso jogado para trás,
   barba curta, sobrancelhas marcadas, camisa preta de botão.
   Eixos: y para cima, o boneco olha para +z. Unidade ~ metro.
   ========================================================================== */
import * as THREE from 'three';

const CORES = {
    pele: 0xE9BC9C,
    peleSombra: 0xC98F70,
    cabelo: 0x3F2A1C,
    cabeloClaro: 0x7A5636,
    barba: 0x8F6A48,
    sobrancelha: 0x3E2A1C,
    olho: 0x1E1714,
    camisa: 0x17161A,
    camisaDetalhe: 0x2A282E,
    calca: 0x232B3F,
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
        pelvis.scale.set(0.9, 0.6, 0.6);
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
        peito.scale.set(1.0, 1, 0.62);
        this.tronco.add(peito);

        // barra da camisa por fora da calça
        const barra = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.176, 0.13, 32, 1, true), new THREE.MeshStandardMaterial({ color: CORES.camisa, roughness: 0.78, side: THREE.DoubleSide }));
        barra.scale.set(1.0, 1, 0.64);
        barra.position.y = -0.06;
        this.tronco.add(barra);
        this.materiais.push(barra.material);
        // bolso no peito (lado esquerdo dele)
        const bolso = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.006), m.camisaDetalhe);
        bolso.position.set(0.075, 0.38, 0.122);
        bolso.rotation.set(-0.12, 0.25, 0);
        this.tronco.add(bolso);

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
        const gola = new THREE.Mesh(
            new THREE.CylinderGeometry(0.066, 0.082, 0.065, 32, 1, true, Math.PI * 0.62, Math.PI * 1.76),
            new THREE.MeshStandardMaterial({ color: CORES.camisaDetalhe, roughness: 0.7, side: THREE.DoubleSide })
        );
        gola.position.set(0, 0.585, -0.006);
        gola.scale.z = 0.8;
        this.tronco.add(gola);
        this.materiais.push(gola.material);
        for (const lado of [-1, 1]) {
            // pontas da gola dobradas sobre o peito
            const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.075, 3), m.camisaDetalhe);
            ponta.scale.z = 0.25;
            ponta.position.set(lado * 0.04, 0.54, 0.088);
            ponta.rotation.set(-0.35, 0, lado * -0.5 + Math.PI);
            this.tronco.add(ponta);
        }

        // Pescoço e cabeça ----------------------------------------------
        const pescoco = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 20), m.pele);
        pescoco.position.y = 0.615;
        this.tronco.add(pescoco);
        const pomo = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), m.pele);
        pomo.scale.set(1, 1.5, 0.6);
        pomo.position.set(0, 0.605, 0.05);
        this.tronco.add(pomo);

        this.cabeca = new THREE.Group();
        this.cabeca.position.y = 0.655;
        this.cabeca.scale.setScalar(1.06);
        this.tronco.add(this.cabeca);
        this.#montarCabeca(m);

        // Braços ----------------------------------------------------------
        this.ombroE = new THREE.Group(); // esquerdo do boneco (+x)
        this.ombroD = new THREE.Group(); // direito (-x)
        this.cotoveloE = new THREE.Group();
        this.cotoveloD = new THREE.Group();
        for (const [ombro, cotovelo, lado] of [[this.ombroE, this.cotoveloE, 1], [this.ombroD, this.cotoveloD, -1]]) {
            ombro.position.set(lado * 0.178, 0.485, 0);
            this.tronco.add(ombro);
            const braco = membro(0.055, 0.05, 0.27, m.camisa);
            ombro.add(braco);
            cotovelo.position.y = -0.27;
            ombro.add(cotovelo);
            const antebraco = membro(0.052, 0.049, 0.09, m.camisa);
            cotovelo.add(antebraco);
            const pulso = membro(0.042, 0.035, 0.13, m.pele);
            pulso.position.y = -0.09;
            cotovelo.add(pulso);
            // manga dobrada
            const dobra = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.013, 10, 24), m.camisaDetalhe);
            dobra.rotation.x = Math.PI / 2;
            dobra.position.y = -0.095;
            cotovelo.add(dobra);
            const mao = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 12), m.pele);
            mao.scale.set(0.8, 1.15, 0.95);
            mao.position.y = -0.255;
            cotovelo.add(mao);
            const polegar = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.03, 4, 8), m.pele);
            polegar.position.set(0, -0.245, 0.036);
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
            coxa.add(membro(0.078, 0.058, 0.43, m.calca));
            joelho.position.y = -0.43;
            coxa.add(joelho);
            joelho.add(membro(0.058, 0.05, 0.4, m.calca));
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

        // Rosto esculpido: uma esfera deformada vértice a vértice (maxilar,
        // queixo, maçãs, cavidade dos olhos, nariz e lábios saem da própria
        // pele). Barba rala, lábios e sombras pintados por cor de vértice.
        const S = new THREE.Vector3(0.094, 0.134, 0.11);
        const CY = 0.11;
        this.S = S;
        const g = (v) => Math.exp(-v * v);
        const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
        const hash = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };

        const esculpir = (x, y, z) => {
            const frente = ss(0.35, 0.8, z);
            // maxilar afinando até o queixo
            if (y < 0) { const t = -y; x *= 1 - 0.3 * Math.pow(t, 1.6); }
            // rosto inferior um pouco à frente, nuca mais cheia
            if (z > 0) z += 0.1 * ss(0.0, -0.9, y) * z;
            if (z < 0 && y > -0.3) z *= 1.1;
            // queixo marcado e levemente quadrado
            const qx = g(x / 0.28) * g((y + 0.86) / 0.16) * ss(0.2, 0.7, z);
            z += 0.07 * qx; y -= 0.025 * qx;
            // ângulo da mandíbula
            const j = g((y + 0.58) / 0.16) * g((z + 0.05) / 0.45) * ss(0.4, 0.75, Math.abs(x));
            x += Math.sign(x) * 0.05 * j;
            // maçãs do rosto
            const mc = g((y + 0.02) / 0.16) * g((Math.abs(x) - 0.52) / 0.16) * ss(0.2, 0.6, z);
            x += Math.sign(x) * 0.03 * mc; z += 0.03 * mc;
            // cavidade dos olhos e arco da sobrancelha
            const ol = g((Math.abs(x) - 0.36) / 0.13) * g((y - 0.1) / 0.1) * frente;
            z -= 0.075 * ol;
            const ar = g((y - 0.27) / 0.07) * g((Math.abs(x) - 0.3) / 0.28) * frente;
            z += 0.035 * ar;
            // nariz: dorso fino que cresce até a ponta
            const ao = ss(0.14, -0.22, y);
            const corte = y > -0.29 ? 1 : g((y + 0.29) / 0.035);
            const ponta = g((y + 0.22) / 0.075);
            const larg = 0.085 + 0.05 * ponta - 0.01 * ao;
            const nz = ((0.015 + 0.15 * ao) * corte + 0.035 * ponta) * g(x / larg) * ss(0.55, 0.85, z);
            z += nz;
            // asas do nariz
            z += 0.035 * g((Math.abs(x) - 0.105) / 0.045) * g((y + 0.26) / 0.05) * ss(0.55, 0.85, z);
            // lábios e a linha da boca
            const lx = g(x / 0.19);
            z += lx * (0.028 * g((y + 0.42) / 0.04) + 0.036 * g((y + 0.53) / 0.05)) * ss(0.5, 0.8, z);
            z -= 0.014 * g(x / 0.17) * g((y + 0.47 - 0.05 * Math.max(0, x)) / 0.016) * ss(0.5, 0.8, z);
            // têmporas um pouco para dentro
            x -= Math.sign(x) * 0.03 * g((y - 0.25) / 0.2) * ss(0.6, 0.9, Math.abs(x)) * ss(-0.2, 0.3, z);
            return [x, y, z];
        };
        this.esculpir = esculpir;

        const geoRosto = new THREE.SphereGeometry(1, 160, 120);
        const pos = geoRosto.attributes.position;
        const cores = new Float32Array(pos.count * 3);
        const pele = new THREE.Color(CORES.pele);
        const barba = new THREE.Color(0x35231A);
        const labio = new THREE.Color(0xC67A6C);
        const sombra = new THREE.Color(0xC9927A);
        const cor = new THREE.Color();
        for (let i = 0; i < pos.count; i++) {
            const x0 = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
            const [x, y, z] = esculpir(x0, y0, z0);
            pos.setXYZ(i, x * S.x, CY + y * S.y, z * S.z);
            const ax = Math.abs(x0);
            // máscara da barba: rosto inferior + linha do maxilar até a orelha
            let bm = ss(-0.22, -0.48, y0) * ss(-0.35, 0.2, z0);
            bm = Math.max(bm, ss(0.5, 0.72, ax) * ss(-0.15, -0.45, y0) * ss(-0.45, -0.05, z0) * 0.6);
            bm *= 1 - ss(0.25, 0.05, -y0 - 0.0) * 0;           // nada acima das maçãs
            bm *= 0.45 + 0.55 * g(x0 / 0.32);
            bm *= 1 - 0.85 * g((ax - 0.38) / 0.2) * g((y0 + 0.28) / 0.16); // bochecha mais rala
            const bigode = g(x0 / 0.22) * g((y0 + 0.37) / 0.06) * ss(0.5, 0.8, z0);
            const cantos = g((ax - 0.2) / 0.07) * g((y0 + 0.5) / 0.12) * ss(0.5, 0.8, z0);
            const cavanhaque = g(x0 / 0.24) * g((y0 + 0.72) / 0.17) * ss(0.35, 0.8, z0) * 1.15;
            bm = Math.max(bm, bigode, cavanhaque, cantos * 0.9);
            const boca = g(x0 / 0.15) * g((y0 + 0.475) / 0.045) * ss(0.5, 0.8, z0);
            bm *= 1 - boca;
            const grao = 0.45 + 0.55 * hash(x0 * 40, y0 * 40, z0 * 40);
            cor.copy(pele);
            // sombra suave na cavidade dos olhos e sob o nariz
            const so = g((ax - 0.36) / 0.16) * g((y0 - 0.1) / 0.12) * ss(0.4, 0.8, z0);
            cor.lerp(sombra, so * 0.35);
            const rosado = g((ax - 0.42) / 0.16) * g((y0 + 0.05) / 0.14) * ss(0.3, 0.7, z0) + 0.8 * g(x0 / 0.1) * g((y0 + 0.18) / 0.1) * ss(0.7, 0.9, z0);
            cor.lerp(new THREE.Color(0xD9897A), Math.min(1, rosado) * 0.28);
            const zonaSarda = g((ax - 0.3) / 0.22) * g((y0 + 0.02) / 0.14) * ss(0.4, 0.8, z0);
            if (hash(x0 * 97, y0 * 97, z0 * 97) > 0.9) cor.lerp(new THREE.Color(0xB9775A), zonaSarda * 0.55);
            cor.lerp(barba, Math.min(1, bm * 1.25 * (0.65 + 0.35 * grao)) * 0.93);
            const lab = g(x0 / 0.16) * (g((y0 + 0.43) / 0.03) * 0.7 + g((y0 + 0.53) / 0.04)) * ss(0.55, 0.85, z0);
            cor.lerp(labio, Math.min(1, lab * 1.3) * 0.85);
            cores.set([cor.r, cor.g, cor.b], i * 3);
        }
        geoRosto.setAttribute('color', new THREE.BufferAttribute(cores, 3));
        geoRosto.computeVertexNormals();
        const matRosto = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
        this.materiais.push(matRosto);
        c.add(new THREE.Mesh(geoRosto, matRosto));

        // ponto na superfície do rosto (coordenadas unitárias -> mundo)
        const sup = (ux, uy, uz) => {
            const v = new THREE.Vector3(ux, uy, uz).normalize();
            const [x, y, z] = esculpir(v.x, v.y, v.z);
            return new THREE.Vector3(x * S.x, CY + y * S.y, z * S.z);
        };

        // olhos azuis nas cavidades
        this.olhos = [];
        const esclera = mat(0xF4EFEA, 0.3);
        const iris = new THREE.MeshStandardMaterial({ color: 0x4A8FD0, roughness: 0.2, emissive: 0x10345A, emissiveIntensity: 0.5 });
        const irisAro = mat(0x24527F, 0.3);
        this.materiais.push(esclera, iris, irisAro);
        for (const lado of [-1, 1]) {
            const p = sup(lado * 0.36, 0.1, 0.92);
            const r = 0.0128;
            const gO = new THREE.Group();
            gO.position.set(p.x, p.y, p.z - r * 0.55);
            c.add(gO);
            gO.add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), esclera));
            const aro = new THREE.Mesh(new THREE.CircleGeometry(r * 0.66, 28), irisAro);
            aro.position.z = r * 0.985;
            gO.add(aro);
            const ir = new THREE.Mesh(new THREE.CircleGeometry(r * 0.59, 28), iris);
            ir.position.z = r * 0.99;
            gO.add(ir);
            const pu = new THREE.Mesh(new THREE.CircleGeometry(r * 0.24, 20), m.olho);
            pu.position.z = r * 0.995;
            gO.add(pu);
            const br = new THREE.Mesh(new THREE.CircleGeometry(r * 0.1, 10), m.brilho);
            br.position.set(r * 0.18, r * 0.2, r * 1.0);
            gO.add(br);
            // pálpebras de pele (de cima e de baixo)
            const sup1 = new THREE.Mesh(new THREE.SphereGeometry(r * 1.08, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.43), m.pele);
            sup1.rotation.x = 0.12;
            gO.add(sup1);
            const cilio = new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, r * 0.09, 6, 24, Math.PI * 0.9), m.sobrancelha);
            cilio.rotation.set(0.5, 0, Math.PI * 0.05);
            cilio.position.y = r * 0.12;
            gO.add(cilio);
            const inf = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 24, 8, 0, Math.PI * 2, Math.PI * 0.7, Math.PI * 0.3), m.pele);
            gO.add(inf);
            this.olhos.push(gO);

            // sobrancelha: tubo afinando que segue o arco
            const alturas = [0.22, 0.245, 0.255, 0.25, 0.23];
            const pts = [0.11, 0.22, 0.34, 0.46, 0.56].map((ux, k) => {
                const q = sup(lado * ux, alturas[k], 0.85);
                q.z += 0.0035;
                return q;
            });
            const curva = new THREE.CatmullRomCurve3(pts);
            const tubo = new THREE.TubeGeometry(curva, 20, 0.0062, 8, false);
            const sob = new THREE.Mesh(tubo, m.sobrancelha);
            c.add(sob);

            // orelha
            const orelha = new THREE.Mesh(new THREE.SphereGeometry(0.03, 18, 14), m.pele);
            orelha.scale.set(0.3, 0.92, 0.6);
            orelha.position.set(lado * 0.088, 0.1, -0.004);
            orelha.rotation.y = lado * -0.25;
            c.add(orelha);
        }

        // ---------------------------------------------------------------
        // Cabelo esculpido: casca acima da cabeça, só onde há cabelo
        // (linha do cabelo com entradas, orelhas livres, nuca), com volume
        // em cima e atrás, ondas correndo da testa para trás, pontas mel.
        const hashC = (x, y, z) => { const h = Math.sin(x * 91.7 + y * 47.3 + z * 13.1) * 24634.6345; return h - Math.floor(h); };
        const ssC = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
        const gC = (v) => Math.exp(-v * v);
        // quanto de cabelo existe nessa direção (0..1)
        const temCabelo = (x, y, z) => {
            const ax = Math.abs(x);
            // linha da frente: alta no meio, mais alta nas têmporas (entradas)
            const linha = 0.44 + 0.1 * gC((ax - 0.36) / 0.13) - 0.05 * gC(x / 0.22);
            let m = ssC(linha - 0.04, linha + 0.26, y) * ssC(-0.05, 0.25, z) + (1 - ssC(-0.05, 0.25, z));
            // laterais: acima da orelha
            const lado = ssC(0.55, 0.8, ax) * ssC(-0.45, 0.25, z);
            m = Math.min(m, 1 - lado * (1 - ssC(0.12, 0.3, y)));
            // nuca: desce até o pescoço atrás
            const atras = ssC(0.15, -0.35, z);
            const baixo = atras * ssC(-0.72, -0.5, y) + (1 - atras) * ssC(-0.05, 0.2, y);
            return Math.min(m, baixo);
        };
        const geoC = new THREE.SphereGeometry(1, 150, 110);
        const pc = geoC.attributes.position;
        const coresC = new Float32Array(pc.count * 3);
        const mascara = new Float32Array(pc.count);
        const raiz = new THREE.Color(0x24160D);
        const meio = new THREE.Color(0x452C1B);
        const ponta = new THREE.Color(0x9C7449);
        const cc = new THREE.Color();
        for (let i = 0; i < pc.count; i++) {
            const nx = pc.getX(i), ny = pc.getY(i), nz = pc.getZ(i);
            const mk = temCabelo(nx, ny, nz);
            mascara[i] = mk;
            const [hx, hy, hz] = this.esculpir(nx, ny, nz);
            // espessura: volume no topo e atrás, topete na frente, fino nas bordas
            let esp = 0.09 + 0.2 * Math.pow(Math.max(0, ny), 1.2) + 0.06 * ssC(0.1, -0.6, nz) * ssC(-0.3, 0.4, ny);
            esp += 0.08 * gC((ny - 0.55) / 0.22) * ssC(-0.1, 0.5, nz);          // topete jogado p/ cima
            // ondas: sulcos perpendiculares ao penteado (frente -> trás)
            const fase = 12 * (nz * 0.9 - ny * 0.4) + 2.6 * Math.sin(4.5 * nx + nz * 2.5) + 1.2 * Math.sin(9 * ny);
            const onda = Math.sin(fase);
            esp += 0.06 * onda * (0.5 + 0.5 * ssC(-0.2, 0.3, ny));
            // cachos: relevo arredondado em toda a massa, maior no topo
            const cacho = Math.sin(14 * nx + 2.5 * Math.sin(9 * nz)) * Math.sin(13 * ny + 2 * Math.sin(11 * nx)) * Math.sin(14 * nz + 2 * Math.sin(8 * ny));
            esp += (0.05 + 0.03 * Math.max(0, ny)) * cacho;
            // fios: sulcos finos ao longo do penteado
            const fio = Math.sin(70 * nx + 6 * Math.sin(nz * 5)) * 0.5 + 0.5;
            esp += 0.004 * fio;
            // nuca virando para fora
            const nuca = ssC(-0.25, -0.6, ny) * ssC(0.0, -0.5, nz);
            esp += 0.02 * nuca * (0.6 + 0.4 * Math.sin(nx * 14));
            esp = -0.04 + (0.06 + esp) * Math.pow(ssC(0.0, 1.0, mk), 1.4);
            const k = 1 + esp;
            pc.setXYZ(i, hx * S.x * (1 + esp * 0.95), 0.11 + hy * S.y * k, hz * S.z * k - 0.002);
            // cor: raiz escura, pontas mel (no alto do topete e nas ondas)
            const luz = Math.min(1, Math.max(0, 0.3 * ny + 0.3 * Math.max(0, onda) + 0.35 * Math.max(0, cacho) + 0.2 * hashC(nx * 30, ny * 30, nz * 30) + 0.3 * nuca - 0.1));
            cc.copy(raiz).lerp(meio, 0.35 + 0.65 * fio).lerp(ponta, Math.min(1, luz * 0.9 + 0.25 * Math.max(0, onda) * Math.max(0, ny)));
            coresC.set([cc.r, cc.g, cc.b], i * 3);
        }
        geoC.setAttribute('color', new THREE.BufferAttribute(coresC, 3));
        geoC.computeVertexNormals();
        const matC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide });
        this.materiais.push(matC);
        c.add(new THREE.Mesh(geoC, matC));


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
