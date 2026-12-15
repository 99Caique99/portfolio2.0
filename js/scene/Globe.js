/* ==========================================================================
   Globe: o globo de pontos do "Órbita".
   - continentes por pontos (esfera de Fibonacci amostrada numa máscara equirretangular
     feita de Natural Earth 1:50m, domínio público: tools/mascara-terra.*)
   - graticulado de 15° em pontos finos, atmosfera fresnel --iris, anel orbital em latão
     com satélite, Brasília com pulso e a hora ao lado (DOM)
   - o globo fica parado na origem; quem se move é a câmera (enquadramento e scroll)
   ========================================================================== */
import * as THREE from 'three';
import pontosV from '../../shaders/globe/pontos.vert.glsl?raw';
import pontosF from '../../shaders/globe/pontos.frag.glsl?raw';
import atmV from '../../shaders/globe/atmosfera.vert.glsl?raw';
import atmF from '../../shaders/globe/atmosfera.frag.glsl?raw';
import orbV from '../../shaders/globe/orbita.vert.glsl?raw';
import orbF from '../../shaders/globe/orbita.frag.glsl?raw';
import marV from '../../shaders/globe/marcador.vert.glsl?raw';
import marF from '../../shaders/globe/marcador.frag.glsl?raw';
import estV from '../../shaders/globe/estrelas.vert.glsl?raw';
import estF from '../../shaders/globe/estrelas.frag.glsl?raw';
import arcV from '../../shaders/globe/arcos.vert.glsl?raw';
import arcF from '../../shaders/globe/arcos.frag.glsl?raw';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const srgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
// lat/lon (graus) -> esfera unitária. λ = -90° fica de frente para +z.
export function latLon(lat, lon) {
    const f = lat * RAD, l = lon * RAD;
    return new THREE.Vector3(Math.cos(f) * Math.cos(l), Math.sin(f), -Math.cos(f) * Math.sin(l));
}

export class Globe {
    constructor({ paleta, params, mascara, celular = false }) {
        this.p = { ...params };
        this.cel = celular;
        this.grupo = new THREE.Group();          // inclinação do eixo
        this.terra = new THREE.Group();          // gira em torno do eixo
        this.grupo.add(this.terra);
        this.grupo.rotation.z = this.p.inclinacao * RAD;
        this.cores = Object.fromEntries(Object.entries(paleta).map(([k, v]) => [k, srgb(v)]));
        this.alvo = latLon(this.p.marco.lat, this.p.marco.lon);
        this.giro = { ang: 0, vel: 0 };          // rotação e velocidade extra do arraste
        this.alpha = { valor: 1 };
        this.uScaleH = { value: 1 };
        this.uDpr = { value: 1 };
        this.uTime = { value: 0 };
        this.uAlpha = { value: 1 };
        this.uSol = { value: new THREE.Vector3(1, 0, 0) };      // objeto
        this.uSolW = { value: new THREE.Vector3(1, 0, 0) };     // mundo
        this.uMouse = { value: new THREE.Vector4(0, 0, 1, 0) };
        this.uMontagem = { value: 1 };
        this.toque = { alvo: 0, ponto: new THREE.Vector3(0, 0, 1) };

        this._fundo();
        this._estrelas();
        this._pontos(mascara);
        this._atmosfera();
        this._orbita();
        this._marcador();
        this._arcos();
        this.virarPara(this.p.marco.lon + this.p.giroInicial);
    }

    /* disco escuro atrás do globo: esconde as estrelas que ficariam "dentro" da Terra */
    _fundo() {
        const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false });
        this.disco = new THREE.Mesh(new THREE.SphereGeometry(0.985, 48, 32), m);
        this.disco.renderOrder = 1;
        this.grupo.add(this.disco);
    }

    _estrelas() {
        const n = this.cel ? 700 : 1600;
        const pos = new Float32Array(n * 3), rnd = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            const v = new THREE.Vector3().randomDirection().multiplyScalar(30 + Math.random() * 30);
            pos.set([v.x, v.y, v.z], i * 3);
            rnd[i] = Math.random();
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
        this.uEstrelas = { uTime: this.uTime, uDpr: this.uDpr, uPapel: { value: this.cores.papel }, uAlpha: { value: 1 } };
        this.estrelas = new THREE.Points(g, new THREE.ShaderMaterial({
            vertexShader: estV, fragmentShader: estF, uniforms: this.uEstrelas,
            transparent: true, depthWrite: false, depthTest: false
        }));
        this.estrelas.renderOrder = 0;
        this.estrelas.frustumCulled = false;
    }

    _pontos(mascara) {
        // lê a máscara num canvas pequeno (1024 x 512 basta para pontos de ~0,4°)
        const W = 1024, H = 512;
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(mascara, 0, 0, W, H);
        const px = ctx.getImageData(0, 0, W, H).data;
        const terra = (lat, lon) => {
            const x = Math.min(W - 1, Math.floor((lon + 180) / 360 * W));
            const y = Math.min(H - 1, Math.floor((90 - lat) / 180 * H));
            return px[(y * W + x) * 4] > 127;
        };

        const N = this.cel ? this.p.pontosCelular : this.p.pontos;
        const pos = [], kind = [], rnd = [];
        const ouro = Math.PI * (3 - Math.sqrt(5));
        for (let i = 0; i < N; i++) {
            const y = 1 - (i / (N - 1)) * 2;
            const r = Math.sqrt(1 - y * y);
            const th = ouro * i;
            const x = Math.cos(th) * r, z = Math.sin(th) * r;
            const lat = Math.asin(y) / RAD;
            const lon = Math.atan2(-z, x) / RAD;
            if (terra(lat, lon)) { pos.push(x, y, z); kind.push(0); rnd.push(Math.random()); }
            else if (i % 3 === 0) { pos.push(x, y, z); kind.push(2); rnd.push(Math.random()); }
        }
        // graticulado: paralelos e meridianos a cada 15°, pontos espaçados ~1,2°
        for (let lat = -75; lat <= 75; lat += 15) {
            const passo = 1.2 / Math.max(Math.cos(lat * RAD), 0.2);
            for (let lon = -180; lon < 180; lon += passo) {
                const v = latLon(lat, lon).multiplyScalar(1.001);
                pos.push(v.x, v.y, v.z); kind.push(1); rnd.push(Math.random());
            }
        }
        for (let lon = -180; lon < 180; lon += 15) {
            for (let lat = -80; lat <= 80; lat += 1.2) {
                const v = latLon(lat, lon).multiplyScalar(1.001);
                pos.push(v.x, v.y, v.z); kind.push(1); rnd.push(Math.random());
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
        g.setAttribute('aRand', new THREE.Float32BufferAttribute(rnd, 1));
        this.uPontos = {
            uTime: this.uTime, uDpr: this.uDpr, uScaleH: this.uScaleH, uAlpha: this.uAlpha,
            uSize: { value: this.p.tamanhoPonto },
            uAlvo: { value: this.alvo },
            uPapel: { value: this.cores.papel }, uNevoa: { value: this.cores.nevoa }, uIrisClaro: { value: this.cores.irisClaro },
            uIris: { value: this.cores.iris }, uLatao: { value: this.cores.latao },
            uSol: this.uSol, uMouse: this.uMouse, uMontagem: this.uMontagem,
            uSilhueta: { value: null }, uRect: { value: new THREE.Vector4() }, uView: { value: new THREE.Vector2(1, 1) },
            uUsaSilhueta: { value: 0 }
        };
        this.pontos = new THREE.Points(g, new THREE.ShaderMaterial({
            vertexShader: pontosV, fragmentShader: pontosF, uniforms: this.uPontos,
            transparent: true, depthWrite: false, depthTest: false
        }));
        this.pontos.renderOrder = 3;
        this.terra.add(this.pontos);
        this.totalPontos = kind.length;
    }

    _atmosfera() {
        const mk = (modo, raio, side) => {
            const m = new THREE.ShaderMaterial({
                vertexShader: atmV, fragmentShader: atmF,
                uniforms: {
                    uIris: { value: this.cores.iris }, uIrisClaro: { value: this.cores.irisClaro }, uAlpha: this.uAlpha, uModo: { value: modo },
                    uSilhueta: this.uPontos.uSilhueta, uRect: this.uPontos.uRect, uView: this.uPontos.uView,
                    uDpr: this.uDpr, uUsaSilhueta: this.uPontos.uUsaSilhueta, uSolW: this.uSolW
                },
                transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side
            });
            const mesh = new THREE.Mesh(new THREE.SphereGeometry(raio, 64, 48), m);
            mesh.renderOrder = modo === 1 ? 2 : 4;
            return mesh;
        };
        this.grupo.add(mk(1, 1.28, THREE.BackSide));
        this.grupo.add(mk(0, 1.004, THREE.FrontSide));
    }

    _orbita() {
        this.aneis = [];
        for (const def of this.p.orbitas) {
            const n = 480;
            const pos = new Float32Array(n * 3), ang = new Float32Array(n);
            const R = def.raio;
            for (let i = 0; i < n; i++) {
                const a = (i / n) * TAU;
                pos.set([Math.cos(a) * R, 0, Math.sin(a) * R], i * 3);
                ang[i] = a;
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            g.setAttribute('aAng', new THREE.BufferAttribute(ang, 1));
            const cor = this.cores[def.cor];
            const u = {
                uAng: { value: def.fase || 0 }, uSize: { value: 0 }, uDpr: this.uDpr, uScaleH: this.uScaleH,
                uLatao: { value: cor }, uAlpha: this.uAlpha, uPonto: { value: 0 }, uTraco: { value: def.tracejado ? 1 : 0 }
            };
            const anel = new THREE.LineLoop(g, new THREE.ShaderMaterial({
                vertexShader: orbV, fragmentShader: orbF, uniforms: u,
                transparent: true, depthWrite: false, depthTest: false
            }));
            anel.rotation.set(def.inclinacao[0] * RAD, def.inclinacao[2] || 0, def.inclinacao[1] * RAD);
            anel.renderOrder = 5;
            const gs = new THREE.BufferGeometry();
            gs.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
            gs.setAttribute('aAng', new THREE.BufferAttribute(new Float32Array(1), 1));
            const us = { ...u, uSize: { value: def.satelite }, uPonto: { value: 1 }, uTraco: { value: 0 } };
            const sat = new THREE.Points(gs, new THREE.ShaderMaterial({
                vertexShader: orbV, fragmentShader: orbF, uniforms: us,
                transparent: true, depthWrite: false, depthTest: false
            }));
            sat.frustumCulled = false;
            sat.renderOrder = 6;
            anel.add(sat);
            this.grupo.add(anel);
            this.aneis.push({ def, u, sat });
        }
    }

    /* arcos de luz de Brasília para outros pontos do mapa (decorativos, sem rótulo) */
    _arcos() {
        const pos = [], t = [], idx = [];
        const A = this.alvo;
        this.p.arcos.forEach(([lat, lon], k) => {
            const B = latLon(lat, lon);
            const ang = A.angleTo(B);
            const n = 96;
            for (let i = 0; i < n; i++) {
                for (const j of [i, i + 1]) {
                    const s = j / n;
                    const v = new THREE.Vector3().copy(A).multiplyScalar(Math.sin((1 - s) * ang))
                        .add(B.clone().multiplyScalar(Math.sin(s * ang))).divideScalar(Math.sin(ang));
                    v.normalize().multiplyScalar(1.004 + Math.sin(Math.PI * s) * ang * 0.16);
                    pos.push(v.x, v.y, v.z); t.push(s); idx.push(k);
                }
            }
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1));
        g.setAttribute('aArco', new THREE.Float32BufferAttribute(idx, 1));
        this.uArcos = { uTime: this.uTime, uAlpha: this.uAlpha, uIrisClaro: { value: this.cores.irisClaro }, uLatao: { value: this.cores.latao } };
        this.arcos = new THREE.LineSegments(g, new THREE.ShaderMaterial({
            vertexShader: arcV, fragmentShader: arcF, uniforms: this.uArcos,
            transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
        }));
        this.arcos.renderOrder = 4;
        this.terra.add(this.arcos);
    }

    /* cursor sobre o globo: ponto tocado em coordenadas da Terra (gira junto) */
    apontar(ndcX, ndcY, camera) {
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
        const o = ray.ray.origin, d = ray.ray.direction;
        const b = o.dot(d), c = o.dot(o) - 1, h = b * b - c;
        if (h < 0) { this.toque.alvo = 0; return false; }
        const p = o.clone().add(d.clone().multiplyScalar(-b - Math.sqrt(h)));
        this.terra.worldToLocal(p);
        this.toque.ponto.copy(p.normalize());
        this.toque.alvo = 1;
        return true;
    }
    soltar() { this.toque.alvo = 0; }

    /* Sol de verdade: ponto subsolar pela data (declinação + hora UTC) */
    sol(data) {
        const ini = Date.UTC(data.getUTCFullYear(), 0, 0);
        const dia = (data.getTime() - ini) / 86400000;
        const decl = -23.44 * Math.cos(TAU / 365 * (dia + 10));
        const horas = data.getUTCHours() + data.getUTCMinutes() / 60;
        const lon = -15 * (horas - 12);
        return latLon(decl, lon);
    }

    _marcador() {
        const g = new THREE.BufferGeometry();
        const v = this.alvo.clone().multiplyScalar(1.01);
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([v.x, v.y, v.z]), 3));
        this.uMarcador = { uTime: this.uTime, uDpr: this.uDpr, uSize: { value: this.cel ? 34 : 44 }, uIrisClaro: { value: this.cores.irisClaro }, uAlpha: this.uAlpha };
        this.marcador = new THREE.Points(g, new THREE.ShaderMaterial({
            vertexShader: marV, fragmentShader: marF, uniforms: this.uMarcador,
            transparent: true, depthWrite: false, depthTest: false
        }));
        this.marcador.frustumCulled = false;
        this.marcador.renderOrder = 7;
        this.terra.add(this.marcador);
    }

    /* gira a Terra para a longitude ficar de frente para a câmera (+z) */
    virarPara(lon) { this.giro.ang = (-90 - lon) * RAD; }

    adicionarEm(cena) { cena.add(this.estrelas); cena.add(this.grupo); }

    /* a foto do Caíque recorta o globo (o globo passa por trás dele) */
    usarSilhueta(textura) {
        this.uPontos.uSilhueta.value = textura;
        this.uPontos.uUsaSilhueta.value = textura ? 1 : 0;
    }

    arrastar(dx) { this.giro.vel += dx * this.p.arrasteSensibilidade; }

    /* posição do marcador na tela (px CSS) e se está de frente */
    projetarMarcador(camera, W, H) {
        const v = this.alvo.clone().multiplyScalar(1.01);
        this.terra.localToWorld(v);
        const n = v.clone().normalize();
        const frente = n.dot(camera.position.clone().sub(v).normalize());
        v.project(camera);
        return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, frente };
    }

    update(dt, { velocidade = 1, data = null } = {}) {
        this.uTime.value += dt;
        // 1 volta a cada p.voltaSegundos, mais o arraste com inércia
        this.giro.vel *= Math.exp(-dt * this.p.inercia);
        this.giro.ang += (TAU / this.p.voltaSegundos) * dt * velocidade + this.giro.vel * dt;
        this.terra.rotation.y = this.giro.ang;
        for (const { def, u, sat } of this.aneis) {
            u.uAng.value = (u.uAng.value + dt * TAU / def.voltaSegundos * (def.sentido || 1) + TAU) % TAU;
            const a = u.uAng.value, R = def.raio;
            sat.geometry.attributes.position.array.set([Math.cos(a) * R, 0, Math.sin(a) * R]);
            sat.geometry.attributes.position.needsUpdate = true;
            sat.geometry.attributes.aAng.array[0] = a;
            sat.geometry.attributes.aAng.needsUpdate = true;
        }
        // Sol pela hora real (objeto) e no mundo (para a atmosfera)
        if (data) {
            this.uSol.value.copy(this.sol(data));
            this.uSolW.value.copy(this.uSol.value).applyQuaternion(this.terra.getWorldQuaternion(new THREE.Quaternion()));
        }
        // toque do cursor com mola simples
        const m = this.uMouse.value;
        m.w += (this.toque.alvo - m.w) * Math.min(1, dt * 6);
        const k = Math.min(1, dt * 10);
        m.x += (this.toque.ponto.x - m.x) * k; m.y += (this.toque.ponto.y - m.y) * k; m.z += (this.toque.ponto.z - m.z) * k;
    }
}
