// A little WebGL2: full-screen passes into float textures.
export function studio(width, height) {
  const gl = new OffscreenCanvas(width, height).getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
  if (!gl.getExtension("EXT_color_buffer_float") || !gl.getExtension("OES_texture_float_linear")) throw new Error("float textures missing");
  const vertex = "#version 300 es\nout vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}";
  const shader = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = (body) => {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vertex));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, `#version 300 es\nprecision highp float;precision highp sampler2D;in vec2 uv;out vec4 color;\n${body}`));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  const texture = (w, h, data = null) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (data && !ArrayBuffer.isView(data)) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, data); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); }
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, data && !ArrayBuffer.isView(data) ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    return { t, w, h };
  };
  const target = (w, h) => {
    const tex = texture(w, h), f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.t, 0);
    return { ...tex, f };
  };
  const pass = (p, out, values = {}) => {
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out?.f ?? null);
    gl.viewport(0, 0, out?.w ?? width, out?.h ?? height);
    let unit = 0;
    for (const [name, v] of Object.entries(values)) {
      const at = gl.getUniformLocation(p, name);
      if (v?.t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.t); gl.uniform1i(at, unit++); }
      else if (Array.isArray(v)) gl[`uniform${v.length}f`](at, ...v);
      else gl.uniform1f(at, v);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const pixels = () => {
    const out = new Uint8Array(width * height * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  };
  return { program, texture, target, pass, pixels };
}

// Colours shared by every scene.
export const PAGE = { dark: [13 / 255, 17 / 255, 23 / 255], light: [1, 1, 1] };

// Soap-film interference, light through a prism and a few small helpers.
export const GLSL = `
const float TAU=6.2831853;
float bump(float x,float w){return exp(-x*x/(w*w));}
float sat(float x){return clamp(x,0.,1.);}
vec3 film(float cosine,float nm){float inside=sqrt(1.-(1.-cosine*cosine)/2.1);vec3 s=sin(TAU*1.45*nm*inside/vec3(615.,545.,455.));return s*s;}
// The same film, calmed down: less green, never fully saturated.
vec3 oil(float cosine,float nm){vec3 c=film(cosine,nm)*vec3(1.,.80,1.);return mix(c,vec3(dot(c,vec3(.3,.45,.25))),.30);}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
vec3 tone(vec3 c){return 1.-exp(-c);}
vec3 srgb(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
vec3 hot(float light){return mix(vec3(1.,.97,.92),vec3(1.,.42,.05),light);}
// Light falling apart into colour behind its front: gold, magenta, violet, blue.
vec3 comet(float x,float light){
  if(x<-.2)return vec3(0);
  vec3 c=mix(hot(light),vec3(1.,.55,.16),smoothstep(.1,.55,x));
  c=mix(c,vec3(.98,.13,.42),smoothstep(.45,1.15,x));c=mix(c,vec3(.42,.12,1.),smoothstep(1.1,2.,x));c=mix(c,vec3(.05,.25,.95),smoothstep(1.9,3.,x));
  return c*exp(-max(x,0.)*.72)*smoothstep(-.1,.05,x);
}
// A dark studio with a few long soft boxes; one of them drifts across once per loop.
vec3 room(vec3 d,float t,float light){
  float turn=atan(d.x,d.z)/TAU,up=d.y;
  float drift=fract(turn-t+.5)-.5;
  vec3 night=vec3(.03,.036,.05)+vec3(.10,.12,.16)*smoothstep(-.3,1.,up);
  night+=vec3(1.9,2.,2.2)*smoothstep(.62,.7,up)*smoothstep(.97,.9,up)*smoothstep(.36,.2,abs(turn));
  night+=vec3(3.4,3.3,3.2)*smoothstep(.028,.012,abs(drift))*smoothstep(-.55,-.2,up)*smoothstep(.75,.4,up);
  night+=vec3(.55,.7,1.)*smoothstep(.05,.02,abs(abs(turn)-.27))*smoothstep(-.8,.1,up);
  vec3 day=mix(vec3(.18,.19,.23),vec3(1.05),smoothstep(-.5,.75,up));
  day+=1.6*smoothstep(.028,.012,abs(drift))*smoothstep(-.6,-.2,up)*smoothstep(.8,.4,up);
  day*=1.-.88*smoothstep(.055,.03,abs(abs(turn)-.2));day+=1.2*smoothstep(.6,.72,up);
  return mix(night,day,light);
}
`;
