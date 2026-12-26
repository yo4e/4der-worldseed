import {unit,cross,sub,dot,mul,lerp,clamp,smooth} from '../lib/geometry.mjs';

const header=`#version 300 es
precision highp float;
uniform vec3 eye, rightV, upV, forwardV, sun, lightX, lightY, haze, zenith, warm;
uniform float tm, daylight, night;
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

const surfaceVS=header+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 norm;
layout(location=2) in vec4 attr;
uniform bool depthPass;
uniform vec3 pivot;
uniform float angle, swing;
uniform vec3 hinge;
out vec3 world, normal, color;
flat out float kind;
void main(){
  vec3 p=pos;
  color=attr.rgb/255.;
  kind=mod(attr.a,8.);
  normal=norm;
  // The .ll wall, trim and door are still one mesh when seen from afar.
  if(attr.a>=16.&&floor(attr.a/16.)==hinge.y){
    if(mod(attr.a,16.)<8.){gl_Position=vec4(2.,2.,2.,1.);return;}
    mat2 turn=mat2(cos(swing),-sin(swing),sin(swing),cos(swing));
    p.xz=hinge.xz+turn*(p.xz-hinge.xz);
    normal.xz=turn*normal.xz;
  }
  if(kind==1. && !depthPass){
    float swing=sin(1.7*tm+p.z*.58+p.x*.24)+.32*cos(2.9*tm+p.x);
    p.x+=swing*.046;
    p.z+=swing*.021;
  }
  if(angle!=0.){
    mat2 r=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
    p.xy=pivot.xy+r*(p.xy-pivot.xy);
    normal.xy=r*normal.xy;
  }
  world=p;
  vec3 v=p-eye;
  float z=dot(v,forwardV);
  gl_Position=depthPass ? vec4(2.*shadowCoord(p)-1.,1.) :
    vec4(dot(v,rightV)/lens.x,dot(v,upV)/lens.y,1.0005*z-.16,z);
}`;
const surfaceFS=header+`
in vec3 world, normal, color;
flat in float kind;
uniform bool snow;
out vec4 frag;
uniform vec3 village, dock, tower;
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
void main(){
  vec3 n=normalize(normal);
  if(dot(n,eye-world)<0.)n=-n;
  float nl=max(dot(n,sun),0.);
  float vis=visibility(world,nl);
  float scatter=kind==1.? .38:.18;
  float direct=(scatter+(1.-scatter)*nl)*(.10+.90*vis);
  vec3 ambient=mix(vec3(.27,.37,.59),vec3(.59,.69,.8),daylight);
  vec3 albedo=color;
  if(kind==3.){
    float seed=noise(world.xz*4.5);
    float road=texture(heights,world.xz/136.*(216./217.)+.5).g*4.;
    vec3 sand=snow?vec3(.7,.8,.85):vec3(.91,.76,.50);
    albedo=mix(sand,albedo,smoothstep(.83,1.19,road+.23*(seed-.5)));
    albedo*=.95+.07*seed+.025*noise(world.xz*19.);
  }
  vec3 c=albedo*(ambient*(.74+.26*n.y)+warm*(direct*(.66*daylight+.14)));
  if(kind==2.)c+=color*vec3(.95,.65,.25)*(.25+1.35*night);
  if(night>0.){
    vec3 v=world-village;
    float lights=lightFalloff(world-dock)+lightFalloff(world-tower)+lightFalloff(v);
    c+=albedo*vec3(.88,.43,.105)*lights*night;
    if(kind==4.)c=mix(c,vec3(1.35,.79,.31),night);
  }
  if(kind==6.){
    vec3 q=roomLocal(world);
    vec3 bulb=chamber+vec3(0.,2.05,0.)-world;
    float lamp=clamp(dot(n,normalize(bulb)),0.,1.)/(.68+.20*dot(bulb,bulb));
    float rim=smoothstep(0.,.45,q.y);
    float spots=clamp(dot(n,normalize(chamber+vec3(0.,1.0,0.)-world)),0.,1.);
    vec3 bounce=mix(vec3(.43,.36,.36),vec3(.76,.77,.79),daylight);
    vec3 glow=mix(vec3(.89,.67,.36),vec3(.28,.19,.10),daylight);
    c=albedo*(bounce*(.81+.19*rim+.13*spots)+glow*(lamp+.22)
               +warm*nl*vis*daylight*.33);
    c*=.975+.045*noise(q.xz*12.+q.y*5.);
  }
  if(kind==7.){
    vec3 v=normalize(eye-world);
    float shine=pow(max(0.,dot(n,normalize(v+.48*upV-.32*rightV))),9.);
    c=albedo*(.80+.31*n.y+.16*vis)+vec3(1.,.94,.74)*shine*.8;
  }
  c*=.89+.11*smoothstep(-.05,1.4,world.y);
  float d=length(world-eye);
  float fog=1.-exp(-.000008*d*d);
  c=mix(c,haze,min(.72,fog));
  vec3 bright=max(vec3(0.),c-.81);
  c=min(vec3(.81),c)+.19*(1.-exp(-bright/.19));
  frag=vec4(c,1.);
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
float clouds(vec2 p){
  return .58*noise(p)+.26*noise(2.33*p)+.12*noise(5.2*p)+.04*noise(10.9*p);
}
vec3 sky(vec3 v){
  float s=clamp(dot(v,sun),0.,1.);
  vec3 c=mix(haze,zenith,smoothstep(-.08,.65,v.y));
  vec2 uv=v.xz/max(.04,v.y+.035);
  float star=hash(floor(uv*145.));
  c+=night*smoothstep(.996,1.,star)*.8;
  if(v.y>0.){
    vec2 cloud=uv*.87+vec2(tm*.009,0.);
    float a=clouds(cloud);
    vec3 cloudCol=mix(haze*.73,vec3(1.,.98,.91)*(.23+.77*daylight),smoothstep(.49,.69,a));
    c=mix(c,cloudCol,smoothstep(.51,.65,a)*smoothstep(0.,.16,v.y)*.84);
  }
  c+=warm*(pow(s,14.)*.14+pow(s,120.)*.42+smoothstep(.9984,.99896,s)*.8);
  float band=atan(v.z,v.x)*5.;
  for(int i=0;i<2;i++){
    float f=float(i);
    float ridge=clouds(vec2(band,7.8+f*2.))-0.3;
    float h=ridge*(.31-.10*f)-.014;
    float pine=.004*hash(vec2(floor(band*98.),f));
    vec3 m=mix(haze,vec3(.13,.33,.42)*(.32+.68*daylight),.37+.26*f);
    if(snow && v.y>h*.66+.018)m=mix(m,haze,.55);
    c=mix(c,m,1.-smoothstep(h+pine,h+pine+.003,v.y));
  }
  return c;
}
float level(vec2 pos){
  vec2 uv=pos/136.*(216./217.)+.5;
  return (texture(heights,uv).r-.5)*12.;
}
void main(){
  vec3 v=normalize(direction);
  float d=-eye.y/min(v.y,-.00001);
  vec3 c;
  gl_FragDepth=1.;
  if(v.y>=-.003 || d>500.){
    c=sky(v);
  }else{
    vec3 p=eye+v*d;
    vec2 q=p.xz;
    float h=level(q);
    float w=noise(q*.32+vec2(.09*tm,.06*tm));
    float ripple=noise(q*vec2(.56,2.7)+vec2(.45*w,-.51*tm));
    float shore=-h+.19*w;
    vec3 deep=vec3(.055,.39,.58), shelf=vec3(.075,.705,.735), shallow=vec3(.58,.897,.785);
    c=mix(shallow,shelf,smoothstep(.05,1.56,shore));
    c=mix(c,deep,smoothstep(1.,4.95,shore+.58*w));
    c*=.94+.105*w+.052*ripple;
    float foam=1.-smoothstep(.07,.17,abs(shore-.19-.09*sin(tm*1.55+w*7.+ripple)));
    foam+=.38*(1.-smoothstep(.01,.09,abs(shore-.53-.18*cos(tm*1.7+w*9.))));
    foam*=smoothstep(.14,.56,ripple+w*.31);
    c=mix(c,vec3(.94,1.,.93),min(foam,.95));
    c*=mix(vec3(.22,.37,.55),vec3(1.),daylight);
    vec3 sh=shadowCoord(p);
    if(all(lessThan(abs(sh-.5),vec3(.495))))c*=.77+.23*texture(shade,sh);
    vec3 wave=normalize(vec3(.14*(w-.5),1.,.17*(ripple-.5)));
    vec3 reflected=reflect(v,wave);
    float k=max(0.,dot(reflected,sun));
    c=mix(c,haze,.46*pow(1.+v.y,3.));
    c+=warm*(pow(k,150.)*.74+pow(k,14.)*.15+smoothstep(.88,.98,ripple)*.29);
    c=mix(c,haze,smoothstep(120.,500.,d)*.84);
    if(d>340.)c=mix(c,sky(v),smoothstep(360.,500.,d));
    float z=dot(p-eye,forwardV);
    gl_FragDepth=clamp(1.00025-.08/z,0.,1.);
  }
  frag=vec4(c,1.);
}`;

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
    this.depth=program(gl,surfaceVS,header+'out vec4 f;void main(){f=vec4(1.);}');
    this.sky=program(gl,screenVS,screenFS);
    this.drift=program(gl,driftVS,driftFS);
    this.models=new Map();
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
    for(let i=0;i<3;i++)gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
    gl.vertexAttribPointer(1,3,gl.BYTE,true,20,12);
    gl.vertexAttribPointer(2,4,gl.UNSIGNED_BYTE,false,20,16);
    gl.bindVertexArray(null);this.dirty=true;
  }
  drop(name){
    const item=this.models.get(name);
    if(!item)return;
    this.gl.deleteBuffer(item.vbo);this.gl.deleteVertexArray(item.vao);
    this.models.delete(name);this.dirty=true;
  }
  terrain({mesh,tex,resolution}){
    const gl=this.gl;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,resolution,resolution,0,gl.RG,gl.UNSIGNED_BYTE,tex);
    this.set('ground',mesh);
  }
  render(camera,hour,t,snow,pivot,spin=-14,season="summer",sites=null,room=null,swing=0){
    const gl=this.gl, c=this.canvas;
    const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(1950000/(c.clientWidth*c.clientHeight)));
    const w=Math.max(1,Math.round(c.clientWidth*ratio)),h=Math.max(1,Math.round(c.clientHeight*ratio));
    if(c.width!==w||c.height!==h){c.width=w;c.height=h}
    if(this.swing!==swing){this.dirty=true;this.swing=swing}
    const frame={...camera,...lighting(hour),tm:t,swing,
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
      if(u.shade)gl.uniform1i(u.shade,1);
      if(u.snow)gl.uniform1i(u.snow,+snow);
    };
    const geometry=(prog,depth)=>{
      prepare(prog);
      gl.uniform1i(prog.u.depthPass,+depth);
      gl.uniform3fv(prog.u.pivot,pivot||[0,0,0]);
      for(const [name,m] of this.models){
        if(!m.count)continue;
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
    gl.viewport(0,0,w,h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    prepare(this.sky);gl.drawArrays(gl.TRIANGLES,0,3);
    geometry(this.body,false);
    const climate=['spring','summer','autumn','winter'].indexOf(season);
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
  get triangles(){return [...this.models.values()].reduce((n,m)=>n+m.count/3,0)}
}
