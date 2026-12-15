// The goo: a puffy star and the bubbles coming out of it, all one liquid. Bubbles run together
// with whatever's near, and go from thick gold to clear soap as they get away.

export const MOST = 40;
/** x, y, how big, and how clear, from 0 (gold) to 1 (soap). */
export type Ball = [x: number, y: number, r: number, film: number];
export type GooColors = { light: number[]; mid: number[]; dark: number[]; night: boolean };

const VERT = `#version 300 es
void main(){ vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,0.,1.); }`;
const FRAG = `#version 300 es
precision highp float; out vec4 o;
uniform vec2 u_size; uniform float u_dpr,u_t,u_goo,u_star,u_turn,u_night; uniform vec2 u_at,u_squash; uniform vec4 u_balls[${MOST}]; uniform int u_n; uniform vec3 u_light,u_mid,u_dark;
float star(vec2 p,float r,float rf){ const vec2 a=vec2(.809016994,-.587785252),b=vec2(-a.x,a.y); p.x=abs(p.x); p-=2.*max(dot(a,p),0.)*a; p-=2.*max(dot(b,p),0.)*b; p.x=abs(p.x); p.y-=r; vec2 k=rf*vec2(-a.y,a.x)-vec2(0.,1.); float h=clamp(dot(p,k)/dot(k,k),0.,r); return length(p-k*h)*sign(p.y*k.x-p.x*k.y); }
float film;
float map(vec2 p){
  vec2 q=p-u_at; q.y=-q.y; q/=u_squash; float c=cos(u_turn),s=sin(u_turn); q=mat2(c,-s,s,c)*q;
  float R=u_star, d=star(q,R*.82,.5)-R*.19;
  float w=exp(-max(d,0.)/10.)*1.4, f=0.;
  for(int i=0;i<u_n;i++){
    vec4 b=u_balls[i]; float e=length(p-b.xy)-b.z;
    if(e<90.){ float k=u_goo*mix(1.,.55,b.w)*smoothstep(0.,14.,b.z); k=max(k,.01); float h=max(k-abs(d-e),0.)/k; d=min(d,e)-h*h*h*k/6.; }
    float g=exp(-max(e,-18.)/7.); w+=g; f+=g*b.w;
  }
  film=f/w; return d;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,u_size.y*u_dpr-gl_FragCoord.y)/u_dpr;
  float d=map(p); float f=film;
  if(d>1.5){ o=vec4(0.); return; }
  float a=map(p+vec2(.75,0.)), b=map(p+vec2(0.,.75));
  vec2 g=normalize(vec2(a-d,b-d)+1e-5);
  float cover=smoothstep(.7,-.7,d);
  // thick: a soft dome, lit from above
  float t=clamp(-d/24.,0.,1.), z=sqrt(max(0.,1.-(1.-t)*(1.-t)));
  vec3 N=normalize(vec3(g*(1.-t),z+.04)); vec3 L=normalize(vec3(-.4,-.75,.6)), H=normalize(L+vec3(0.,0.,1.));
  float nl=dot(N,L);
  vec3 gold=mix(u_dark,u_mid,smoothstep(-.35,.5,nl)); gold=mix(gold,u_light,smoothstep(.35,.95,nl));
  gold+=.55*pow(max(0.,dot(N,H)),60.)+.35*smoothstep(.93,.99,dot(N,normalize(vec3(-.5,-.62,.62))));
  gold+=u_light*.28*smoothstep(.1,.9,g.y*(1.-t))*(1.-t);
  // thin: soap
  float edge=pow(1.-clamp(-d/26.,0.,1.),2.6), ang=atan(g.y,g.x);
  vec3 soap=.5+.5*cos(6.283*(vec3(0.,.33,.67)+ang*.15915+(-d)*.028+u_t*.07));
  soap=mix(soap,vec3(1.),u_night>.5?.15:.02); soap=mix(soap,u_mid,.18);
  float glint=smoothstep(.8,.98,dot(g,normalize(vec2(-.6,-.8))))*smoothstep(0.,-3.,d)*smoothstep(-11.,-5.,d)+.5*smoothstep(.86,.99,dot(g,normalize(vec2(.6,.8))))*smoothstep(0.,-3.,d)*smoothstep(-9.,-4.,d);
  float sa=clamp(.07+edge*.62+glint*.8,0.,1.); vec3 sc=mix(soap,vec3(1.),clamp(glint,0.,1.));
  float k=smoothstep(.08,.92,f);
  vec3 col=mix(gold,sc*sa,k); float al=mix(1.,sa,k);
  o=vec4(col,al)*cover;
}`;

export function createGoo(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, alpha: true });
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
  const data = new Float32Array(MOST * 4);
  return {
    draw(w: number, h: number, t: number, star: { x: number; y: number; r: number; turn: number; sx: number; sy: number }, balls: Ball[], goo: number, c: GooColors) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      g.viewport(0, 0, canvas.width, canvas.height);
      const n = Math.min(MOST, balls.length);
      for (let i = 0; i < n; i++) data.set(balls[i], i * 4);
      g.useProgram(p);
      g.uniform2f(u("u_size"), canvas.width / dpr, canvas.height / dpr); g.uniform1f(u("u_dpr"), dpr); g.uniform1f(u("u_t"), t); g.uniform1f(u("u_goo"), goo);
      g.uniform2f(u("u_at"), star.x, star.y); g.uniform1f(u("u_star"), star.r); g.uniform1f(u("u_turn"), star.turn); g.uniform2f(u("u_squash"), star.sx, star.sy);
      g.uniform4fv(u("u_balls"), data); g.uniform1i(u("u_n"), n); g.uniform1f(u("u_night"), c.night ? 1 : 0);
      g.uniform3fv(u("u_light"), c.light); g.uniform3fv(u("u_mid"), c.mid); g.uniform3fv(u("u_dark"), c.dark);
      g.drawArrays(g.TRIANGLES, 0, 3);
    },
    destroy() { g.deleteProgram(p); },
  };
}
