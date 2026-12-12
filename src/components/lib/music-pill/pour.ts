// Album covers, and one pouring in over another. The new one comes in behind a liquid edge: it swells
// where you pull it, bends what's behind it like the rim of a drop, and wobbles as it settles.

export type PourLook = { /** How much the rim bends what's behind it, how thick it is, and how much it splits the colours. */ bend: number; rim: number; split: number };
export type PourFrame = { from: number; to: number; /** 1: in from the right. -1: from the left. */ way: number; /** Where the edge is, from 1 (not started) to below 0 (done); how far it's swollen; and how far down. */ edge: number; swell: number; y: number };

const VERT = `#version 300 es
out vec2 v_uv; void main(){ vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); v_uv=vec2(v.x,1.-v.y); gl_Position=vec4(v*2.-1.,0.,1.); }`;
const FRAG = `#version 300 es
precision highp float; in vec2 v_uv; out vec4 o; uniform sampler2D u_a,u_b; uniform float u_way,u_edge,u_swell,u_y,u_px,u_bend,u_rim,u_split;
void main(){
  vec2 p=v_uv; if(u_way<0.) p.x=1.-p.x;
  float q=(p.y-u_y)/.3, g=u_swell*exp(-q*q), x=u_edge-g, slope=2.*g*q/.3, len=sqrt(1.+slope*slope), d=(p.x-x)/len; vec2 n=vec2(1.,-slope)/len;
  float go=clamp(1.-u_edge,0.,1.);
  // the old one: pushed along a little, and in the new one's shadow
  vec2 ua=p; ua.x+=go*.1; vec3 a=texture(u_a,vec2(u_way<0.?1.-ua.x:ua.x,ua.y)).rgb; a*=1.-.5*exp(min(d,0.)/.055)*smoothstep(1.015,.93,x)-.25*go;
  // the new one: through the rim
  float t=clamp(d/(.16*u_rim),0.,1.), curve=pow(1.-t,2.4); vec3 b;
  for(int k=0;k<3;k++){ vec2 ub=p+n*curve*(.17+float(k-1)*.022*u_split)*u_bend; ub.x-=(1.-go)*.08; ub=.5+(ub-.5)*(1.-.07*(1.-go)); b[k]=texture(u_b,vec2(u_way<0.?1.-ub.x:ub.x,ub.y))[k]; }
  b+=(.5*exp(-pow((d-.011)/.0075,2.))+.2*curve)*(.55+.45*-n.y+.2); b*=1.-.14*smoothstep(.0,.5,t)*(1.-smoothstep(.5,1.,t));
  o=vec4(mix(a,b,smoothstep(-u_px,u_px,d)),1.);
}`;

export function createPour(canvas: HTMLCanvasElement, covers: string[], ready: () => void) {
  const g = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!g) return null;
  const p = g.createProgram()!;
  for (const [type, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? "shader");
    g.attachShader(p, s);
  }
  g.linkProgram(p);
  const at = new Map<string, WebGLUniformLocation | null>();
  const u = (n: string) => { if (!at.has(n)) at.set(n, g.getUniformLocation(p, n)); return at.get(n)!; };
  const vao = g.createVertexArray();
  let gone = false, left = covers.length;
  const pictures = covers.map((src) => {
    const tex = g.createTexture()!, img = new Image();
    g.bindTexture(g.TEXTURE_2D, tex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([40, 40, 44, 255]));
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (gone) return;
      g.bindTexture(g.TEXTURE_2D, tex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img);
      g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.MIRRORED_REPEAT);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.MIRRORED_REPEAT);
      if (!--left) ready();
    };
    img.src = src;
    return tex;
  });
  return {
    frame(f: PourFrame, l: PourLook, size: number) {
      const W = Math.round(size * Math.min(2, window.devicePixelRatio || 1));
      if (canvas.width !== W) canvas.width = canvas.height = W;
      g.viewport(0, 0, W, W);
      g.useProgram(p);
      g.bindVertexArray(vao);
      g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, pictures[f.to]); g.uniform1i(u("u_b"), 1);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, pictures[f.from]); g.uniform1i(u("u_a"), 0);
      const ones: Record<string, number> = { u_way: f.way, u_edge: f.edge, u_swell: f.swell, u_y: f.y, u_px: 1 / W, u_bend: l.bend, u_rim: l.rim, u_split: l.split };
      for (const k in ones) g.uniform1f(u(k), ones[k]);
      g.drawArrays(g.TRIANGLES, 0, 3);
    },
    destroy() { gone = true; pictures.forEach((t) => g.deleteTexture(t)); g.deleteProgram(p); g.deleteVertexArray(vao); },
  };
}
