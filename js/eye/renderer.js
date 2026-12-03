import { createContext, createProgram, createTarget, resizeTarget, createTexture, draw, uploadImage } from '../gl/gl.js';
import { BAKE_IRIS, BAKE_SCLERA, EYE, POST } from './shaders.js';

export const IRIS_FIBERS = 280;
const BAKE_SIZE = 1024;

// Desenha o olho numa resolução reduzida e faz upscale no passe final.
export class EyeRenderer {
    constructor(canvas, { preserve = false } = {}) {
        this.canvas = canvas;
        this.gl = createContext(canvas, { preserveDrawingBuffer: preserve });
        this.scale = 1;
        this.ready = false;
    }

    get supported() { return !!this.gl; }

    async init() {
        const gl = this.gl;
        const [bakeIris, bakeSclera, eye, post] = await Promise.all([
            createProgram(gl, BAKE_IRIS),
            createProgram(gl, BAKE_SCLERA),
            createProgram(gl, EYE),
            createProgram(gl, POST)
        ]);
        this.eye = eye;
        this.post = post;

        // Texturas procedurais assadas uma única vez
        this.iris = createTarget(gl, BAKE_SIZE, BAKE_SIZE, { mip: true, wrapS: gl.REPEAT });
        gl.useProgram(bakeIris.prog);
        gl.uniform1f(bakeIris.uniforms.uFibers, IRIS_FIBERS);
        draw(gl, this.iris, BAKE_SIZE, BAKE_SIZE);
        gl.bindTexture(gl.TEXTURE_2D, this.iris.tex);
        gl.generateMipmap(gl.TEXTURE_2D);

        this.sclera = createTarget(gl, BAKE_SIZE, BAKE_SIZE, { mip: true, wrapS: gl.REPEAT });
        gl.useProgram(bakeSclera.prog);
        draw(gl, this.sclera, BAKE_SIZE, BAKE_SIZE);
        gl.bindTexture(gl.TEXTURE_2D, this.sclera.tex);
        gl.generateMipmap(gl.TEXTURE_2D);

        gl.deleteProgram(bakeIris.prog);
        gl.deleteProgram(bakeSclera.prog);

        this.screen = createTexture(gl, 1, 1);
        this.frame = createTarget(gl, 2, 2);
        this.ready = true;
    }

    setScreen(source) { uploadImage(this.gl, this.screen, source); }

    resize(cssW, cssH, dpr, scale) {
        this.scale = scale;
        const w = Math.max(2, Math.round(cssW * dpr));
        const h = Math.max(2, Math.round(cssH * dpr));
        if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
        }
        this.frame = resizeTarget(this.gl, this.frame, Math.round(w * scale), Math.round(h * scale));
    }

    get bufferSize() { return [this.frame.w, this.frame.h]; }

    render(s) {
        const gl = this.gl;
        const u = this.eye.uniforms;
        gl.useProgram(this.eye.prog);
        gl.uniform2f(u.uRes, this.frame.w, this.frame.h);
        gl.uniform1f(u.uTime, s.time);
        gl.uniform2f(u.uOffset, s.offset[0], s.offset[1]);
        gl.uniform1f(u.uRs, s.radius);
        gl.uniformMatrix3fv(u.uRot, false, s.rot);
        gl.uniform2f(u.uLightP, s.light[0], s.light[1]);
        gl.uniform1f(u.uLightI, s.lightI);
        gl.uniform1f(u.uPupil, s.pupil);
        gl.uniform1f(u.uIOR, s.ior);
        gl.uniform1f(u.uHue, s.hue);
        gl.uniform1f(u.uVessels, s.vessels);
        gl.uniform1f(u.uCorneaR, s.corneaR);
        gl.uniform1f(u.uScreenMix, s.screenMix);
        gl.uniform1f(u.uBlink, s.blink || 0);
        gl.uniform1f(u.uLidLook, s.lidLook || 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.iris.tex); gl.uniform1i(u.uIris, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.sclera.tex); gl.uniform1i(u.uSclera, 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.screen); gl.uniform1i(u.uScreen, 2);
        draw(gl, this.frame, this.frame.w, this.frame.h);

        const p = this.post.uniforms;
        gl.useProgram(this.post.prog);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.frame.tex); gl.uniform1i(p.uSrc, 0);
        gl.uniform2f(p.uRes, this.canvas.width, this.canvas.height);
        gl.uniform1f(p.uTime, s.time);
        gl.uniform1f(p.uGrain, s.grain);
        gl.uniform1f(p.uBlur, s.blur);
        gl.uniform1f(p.uNoise, s.noise);
        draw(gl, null, this.canvas.width, this.canvas.height);
    }
}
