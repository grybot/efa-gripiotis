/**
 * "Tide" — a WebGL transition between photographs.
 * The next figure washes in beneath a rising, refracting waterline, with a
 * drawn crest line and foam, the way the sea is drawn elsewhere on the site.
 * Progress is driven by scroll (scrubbed), so the tide also ebbs back.
 */

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uA;
uniform sampler2D uB;
uniform vec2 uRes;
uniform vec2 uSizeA;
uniform vec2 uSizeB;
uniform float uP;
uniform float uT;
uniform vec3 uBg;
uniform vec3 uFoam;
uniform vec3 uSea;
uniform float uInset;
uniform float uFeather;
uniform float uClear;

vec2 contain(vec2 uv, vec2 img) {
  float ca = uRes.x / uRes.y;
  float ia = img.x / img.y;
  vec2 s = ca > ia ? vec2(ca / ia, 1.0) : vec2(1.0, ia / ca);
  return (uv - 0.5) * s * uInset + 0.5;
}
vec4 photo(sampler2D t, vec2 uv, vec2 size) {
  vec2 c = contain(uv, size);
  float edge = min(min(c.x, 1.0 - c.x), min(c.y, 1.0 - c.y));
  if (edge < 0.0) return vec4(uBg, 1.0 - uClear);
  vec4 px = texture2D(t, vec2(c.x, 1.0 - c.y));
  float a = px.a * (uFeather > 0.0 ? smoothstep(0.0, uFeather, edge) : 1.0);
  // clear canvas: keep the cut-out's own alpha; opaque: melt into the backdrop
  return uClear > 0.5 ? vec4(px.rgb, a) : vec4(mix(uBg, px.rgb, a), 1.0);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec2 uv = vUv;
  float p = uP;
  float live = smoothstep(0.0, 0.12, p) * smoothstep(1.0, 0.88, p);

  // the waterline rises from below the frame to above it, rolling as it goes
  float level = mix(-0.22, 1.22, p);
  float swell = 0.05 * sin(uv.x * 7.0 + uT * 1.4 + p * 5.0)
              + 0.022 * sin(uv.x * 19.0 - uT * 2.1)
              + 0.035 * (noise(vec2(uv.x * 5.0, uT * 0.45)) - 0.5);
  float front = level + swell * live;
  float d = front - uv.y; // > 0 : under water → the new figure

  // refraction near the crest
  float near = exp(-abs(d) * 16.0) * live;
  vec2 bend = vec2(sin(uv.y * 70.0 - uT * 3.5) * 0.005, cos(uv.x * 54.0 + uT * 2.6) * 0.008) * near;

  // the new figure floats up with the tide; the old one is lifted away
  vec4 a = photo(uA, uv + bend * 1.4 + vec2(0.0, -p * 0.035), uSizeA);
  vec4 b = photo(uB, uv + bend + vec2(0.0, (1.0 - p) * 0.05), uSizeB);

  vec4 col = mix(a, b, smoothstep(-0.0035, 0.0035, d));

  // translucent body of water just under the crest
  float body = smoothstep(0.0, 0.03, d) * (1.0 - smoothstep(0.03, 0.18, d));
  col.rgb = mix(col.rgb, uSea, body * 0.1 * live);
  col.a = max(col.a, body * 0.12 * live);

  // foam, broken by noise
  float foam = smoothstep(0.028, 0.0, abs(d - 0.012)) * noise(vec2(uv.x * 46.0, uT * 1.3 + uv.y * 9.0));
  float f = clamp(foam * 1.4, 0.0, 1.0) * 0.8 * live;
  col.rgb = mix(col.rgb, uFoam, f);
  col.a = max(col.a, f);

  // the drawn crest line, in the same Aegean ink as the hero sea
  float line = smoothstep(0.0032, 0.0008, abs(d));
  col.rgb = mix(col.rgb, uSea, line * live);
  col.a = max(col.a, line * live);

  gl_FragColor = col;
}`;

const hex = (h: string) => {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export interface TideOptions {
  /** backdrop colour behind (and around) the photographs */
  bg?: string;
  /** >1 shrinks the photo inside the canvas */
  inset?: number;
  /** edge feather (0 = none), as a share of the photo */
  feather?: number;
  /** transparent canvas: cut-outs keep their alpha over the page */
  clear?: boolean;
}

export class Tide {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private tex: WebGLTexture[] = [];
  private size: [number, number][] = [];
  private a = 0;
  private b = 1;
  private p = 0;
  private t = 0;
  private dirty = true;
  visible = false;

  /** returns null when WebGL is unavailable, so callers keep the CSS fallback */
  static create(host: HTMLElement, sources: string[], opts: TideOptions = {}) {
    try {
      return new Tide(host, sources, opts);
    } catch {
      return null;
    }
  }

  private constructor(host: HTMLElement, sources: string[], opts: TideOptions) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'tide-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    const gl = this.canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, alpha: !!opts.clear });
    if (gl) gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    if (!gl) throw new Error('no webgl');
    this.gl = gl;

    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    for (const n of ['uA', 'uB', 'uRes', 'uSizeA', 'uSizeB', 'uP', 'uT', 'uBg', 'uFoam', 'uSea', 'uInset', 'uFeather', 'uClear']) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }
    gl.uniform1i(this.u.uA, 0);
    gl.uniform1i(this.u.uB, 1);
    const css = getComputedStyle(document.documentElement);
    gl.uniform3fv(this.u.uBg, hex(opts.bg ?? '#f6f5f2'));
    gl.uniform1f(this.u.uInset, opts.inset ?? 1.04);
    gl.uniform1f(this.u.uFeather, opts.feather ?? 0.07);
    gl.uniform1f(this.u.uClear, opts.clear ? 1 : 0);
    gl.clearColor(0, 0, 0, 0);
    gl.uniform3fv(this.u.uFoam, hex(css.getPropertyValue('--paper-hi').trim() || '#f6f0e4'));
    gl.uniform3fv(this.u.uSea, hex(css.getPropertyValue('--aegean').trim() || '#2d5b88'));

    sources.forEach((src, i) => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([245, 244, 241, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      this.tex[i] = t;
      this.size[i] = [1, 1];
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      img.decode().then(
        () => {
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          this.size[i] = [img.naturalWidth, img.naturalHeight];
          this.dirty = true;
        },
        () => {},
      );
    });

    host.appendChild(this.canvas);
    new ResizeObserver(() => this.resize()).observe(host);
    new IntersectionObserver(([e]) => (this.visible = e.isIntersecting)).observe(host);
    this.resize();
  }

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.dirty = true;
  }

  /** show figure a, washing into figure b by p ∈ [0,1] */
  set(a: number, b: number, p: number) {
    if (a === this.a && b === this.b && Math.abs(p - this.p) < 1e-4) return;
    this.a = a;
    this.b = b;
    this.p = p;
    this.dirty = true;
  }

  tick(dt: number) {
    this.t += dt;
    const moving = this.p > 0.001 && this.p < 0.999;
    if (!this.visible || (!this.dirty && !moving)) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.a]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.b]);
    gl.uniform2f(this.u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.u.uSizeA, this.size[this.a][0], this.size[this.a][1]);
    gl.uniform2f(this.u.uSizeB, this.size[this.b][0], this.size[this.b][1]);
    gl.uniform1f(this.u.uP, this.p);
    gl.uniform1f(this.u.uT, this.t);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.dirty = false;
  }
}
