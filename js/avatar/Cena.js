/* ==========================================================================
   Cena 3D da história.
   1) Hero: a foto vira boneco. Uma linha de scan desce; acima dela aparece o
      boneco 3D, abaixo dela continua a foto (as duas ficam alinhadas).
   2) Depois: o boneco caminha junto com a página. Rolar para baixo = anda
      para a direita; rolar para cima = vira e volta. Parado = olha para você.
   3) Último capítulo: para, vira de frente e acena.
   ========================================================================== */
import * as THREE from 'three';
import { Boneco } from './Boneco.js';
import { Desintegracao } from './Desintegracao.js';

const { clamp, lerp, smoothstep, damp } = THREE.MathUtils;
const suave = (a, b, x) => smoothstep(x, a, b);
const PASSADA = 1.45;            // metros por ciclo completo de passos
const METROS_POR_PX = 0.0042;    // quanto o mundo anda por pixel rolado

function angDamp(atual, alvo, k, dt) {
    let d = alvo - atual;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return atual + d * (1 - Math.exp(-k * dt));
}

export class Cena {
    constructor(canvas, { foto, linha, reduzido = false, modelo = null } = {}) {
        this.canvas = canvas;
        this.foto = foto;
        this.linha = linha;
        this.reduzido = reduzido;

        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.05;
        this.renderer.localClippingEnabled = true;
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.autoClear = false;

        this.cena = new THREE.Scene();
        this.cena.fog = new THREE.Fog(0x0B0A0C, 9, 26);
        this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);

        this.#luzes();
        this.#chao();
        this.#postes();
        this.#poeira();

        this.boneco = new Boneco();
        this.cena.add(this.boneco.raiz);
        this.recorte = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        this.boneco.setRecorte([this.recorte]);
        if (modelo) this.#carregarModelo(modelo);
        this.po = null;
        if (foto && !reduzido) {
            const d = new Desintegracao(foto, { mobile: window.innerWidth < 760 });
            d.preparar().then((ok) => { if (ok) this.po = d; });
        }

        // anel de luz na altura do scan
        const anelMat = new THREE.MeshBasicMaterial({ color: 0xFF7A1F, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        this.anel = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.158, 64), anelMat);
        this.anel.rotation.x = -Math.PI / 2;
        this.cena.add(this.anel);

        this.estado = {
            fase: 0, andar: 0, rotY: -0.55, olhar: 0, aceno: 0,
            ultimaDist: 0, direcao: 1, parado: 0, tempo: 0, passos: 0, pulo: 0, acenoAte: 0
        };
        this.info = { cabeca: { x: 0, y: 0 }, passos: 0, linhaY: 0, visivel: true };

        this.v = new THREE.Vector3();
        this.redimensionar();
    }

    /* ------------------------------------------------------------------ */
    #luzes() {
        this.cena.add(new THREE.HemisphereLight(0xFFF1E6, 0x17121C, 1.05));
        const chave = new THREE.DirectionalLight(0xFFF6EE, 2.3);
        chave.position.set(2.5, 4, 4);
        this.cena.add(chave);
        const recorte = new THREE.DirectionalLight(0xFF7A1F, 3.2);
        recorte.position.set(-3, 2.5, -2.5);
        this.cena.add(recorte);
        const rosa = new THREE.DirectionalLight(0xFF2E78, 1.4);
        rosa.position.set(3.5, 1.2, -3);
        this.cena.add(rosa);
        this.chave = chave;
    }

    #chao() {
        this.uChao = {
            uDesloc: { value: 0 },
            uCor: { value: new THREE.Color(0xFF7A1F) },
            uRevelar: { value: 0 }
        };
        const mat = new THREE.ShaderMaterial({
            uniforms: this.uChao,
            transparent: true,
            depthWrite: false,
            vertexShader: /* glsl */`
                varying vec3 vMundo;
                void main() {
                    vec4 m = modelMatrix * vec4(position, 1.0);
                    vMundo = m.xyz;
                    gl_Position = projectionMatrix * viewMatrix * m;
                }`,
            fragmentShader: /* glsl */`
                uniform float uDesloc;
                uniform vec3 uCor;
                uniform float uRevelar;
                varying vec3 vMundo;
                void main() {
                    vec2 p = vec2(vMundo.x + uDesloc, vMundo.z);
                    // grade de pontos
                    vec2 g = fract(p * 2.0) - 0.5;
                    float ponto = 1.0 - smoothstep(0.035, 0.07, length(g));
                    // trilha: faixa central tracejada
                    float faixa = 1.0 - smoothstep(0.0, 0.02, abs(vMundo.z) - 0.012);
                    float traco = step(0.5, fract(p.x * 1.25));
                    float dist = length(vMundo.xz * vec2(0.22, 0.5));
                    float fade = 1.0 - smoothstep(0.6, 2.4, dist);
                    float perto = 1.0 - smoothstep(0.0, 1.4, length(vMundo.xz));
                    vec3 cor = mix(vec3(0.55, 0.53, 0.58), uCor, perto * 0.8);
                    float a = (ponto * 0.42 + faixa * traco * 0.55) * fade * uRevelar;
                    gl_FragColor = vec4(cor, a);
                }`
        });
        const chao = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), mat);
        chao.rotation.x = -Math.PI / 2;
        chao.position.z = -3;
        this.cena.add(chao);

        // sombra de contato
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        grad.addColorStop(0, 'rgba(0,0,0,0.75)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
        this.sombra = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0 })
        );
        this.sombra.rotation.x = -Math.PI / 2;
        this.sombra.position.y = 0.002;
        this.sombra.scale.set(0.9, 0.5, 1);
        this.cena.add(this.sombra);
    }

    /* Postes de luz finos no fundo: dão a sensação de deslocamento */
    #postes() {
        const qtd = 18;
        const geo = new THREE.BoxGeometry(0.018, 1, 0.018);
        const mat = new THREE.MeshBasicMaterial({ color: 0x3A3740, transparent: true, opacity: 0 });
        this.postes = new THREE.InstancedMesh(geo, mat, qtd);
        this.postesBase = [];
        for (let i = 0; i < qtd; i++) {
            const z = -2.5 - (i % 3) * 2.2;
            const altura = 1.2 + ((i * 37) % 10) / 10 * 2.4;
            this.postesBase.push({ x: i * 2.3 - 20, z, altura });
        }
        this.cena.add(this.postes);
        this.tmp = new THREE.Object3D();
    }

    #poeira() {
        const qtd = 220;
        const pos = new Float32Array(qtd * 3);
        for (let i = 0; i < qtd; i++) {
            pos[i * 3] = (Math.random() - 0.5) * 30;
            pos[i * 3 + 1] = Math.random() * 4.5;
            pos[i * 3 + 2] = -1 - Math.random() * 10;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        this.poeiraBase = pos.slice();
        this.poeira = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xFFB27A, size: 0.025, transparent: true, opacity: 0, depthWrite: false }));
        this.cena.add(this.poeira);
    }

    /* Modelo GLB opcional (ex.: gerado a partir da foto no Meshy, com rig e
       animações de andar/parado). Se carregar, substitui o boneco de código. */
    async #carregarModelo(url) {
        try {
            const { GLTFLoader } = await import('../../vendor/three/jsm/loaders/GLTFLoader.js');
            const gltf = await new GLTFLoader().loadAsync(url);
            const obj = gltf.scene;
            const caixa = new THREE.Box3().setFromObject(obj);
            const alt = caixa.max.y - caixa.min.y;
            obj.scale.setScalar(this.boneco.altura / alt);
            obj.position.y = -caixa.min.y * (this.boneco.altura / alt);
            const mats = [];
            obj.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; [].concat(o.material).forEach((m) => { m.clippingPlanes = [this.recorte]; mats.push(m); }); } });
            const mixer = new THREE.AnimationMixer(obj);
            const achar = (re) => gltf.animations.find((a) => re.test(a.name));
            const andar = achar(/walk|andar/i) || gltf.animations[0];
            const parado = achar(/idle|parado|stand/i);
            if (!andar) throw new Error('modelo sem animação de andar');
            const aAndar = mixer.clipAction(andar); aAndar.play();
            const aParado = parado ? mixer.clipAction(parado) : null; if (aParado) aParado.play();
            this.glb = { obj, mixer, aAndar, aParado, dur: andar.duration };
            this.boneco.raiz.visible = false;
            const g = new THREE.Group();
            g.add(obj);
            this.cena.add(g);
            this.glb.raiz = g;
        } catch (e) {
            console.warn('[avatar] modelo GLB não carregou, usando o boneco de código.', e);
        }
    }

    redimensionar() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.w = w;
        this.h = h;
        this.mobile = w < 760;
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
    }

    /* Projeta um ponto do mundo para pixels da tela */
    #tela(x, y, z) {
        this.v.set(x, y, z).project(this.camera);
        return { x: (this.v.x * 0.5 + 0.5) * this.w, y: (-this.v.y * 0.5 + 0.5) * this.h };
    }

    /*  h = { heroP: 0..1, distancia: px rolados depois do hero, fimP: 0..1 } */
    quadro(dt, h) {
        const e = this.estado;
        dt = Math.min(dt, 0.05);
        e.tempo += dt;
        const mob = this.mobile;
        const aspect = this.w / this.h;

        // --- câmera -----------------------------------------------------
        const po = suave(0.0, 0.42, h.heroP);       // foto vira poeira
        const rev = suave(0.26, 0.66, h.heroP);     // boneco se materializa (scan)
        const sai = suave(0.64, 1.0, h.heroP);      // câmera afasta, boneco vira
        // enquadramento A (busto, igual à foto) e B (corpo inteiro)
        const fovT = Math.tan(THREE.MathUtils.degToRad(15));
        // A: mesmo enquadramento da foto (cabeça ocupando ~metade da altura)
        const distA = 1.2;
        const alvoA = new THREE.Vector3(0, 1.83, 0);
        const distB = mob ? 12.5 : 7.4;
        const meiaAltB = distB * fovT;
        const panB = mob ? 0 : -meiaAltB * aspect * 0.5;  // boneco fica a ~25% da esquerda
        const alvoB = new THREE.Vector3(panB * -1, mob ? meiaAltB - 0.45 : 1.0, 0);
        const t = sai * sai * (3 - 2 * sai);
        const dist = lerp(distA, distB, t);
        const alvo = alvoA.clone().lerp(alvoB, t);
        const balanco = this.reduzido ? 0 : Math.sin(e.tempo * 0.35) * 0.08 * t;
        this.camera.position.set(alvo.x + balanco, alvo.y + t * 0.4, dist);
        this.camera.lookAt(alvo);
        this.camera.updateMatrixWorld();

        // --- linha de scan ----------------------------------------------
        // altura do mundo que corresponde ao topo e à base da tela no enquadramento A
        const meiaAltA = distA * fovT;
        const topoA = alvoA.y + meiaAltA + 0.08;
        const baseA = alvoA.y - meiaAltA - 0.08;
        const altScan = lerp(topoA, baseA, rev);
        // depois do scan, o plano desce para liberar o corpo todo
        const hRecorte = rev < 1 ? altScan : -5;
        this.recorte.set(new THREE.Vector3(0, 1, 0), -hRecorte);
        const pLinha = this.#tela(0, altScan, 0);
        this.info.linhaY = pLinha.y;
        const naTransicao = rev > 0.001 && rev < 0.999;
        if (this.foto) {
            // com o pó pronto, a foto some no primeiro pixel de rolagem e as partículas assumem;
            // sem o pó (sem WebGL de partículas ou movimento reduzido), a foto só esmaece
            const op = this.po ? (po > 0.0005 ? 0 : 1) : 1 - suave(0.1, 0.45, h.heroP);
            this.foto.style.opacity = String(op);
        }
        if (this.linha) {
            this.linha.style.transform = `translate3d(0, ${pLinha.y.toFixed(1)}px, 0)`;
            this.linha.style.opacity = naTransicao ? String(Math.min(1, Math.sin(rev * Math.PI) * 2.2)) : '0';
        }
        this.anel.position.y = altScan;
        this.anel.material.opacity = naTransicao ? 0.9 * Math.sin(rev * Math.PI) : 0;
        this.anel.scale.set(altScan > 1.5 ? 0.9 : 1.6, altScan > 1.5 ? 0.9 : 1.1, 1);

        // --- caminhada ----------------------------------------------------
        const distM = h.distancia * METROS_POR_PX + (sai > 0.6 ? (sai - 0.6) * 1.2 : 0);
        const delta = distM - e.ultimaDist;
        e.ultimaDist = distM;
        const vel = Math.abs(delta) / Math.max(dt, 1e-3);
        if (Math.abs(delta) > 1e-5) {
            e.direcao = Math.sign(delta);
            e.parado = 0;
        } else {
            e.parado += dt;
        }
        e.fase += (Math.abs(delta) / PASSADA) * Math.PI * 2;
        const quer = clamp(vel / 0.6, 0, 1) * (1 - h.fimP);
        e.andar = damp(e.andar, e.parado > 0.25 ? 0 : Math.max(quer, e.andar * 0.9), quer > e.andar ? 10 : 4, dt);
        e.passos = Math.floor(e.fase / Math.PI);

        // rotação: hero olha para a esquerda (como na foto); andando olha
        // para a direção do movimento; parado vira 3/4 para a câmera
        let alvoRot;
        if (sai < 0.05) alvoRot = -0.55;
        else if (h.fimP > 0.4) alvoRot = 0;
        else if (e.andar > 0.25) alvoRot = e.direcao > 0 ? Math.PI / 2 : -Math.PI / 2;
        else alvoRot = e.direcao > 0 ? 0.75 : -0.75;
        if (sai > 0.05 && sai < 1 && h.fimP < 0.4) alvoRot = lerp(-0.55, Math.PI / 2, suave(0.1, 0.9, sai));
        e.rotY = this.reduzido ? alvoRot : angDamp(e.rotY, alvoRot, sai < 1 ? 14 : 6, dt);

        // olhar: no hero a cabeça acompanha o cursor de leve; parado olha para a câmera
        const ponteiro = h.ponteiro || { x: 0, y: 0 };
        let olhar = 0;
        if (e.andar < 0.3) {
            const paraCamera = -e.rotY * 0.55;
            olhar = clamp(paraCamera + ponteiro.x * 0.35, -0.9, 0.9);
        }
        if (e.parado > 6 && sai >= 1 && !this.reduzido) olhar += Math.sin(e.tempo * 0.7) * 0.6;
        e.olhar = damp(e.olhar, olhar, 5, dt);
        let aceno = h.fimP > 0.6 && !this.reduzido ? (Math.sin(e.tempo * 0.9) > -0.2 ? 1 : 0) : 0;
        if (e.tempo < e.acenoAte) aceno = 1;
        if (e.pulo > 0) e.pulo = Math.min(1, e.pulo + dt * 1.8);
        if (e.pulo >= 1) e.pulo = 0;
        e.aceno = damp(e.aceno, aceno, 6, dt);

        this.boneco.raiz.rotation.y = e.rotY;
        this.boneco.pose({
            fase: e.fase, andar: e.andar, tempo: e.tempo, aceno: e.aceno,
            olhar: e.olhar, olharY: -ponteiro.y * 0.12 * (1 - e.andar), calmo: this.reduzido, pulo: e.pulo
        });

        if (this.glb) {
            const g = this.glb;
            g.raiz.rotation.y = e.rotY;
            g.aAndar.setEffectiveWeight(g.aParado ? e.andar : 1);
            if (g.aParado) g.aParado.setEffectiveWeight(1 - e.andar);
            g.mixer.update(g.aParado ? dt : 0);
            g.aAndar.time = ((e.fase / (Math.PI * 2)) % 1) * g.dur;
        }

        // --- mundo --------------------------------------------------------
        this.uChao.uDesloc.value = distM;
        this.uChao.uRevelar.value = sai;
        this.sombra.material.opacity = 0.6 * sai;
        this.sombra.scale.x = 0.75 + e.andar * 0.25;
        this.poeira.material.opacity = 0.55 * sai;
        const pos = this.poeira.geometry.attributes.position.array;
        for (let i = 0; i < pos.length; i += 3) {
            const x = this.poeiraBase[i] - distM * 0.6;
            pos[i] = ((x % 30) + 45) % 30 - 15;
            pos[i + 1] = this.poeiraBase[i + 1] + Math.sin(e.tempo * 0.4 + i) * 0.05;
        }
        this.poeira.geometry.attributes.position.needsUpdate = true;
        this.postes.material.opacity = 0.9 * sai;
        this.postesBase.forEach((p, i) => {
            const x = ((p.x - distM) % 41.4 + 41.4 + 20.7) % 41.4 - 20.7;
            this.tmp.position.set(x, p.altura / 2, p.z);
            this.tmp.scale.set(1, p.altura, 1);
            this.tmp.updateMatrix();
            this.postes.setMatrixAt(i, this.tmp.matrix);
        });
        this.postes.instanceMatrix.needsUpdate = true;

        // --- info para o HTML ---------------------------------------------
        const topo = this.#tela(0, 2.05, 0);
        const pes = this.#tela(0, 0, 0);
        this.info.cabeca = topo;
        const largura = (pes.y - topo.y) * 0.28;
        this.info.caixa = rev >= 0.999 ? { x1: topo.x - largura, x2: topo.x + largura, y1: topo.y, y2: pes.y } : null;
        this.info.sai = sai;
        this.info.passos = e.passos;
        this.info.andando = e.andar > 0.3;

        this.renderer.clear();
        this.renderer.render(this.cena, this.camera);
        if (this.po) this.po.quadro(this.renderer, po, e.tempo, this.w, this.h);
    }

    /* Clicaram no boneco: pulinho + aceno */
    cutucar() {
        const e = this.estado;
        if (e.pulo === 0) e.pulo = 0.001;
        e.acenoAte = e.tempo + 1.8;
    }
}
