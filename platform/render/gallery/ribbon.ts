// A curved strip in front of a perspective camera. Each image occupies one arc.
export function createRibbon(canvas: HTMLCanvasElement, images: HTMLImageElement[], fallback: () => void) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, depth: false });
  if (!gl) return null;
  const program = gl.createProgram();
  if (!program) return null;
  const textures = new Map<number, WebGLTexture>();
  const buffer = gl.createBuffer();
  let stopped = false;
  function dispose() {
    if (stopped || !gl) return;
    stopped = true;
    canvas.removeEventListener('webglcontextlost', fallback);
    textures.forEach(texture => gl.deleteTexture(texture));
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  }
  function shader(type: number, code: string) {
    if (!gl || !program) return;
    const s = gl.createShader(type);
    if (!s) return;
    gl.shaderSource(s, code);
    gl.compileShader(s);
    gl.attachShader(program,s);
    gl.deleteShader(s);
  }
  shader(gl.VERTEX_SHADER, `
    attribute vec2 uv;
    uniform vec2 size;
    uniform float offset, arc, tilt;
    varying vec2 tex;
    void main(){
      tex=uv;
      float angle=(offset+(uv.x-.5)*.986)*arc;
      float x=sin(angle)/arc;
      float y=(.5-uv.y)*.5625;
      float depth=cos(angle);
      gl_Position=vec4(x*size.x,(y+x*tilt)*size.y,0.,depth);
    }`);
  shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D photo;
    uniform vec2 crop;
    uniform float dim;
    varying vec2 tex;
    void main(){
      vec2 p=abs(tex-.5)*vec2(1.,.5625)-vec2(.481,.26225);
      float d=length(max(p,0.))-.019;
      vec3 col=texture2D(photo,(tex-.5)*crop+.5).rgb*dim;
      col=mix(col,vec3(.85),.32*smoothstep(-.002,0.,d));
      float a=1.-smoothstep(-.001,0.,d);
      gl_FragColor=vec4(col*a,a);
    }`);
  gl.linkProgram(program);
  if (!buffer || !gl.getProgramParameter(program,gl.LINK_STATUS)) { dispose(); return null; }
  gl.useProgram(program);
  const coords=[];
  for(let i=0;i<=80;i++) coords.push(i/80,0,i/80,1);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(coords),gl.STATIC_DRAW);
  const uv=gl.getAttribLocation(program,'uv');
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);
  const loc=(name:string)=>gl.getUniformLocation(program,name);
  const crop=loc('crop'), size=loc('size'), offset=loc('offset'), arc=loc('arc'), dim=loc('dim'), tilt=loc('tilt');
  canvas.addEventListener('webglcontextlost',fallback);
  let frameWidth=0, angle=0;
  function draw(position:number, motion:number){
    if (!gl || stopped) return false;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h) return false;
    const dpr=Math.min(devicePixelRatio,2,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)/Math.max(w,h));
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      gl.viewport(0,0,canvas.width,canvas.height);
    }
    const width=Math.min(w*(w<700?.78:.464),h*1.35);
    frameWidth=width*(1-.12*Math.abs(motion));
    angle=Math.min(.91,(1.57+.32*Math.abs(motion))*frameWidth/w);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(size,2*frameWidth/w,2*frameWidth/h);
    gl.uniform1f(arc,angle);
    gl.uniform1f(tilt,motion*.045);
    const count=images.length,center=Math.round(position);
    const used=new Set<number>();
    for(let i=center-2;i<=center+2;i++){
      const index=((i%count)+count)%count;
      const image=images[index];
      if(!image.complete||!image.naturalWidth) return false;
      used.add(index);
      if(!textures.has(index)){
        const tex=gl.createTexture();
        if(!tex||Math.max(image.naturalWidth,image.naturalHeight)>gl.getParameter(gl.MAX_TEXTURE_SIZE))return false;
        textures.set(index,tex);
        gl.bindTexture(gl.TEXTURE_2D,tex);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        try { gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image); }
        catch { dispose();return false; }
      }
      const dx=i-position;
      if(Math.abs(dx)>.51+Math.atan(angle*w/(2*frameWidth))/angle)continue;
      gl.bindTexture(gl.TEXTURE_2D,textures.get(index)!);
      const ratio=(image.naturalWidth/image.naturalHeight)/(16/9);
      gl.uniform2f(crop,Math.min(1,1/ratio),Math.min(1,ratio));
      gl.uniform1f(offset,dx);
      gl.uniform1f(dim,1-.34*Math.min(1,dx*dx));
      gl.drawArrays(gl.TRIANGLE_STRIP,0,162);
    }
    textures.forEach((tex,i)=>{if(!used.has(i)){gl.deleteTexture(tex);textures.delete(i)}});
    return true;
  }
  function hit(x:number,y:number){
    const t=Math.atan(x*angle/frameWidth);
    return Math.abs(y)*Math.cos(t)>frameWidth*.28125?null:Math.round(t/angle);
  }
  return {draw,dispose,hit};
}
