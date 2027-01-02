import {seaShader} from './sea.mjs';
import {landscapeShader} from './landscape.mjs';
import {contactMap,meadowMesh,paintGrass} from './meadow.mjs';
import {interiorShader} from './interior-shader.mjs';
import {Mesh,unit,cross,sub,dot,lerp,smooth} from '../lib/geometry.mjs';
import {vegetation} from '../lib/vegetation.mjs';
import {bindFoliage,foliageVS,foliageFS} from './foliage.mjs';

const header=`#version 300 es
precision highp float;
uniform vec3 eye, rightV, upV, forwardV, sun, lightX, lightY, haze, zenith, warm;
uniform float tm, daylight, night, realistic;
uniform vec3 chamber, axes;
vec3 roomLocal(vec3 p){
  vec3 v=p-chamber;
  v.xz=mat2(axes.x,axes.y,-axes.y,axes.x)*v.xz;
  return v;
}
uniform vec2 lens;
uniform sampler2D heights;
uniform highp sampler2DShadow shade;
vec3 shadowCoord(vec3 p){
  return vec3(dot(p,lightX),dot(p,lightY),-dot(p,sun)*.64)/136.+.5;
}
float hash(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;
// A small field of local particles. Positions are evaluated in world metres,
// projected and depth-tested like the island, so a roof can hide a snowflake.
const driftVS=header+`
uniform int climate;
uniform float screenH;
out vec4 tint;
void main(){
  float i=float(gl_VertexID),a=hash(vec2(i,.14)),b=hash(vec2(i,.73)),c=hash(vec2(i,4.1));
  bool winter=climate==3;
  bool glow=climate==1;
  vec3 p;
  p.xz=vec2(a,c)*100.-50.;
  float sway=tm*(.42+.26*c)+a*72.;
  p.xz+=vec2(sin(sway)*1.21,cos(sway*.77)*.9);
  float y=(texture(heights,p.xz/136.*(216./217.)+.5).r-.5)*12.;
  float f=fract(b-tm*(.07+.047*a));
  p.y=glow?y+1.45+sin(sway):y+f*(winter?14.:6.);
  vec3 v=p-eye;
  float z=dot(v,forwardV);
  gl_Position=vec4(dot(v,rightV)/lens.x,dot(v,upV)/lens.y,1.0005*z-.16,z);
  float k=(glow?.058:winter?.026:.041);
  gl_PointSize=clamp(screenH*k/(lens.y*max(1.,z)),1.25,11.);
  float fade=(glow?night*(.63+.36*sin(sway*3.)):smoothstep(.0,.16,f)*smoothstep(.0,.2,1.-f));
  if((!winter && (y<.35||y>5.85)) || (glow && night<.1))fade=0.;
  vec3 rgb=glow?vec3(1.,.95,.42):winter?vec3(.96,.99,1.):climate==2?vec3(1.,.53,.11):vec3(1.,.77,.83);
  if(axes.x!=0.||axes.y!=0.){
    vec3 local=roomLocal(p);
    if(local.y<2.85 && (axes.z>0.?length(local.xz)<axes.z+.48:
       abs(local.x)<2.08&&abs(local.z)<1.76))fade=0.;
  }
  tint=vec4(rgb,fade*(1.-smoothstep(40.,140.,z)));
}`;
const driftFS=header+`
in vec4 tint;
out vec4 frag;
void main(){
  vec2 q=gl_PointCoord-.5;
  float r=dot(q,q);
  frag=vec4(tint.rgb,tint.a*(1.-smoothstep(.04,.25,r)));
}`;

const surfaceVS=header+foliageVS+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 norm;
layout(location=2) in vec4 attr;
layout(location=3) in float surface;
uniform bool depthPass, mirrored;
uniform vec3 pivot;
uniform float angle, swing;
uniform vec3 hinge;
out vec3 world, normal, color, rest;
flat out float kind, finish;
void main(){
  vec3 p=pos;rest=pos;
  color=attr.rgb/255.;
  kind=mod(attr.a,8.);
  finish=surface;
  setFoliage(surface);
  normal=norm;
  // The .ll wall, trim and door are still one mesh when seen from afar.
  if(attr.a>=16.&&floor(attr.a/16.)==hinge.y){
    if(mod(attr.a,16.)<8.){gl_Position=vec4(2.,2.,2.,1.);return;}
    mat2 turn=mat2(cos(swing),-sin(swing),sin(swing),cos(swing));
    p.xz=hinge.xz+turn*(p.xz-hinge.xz);
    normal.xz=turn*normal.xz;
  }
  if((kind==1.||kind==5.) && !depthPass){
    float swing=sin(1.7*tm+p.z*.58+p.x*.24)+.32*cos(2.9*tm+p.x);
    if(kind==5.){
      swing*=sprigUV.y;
      if(sprigUV.z>=4.)p.y-=sprigUV.y*.71*smoothstep(21.,39.,distance(p,eye));
    }
    p.x+=swing*.046;
    p.z+=swing*.021;
  }
  if(angle!=0.){
    mat2 r=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
    p.xy=pivot.xy+r*(p.xy-pivot.xy);
    normal.xy=r*normal.xy;
  }
  world=p;
  if(mirrored)p.y=-p.y;
  vec3 v=p-eye;
  float z=dot(v,forwardV);
  gl_Position=depthPass ? vec4(2.*shadowCoord(p)-1.,1.) :
    vec4(dot(v,rightV)/lens.x,dot(v,upV)/lens.y,1.0005*z-.16,z);
}`;
const surfaceFS=header+foliageFS+`
in vec3 world, normal, color;
flat in float kind, finish;
uniform bool snow, mirrored;
out vec4 frag;
uniform vec3 village, dock, tower;
uniform sampler2D contact;
float lightFalloff(vec3 delta){
  return 1./(1.+.13*dot(delta,delta));
}
float visibility(vec3 p,float nl){
  vec3 q=shadowCoord(p);
  if(any(greaterThan(abs(q-.5),vec3(.498))))return 1.;
  q.z-=.00024+.00063*(1.-nl);
  vec2 d=vec2(.00038,.00019);
  return .25*(texture(shade,q+vec3(d,0))+texture(shade,q-vec3(d,0))+
        texture(shade,q+vec3(-d.y,d.x,0))+texture(shade,q+vec3(d.y,-d.x,0)));
}
${landscapeShader}
${interiorShader}
void main(){
  if(mirrored&&world.y<.015)discard;
  vec3 n=normalize(normal);
  if(dot(n,eye-world)<0.)n=-n;
  float coverage=1.;
  vec3 albedo=color;
  bool leaf=kind==5., grass=leaf&&sprigUV.z>=4.;
  if(leaf){
    vec4 sampleLeaf=sampleFoliage();
    if(sampleLeaf.a<(mirrored?.50:.25))discard;
    if(!mirrored)coverage=smoothstep(.24,.74,sampleLeaf.a);
    albedo*=sampleLeaf.rgb;
    if(grass){
      n=normalize(vec3(.20*n.x,1.,.20*n.z));
      albedo*=.745;
    }
  }else if(kind==3.){
    albedo=groundPaint(n);
  }else if(realistic>.5&&(kind==0.||kind==4.)){
    albedo=exterior(albedo,n);
  }
  float nl=max(dot(n,sun),0.);
  float vis=visibility(world,nl);
  float scatter=leaf?.51:kind==1.?.32:.13;
  float direct=(scatter+(1.-scatter)*nl)*(.075+.925*vis);
  vec3 ambient=mix(vec3(.27,.37,.59),mix(vec3(.59,.66,.75),vec3(.49,.56,.65),realistic),daylight);
  vec3 c=albedo*(ambient*(.76+.24*n.y)+warm*(direct*((.66+.16*realistic)*daylight+.14)));
  if(grass||kind==3.)c*=mix(1.,texture(contact,world.xz/136.+.5).r,.58+.37*realistic);
  if(leaf&&!grass){
    float back=max(0.,dot(-n,sun));
    c+=albedo*vec3(.48,.39,.16)*vis*back*daylight;
  }
  if(realistic>.5&&kind==4.){
    float facing=abs(dot(normalize(eye-world),n));
    vec3 reflected=reflect(normalize(world-eye),n);
    vec3 glass=mix(vec3(.16,.25,.23),haze,smoothstep(-.26,.19,reflected.y));
    c=mix(c,glass,(.22+.35*pow(1.-facing,3.))*daylight);
  }
  if(kind==2.)c+=color*vec3(.95,.65,.25)*(.25+1.35*night);
  if(night>0.){
    vec3 v=world-village;
    float lights=lightFalloff(world-dock)+lightFalloff(world-tower)+lightFalloff(v);
    c+=albedo*vec3(.88,.43,.105)*lights*night;
    if(kind==4.)c=mix(c,vec3(1.35,.79,.31),night);
  }
  if(kind==6.)c=shadeRoom(albedo,n,vis,nl);
  if(kind==7.){
    vec3 v=normalize(eye-world);
    float shine=pow(max(0.,dot(n,normalize(v+.48*upV-.32*rightV))),9.);
    c=albedo*(.80+.31*n.y+.16*vis)+vec3(1.,.94,.74)*shine*.8;
  }
  c*=.89+.11*smoothstep(-.05,1.4,world.y);
  float d=length(world-eye);
  float fog=1.-exp(-.000007*d*d-realistic*.0018*min(d,38.));
  c=mix(c,haze,min(.72,fog));
  vec3 bright=max(vec3(0.),c-.81);
  c=min(vec3(.81),c)+.19*(1.-exp(-bright/.19));
  frag=vec4(c,coverage);
}`;
const screenVS=header+`
out vec3 direction;
void main(){
  vec2 xy=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  gl_Position=vec4(xy,.9999,1.);
  direction=forwardV+rightV*xy.x*lens.x+upV*xy.y*lens.y;
}`;
const screenFS=header+`
in vec3 direction;
out vec4 frag;
uniform bool snow;
${seaShader}`;

function program(gl,vs,fs){
  const p=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const s=gl.createShader(type);
    gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(p,s);gl.deleteShader(s);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const u={};
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
    const name=gl.getActiveUniform(p,i).name;
    u[name]=gl.getUniformLocation(p,name);
  }
  return {p,u};
}

export function camera(eye,target,w,h,fov=.74){
  const forwardV=unit(sub(target,eye)),rightV=unit(cross(forwardV,[0,1,0]));
  const upV=cross(rightV,forwardV),lens=[Math.tan(fov/2)*w/h,Math.tan(fov/2)];
  return {eye,forwardV,rightV,upV,lens,
    project(point){
      const v=sub(point,eye),z=dot(v,forwardV);
      if(z<.12)return null;
      return [w*.5*(1+dot(v,rightV)/(lens[0]*z)),h*.5*(1-dot(v,upV)/(lens[1]*z)),z];
    }
  };
}

export function lighting(hour){
  const t=(hour-6)*Math.PI/12;
  const h=Math.sin(t),daylight=smooth(-.18,.25,h),night=1-daylight;
  const low=1-smooth(.04,.69,h);
  const sun=unit([Math.cos(t)*.9-.35,Math.max(.235,h*.8),.49-.91*low]);
  const lightX=unit(cross(sun,[0,1,0])),lightY=cross(lightX,sun);
  const sky=(mid,evening,dark)=>lerp(lerp(mid,evening,low),dark,night);
  return {sun,daylight,night,lightX,lightY,
    haze:sky([.84,.945,.964],[1,.674,.46],[.202,.245,.41]),
    zenith:sky([.205,.6,.85],[.38,.397,.73],[.023,.054,.148]),
    warm:sky([1.03,.91,.75],[1.33,.69,.28],[.41,.58,1])};
}

export class Painter{
  constructor(canvas){
    this.canvas=canvas;
    const gl=this.gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
    if(!gl) throw Error('この表示には WebGL 2 が必要です。');
    this.body=program(gl,surfaceVS,surfaceFS);
    this.depth=program(gl,surfaceVS,header+foliageFS+`
      flat in float kind;
      out vec4 f;
      void main(){
        if(kind==5.&&sampleFoliage().a<.5)discard;
        f=vec4(1.);
      }`);
    this.sky=program(gl,screenVS,screenFS);
    this.drift=program(gl,driftVS,driftFS);
    this.models=new Map();
    this.realistic=false;
    this.shadowSize=2048;
    this.shadow=gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,this.shadow);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,this.shadowSize,this.shadowSize);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
    for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,f,gl.LINEAR);
    this.fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.shadow,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('影のバッファを作れません');
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    this.height=gl.createTexture();gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,this.height);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,f,gl.CLAMP_TO_EDGE);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  }
  set(name,mesh){
    if(name==='plants')this.drop('canopy');
    if(name==='houses'){this.drop('meadow');this.drop('tufts')}
    if(name==='houses'||name==='plants')this.contactDirty=true;
    const gl=this.gl;
    let item=this.models.get(name);
    if(!item){
      item={vao:gl.createVertexArray(),vbo:gl.createBuffer()};
      this.models.set(name,item);
    }
    gl.bindVertexArray(item.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,item.vbo);
    gl.bufferData(gl.ARRAY_BUFFER,mesh.bytes,gl.STATIC_DRAW);
    item.count=mesh.size*3;
    for(let i=0;i<4;i++)gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
    gl.vertexAttribPointer(1,3,gl.BYTE,true,20,12);
    gl.vertexAttribPointer(2,4,gl.UNSIGNED_BYTE,false,20,16);
    gl.vertexAttribPointer(3,1,gl.UNSIGNED_BYTE,false,20,15);
    gl.bindVertexArray(null);this.dirty=true;
  }
  // Switching reuses the existing lots, height grid, routes and camera.
  // Cache each plant variant until a source layer is actually replaced.
  setStyle(realistic,world){
    if(this.contactDirty){
      const gl=this.gl,{n,pixels}=contactMap(world);
      gl.activeTexture(gl.TEXTURE5);
      this.contact??=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,this.contact);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,n,n,0,gl.RED,gl.UNSIGNED_BYTE,pixels);
      gl.activeTexture(gl.TEXTURE0);
      this.contactDirty=false;
    }
    if(!realistic&&!this.models.has('tufts'))this.set('tufts',meadowMesh(world,false));
    if(realistic&&!this.models.has('canopy')){
      if(!this.atlasReady){
        bindFoliage(this.gl,2,paintGrass);
        this.atlasReady=true;
      }
      const mesh=new Mesh(120000);
      vegetation(mesh,world.island,world.book.recipe,world.trees,world.detail,true);
      this.set('canopy',mesh);
    }
    if(realistic&&!this.models.has('meadow'))this.set('meadow',meadowMesh(world));
    if(this.realistic!==realistic)this.dirty=true;
    this.realistic=realistic;
  }
  visible(name){
    if(name==='plants'||name==='tufts')return !this.realistic;
    if(name==='canopy'||name==='meadow')return this.realistic;
    return true;
  }
  drop(name){
    const item=this.models.get(name);
    if(!item)return;
    this.gl.deleteBuffer(item.vbo);this.gl.deleteVertexArray(item.vao);
    this.models.delete(name);this.dirty=true;
  }
  terrain({mesh,tex,resolution,slopes}){
    const gl=this.gl;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,resolution,resolution,0,gl.RG,gl.UNSIGNED_BYTE,tex);
    gl.activeTexture(gl.TEXTURE3);
    this.slopes??=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,this.slopes);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,resolution,resolution,0,gl.RG,gl.UNSIGNED_BYTE,slopes);
    gl.activeTexture(gl.TEXTURE0);
    this.set('ground',mesh);
  }
  // One low-resolution planar reflection of the live scene. A transparent
  // texel means the water reflects the sky. No readback or second world.
  reflectionTarget(w,h){
    const gl=this.gl;
    this.reflection??={fb:gl.createFramebuffer(),color:gl.createTexture(),z:gl.createRenderbuffer()};
    const target=this.reflection;
    gl.bindFramebuffer(gl.FRAMEBUFFER,target.fb);
    gl.viewport(0,0,w,h);
    if(target.w===w&&target.h===h)return;
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D,target.color);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target.color,0);
    gl.bindRenderbuffer(gl.RENDERBUFFER,target.z);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,target.z);
    gl.activeTexture(gl.TEXTURE0);
    target.w=w;target.h=h;
  }
  render(camera,hour,t,snow,pivot,spin=-14,season="summer",sites=null,room=null,swing=0){
    const gl=this.gl, c=this.canvas;
    const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(1950000/(c.clientWidth*c.clientHeight)));
    const w=Math.max(1,Math.round(c.clientWidth*ratio)),h=Math.max(1,Math.round(c.clientHeight*ratio));
    if(c.width!==w||c.height!==h){c.width=w;c.height=h}
    if(this.swing!==swing){this.dirty=true;this.swing=swing}
    const climate=['spring','summer','autumn','winter'].indexOf(season);
    const frame={screenSize:[w,h],seasonIndex:climate,...camera,...lighting(hour),tm:t,swing,realistic:+this.realistic,
      hinge:room?[room.hinge[0],room.index,room.hinge[1]]:[0,0,0],
      chamber:room?[room.x,room.floor,room.z]:[0,0,0],
      axes:room?[room.c,room.s,room.radius]:[0,0,0]};

    if(sites){
      const light=(p,dz)=>[p.x,p.y+1.2,p.z+dz];
      frame.village=light(sites.village,.1);frame.dock=light(sites.port,3.6);
      frame.tower=light(sites.hill,2.7);
    }
    const prepare=({p,u})=>{
      gl.useProgram(p);
      for(const [k,v] of Object.entries(frame)){
        if(!u[k])continue;
        if(typeof v==='number') gl.uniform1f(u[k],v);
        else if(v.length===3)gl.uniform3fv(u[k],v);
        else if(v.length===2)gl.uniform2fv(u[k],v);
      }
      if(u.contact)gl.uniform1i(u.contact,5);
      if(u.mirror)gl.uniform1i(u.mirror,4);
      if(u.slopes)gl.uniform1i(u.slopes,3);
      if(u.shade)gl.uniform1i(u.shade,1);
      if(u.sprigs)gl.uniform1i(u.sprigs,2);
      if(u.snow)gl.uniform1i(u.snow,+snow);
    };
    const geometry=(prog,depth,mirrored=false)=>{
      prepare(prog);
      gl.uniform1i(prog.u.depthPass,+depth);
      gl.uniform1i(prog.u.mirrored,+mirrored);
      gl.uniform3fv(prog.u.pivot,pivot||[0,0,0]);
      for(const [name,m] of this.models){
        if(!m.count||!this.visible(name))continue;
        // Blade shadows would alias below the shadow texel size (6.6 cm).
        if(name==='meadow'&&(depth||mirrored||camera.eye[1]>48))continue;
        gl.uniform1f(prog.u.angle,name==='rotor'&&pivot?t*spin*Math.PI/180:0);
        gl.bindVertexArray(m.vao);gl.drawArrays(gl.TRIANGLES,0,m.count);
      }
      gl.bindVertexArray(null);
    };
    if(this.dirty||this.hour!==hour||(pivot && Math.abs(t-(this.last??0))>.13)){
      this.hour=hour;this.last=t;this.dirty=false;
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.fb);
      gl.viewport(0,0,this.shadowSize,this.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);
      geometry(this.depth,true);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
    if(this.realistic){
      this.reflectionTarget(Math.ceil(w/3),Math.ceil(h/3));
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      geometry(this.body,false,true);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
    gl.viewport(0,0,w,h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    prepare(this.sky);gl.drawArrays(gl.TRIANGLES,0,3);
    if(this.realistic)gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    geometry(this.body,false);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if(climate!==1 || frame.night>.1){
      prepare(this.drift);
      gl.uniform1i(this.drift.u.climate,climate);
      gl.uniform1f(this.drift.u.screenH,h);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.POINTS,0,[1700,950,1100,5200][climate]);
      gl.depthMask(true);gl.disable(gl.BLEND);
    }
  }
  get triangles(){return [...this.models].reduce((n,[name,m])=>n+(this.visible(name)?m.count/3:0),0)}
}
