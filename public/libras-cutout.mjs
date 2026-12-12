const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
export function keyAlpha(r,g,b,mode,key=[119,128,134]){
  return mode==='sampled'?smooth(10,38,Math.hypot(r-key[0],g-key[1],b-key[2])):1-smooth(12,62,b-Math.max(r,g));
}
const VERTEX=`attribute vec2 position; varying vec2 uv; void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`;
const FRAGMENT=`precision highp float;
uniform sampler2D frame; uniform vec2 stepSize; uniform vec3 background; uniform float mode;
varying vec2 uv;
float mask(vec2 p){vec3 c=texture2D(frame,p).rgb;return mode>.5?smoothstep(10./255.,38./255.,distance(c,background)):1.-smoothstep(12./255.,62./255.,c.b-max(c.r,c.g));}
void main(){
  vec2 dx=vec2(stepSize.x,0.),dy=vec2(0.,stepSize.y);
  vec3 original=texture2D(frame,uv).rgb;
  vec3 neighbors=(texture2D(frame,uv-dx).rgb+texture2D(frame,uv+dx).rgb+texture2D(frame,uv-dy).rgb+texture2D(frame,uv+dy).rgb)*.25;
  vec3 color=clamp(original+.22*(original-neighbors),0.,1.);
  float a=(mask(uv)*4.+mask(uv-dx)+mask(uv+dx)+mask(uv-dy)+mask(uv+dy))*.125;
  if(mode>.5)color=clamp((color-background*(1.-a))/max(a,.05),0.,1.);
  else color.b-=max(0.,color.b-max(color.r,color.g))*(1.-a*.35);
  a*=smoothstep(0.,55./1080.,uv.y);
  gl_FragColor=vec4(color*a,a);
}`;
function gpuCutout(){
  const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true,antialias:false});
  if(!gl)return null;
  function shader(type,source){const value=gl.createShader(type);gl.shaderSource(value,source);gl.compileShader(value);if(!gl.getShaderParameter(value,gl.COMPILE_STATUS))throw Error('shader');return value}
  const program=gl.createProgram(),vertex=shader(gl.VERTEX_SHADER,VERTEX),fragment=shader(gl.FRAGMENT_SHADER,FRAGMENT);
  gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('program');
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const position=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  const uniforms=Object.fromEntries(['frame','stepSize','background','mode'].map(name=>[name,gl.getUniformLocation(program,name)]));
  return {
    draw(video,mode,key){
      if(gl.isContextLost())throw Error('gpu-context-lost');
      const width=Math.min(640,video.videoWidth),height=Math.round(width*video.videoHeight/video.videoWidth);
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
      gl.viewport(0,0,width,height);gl.useProgram(program);gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);
      gl.uniform1i(uniforms.frame,0);gl.uniform2f(uniforms.stepSize,1/width,1/height);gl.uniform3f(uniforms.background,...key.map(v=>v/255));gl.uniform1f(uniforms.mode,mode==='sampled'?1:0);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return canvas;
    },
    close(){gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(vertex);gl.deleteShader(fragment);gl.getExtension('WEBGL_lose_context')?.loseContext()}
  };
}
export function createCutout(){
  let gpu;try{gpu=gpuCutout()}catch{gpu=null}
  const sample=document.createElement('canvas');sample.width=sample.height=2;const sampler=sample.getContext('2d',{willReadFrequently:true});
  const cpu=document.createElement('canvas'),ctx=cpu.getContext('2d',{willReadFrequently:true});
  const keys=new Map();
  function background(video,sign){
    if(keys.has(sign.video))return keys.get(sign.video);
    sampler.drawImage(video,0,0,24,24,0,0,2,2);const data=sampler.getImageData(0,0,2,2).data,key=[0,0,0];
    for(let i=0;i<4;i++)for(let c=0;c<3;c++)key[c]+=data[i*4+c]/4;
    keys.set(sign.video,key);return key;
  }
  function drawCPU(video,mode,key){
    const width=Math.min(mode==='sampled'?320:240,video.videoWidth),height=Math.round(width*video.videoHeight/video.videoWidth);
    if(cpu.width!==width||cpu.height!==height){cpu.width=width;cpu.height=height}
    ctx.clearRect(0,0,width,height);ctx.drawImage(video,0,0,width,height);
    const image=ctx.getImageData(0,0,width,height),p=image.data,original=new Uint8ClampedArray(p),mask=new Float32Array(width*height);
    for(let i=0;i<mask.length;i++)mask[i]=keyAlpha(p[i*4],p[i*4+1],p[i*4+2],mode,key);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=y*width+x,k=i*4;let total=mask[i]*4,n=4,rgb=[0,0,0],neighbors=0;
      for(const j of [i-1,i+1,i-width,i+width])if(j>=0&&j<mask.length&&Math.abs(j%width-x)<=1){total+=mask[j];n++;neighbors++;for(let c=0;c<3;c++)rgb[c]+=original[j*4+c]}
      const a=total/n;
      for(let c=0;c<3;c++){
        const sharp=original[k+c]+.22*(original[k+c]-rgb[c]/Math.max(1,neighbors));
        p[k+c]=mode==='sampled'?(sharp-key[c]*(1-a))/Math.max(.05,a):sharp;
      }
      if(mode!=='sampled')p[k+2]-=Math.max(0,p[k+2]-Math.max(p[k],p[k+1]))*(1-a*.35);
      p[k+3]=255*a*(1-smooth(height-55*height/1080,height,y+.5));
    }
    ctx.putImageData(image,0,0);return cpu;
  }
  return {
    draw(video,sign){
      const mode=sign.source==='vlibras'?'sampled':'blue',key=mode==='sampled'?background(video,sign):[0,0,0];
      if(gpu)try{return gpu.draw(video,mode,key)}catch{gpu.close();gpu=null}
      return drawCPU(video,mode,key);
    },
    close(){gpu?.close();keys.clear()}
  };
}
