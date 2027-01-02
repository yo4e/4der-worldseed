// Room coordinates are in metres. The texture stays on the furniture when
// the house rotates or moves to a new lot. No image maps are loaded.
import {roomFinish} from '../lib/interior.mjs';
import {studioProps,studioTables} from '../lib/home-furnish.mjs';
const materials=Object.entries(roomFinish).map(([k,id])=>'const float ROOM_'+k+'='+id+'.;').join('\n');
const contacts=Object.values(studioProps).map(([x,z,r])=>
  `minShadow=min(minShadow,smoothstep(.64,1.48,length(q.xz-vec2(${x},${z}))/${r}));`).join('\n');
const underTables=studioTables.map(([x,z,w,d,h])=>
  `ao*=underTable(q,vec2(${x},${z}),vec2(${w/2},${d/2}),${h});`).join('\n');

export const interiorShader=`
${materials}
uniform vec3 hinge;
float underTable(vec3 q,vec2 center,vec2 bounds,float height){
  vec2 delta=abs(q.xz-center);
  float dist=length(max(vec2(0.),delta-bounds));
  float top=(1.-smoothstep(.01,.37,dist))*(1.-smoothstep(height-.19,height-.09,q.y));
  float shadow=length(delta-bounds+.075);
  float feet=(1.-smoothstep(.02,.12,shadow))*(1.-smoothstep(.0,.12,q.y));
  return (1.-.35*top)*(1.-.54*feet);
}
float roomTimber(vec3 q, vec3 n, float grain, float detail){
  // Cut a block of irregular growth rings lengthwise. The binder colour
  // belongs to the board, so adjacent boards do not share the same tint.
  vec3 p=grain==ROOM_WOOD_Y?q.yxz:grain==ROOM_WOOD_Z?q.zyx:q.xyz;
  vec3 a=grain==ROOM_WOOD_Y?n.yxz:grain==ROOM_WOOD_Z?n.zyx:n.xyz;
  if(abs(a.y)>abs(a.z))p.yz=p.zy;
  vec2 uv=p.xy+vec2(p.z*.12,p.z*.39);
  float warp=noise(uv*vec2(3.1,10.));
  uv.y+=.014*warp+.003*noise(uv*vec2(8.,39.));
  float band=noise(uv*vec2(2.8,72.));
  float pores=noise(uv*vec2(66.,310.));
  float latewood=smoothstep(.54,.91,noise(uv*vec2(7.,184.)));
  float rays=noise(uv*vec2(17.,460.));
  return .62+.14*warp+.18*band-.16*latewood+(.18*(pores-.5)+.18*(rays-.5))*detail;
}
vec3 roomPaint(vec3 paint,vec2 uv,float detail){
  // Streaks turn around the painted sun. Below the horizon they follow
  // the ripples, then rise again along the brushwork on the headland.
  vec2 d=uv-vec2(-.225,1.462);
  float skyWash=smoothstep(1.30,1.36,uv.y);
  float slope=smoothstep(.02,.22,uv.x)*smoothstep(.02,.16,paint.g-paint.b);
  vec2 p=uv;
  p.y+=.036*slope*cos(uv.x*8.)+.009*noise(uv*vec2(7.,18.));
  p.y=mix(p.y,length(d)+1.46,skyWash*.25*exp(-dot(d,d)*13.));
  float wash=noise(p*vec2(12.,43.));
  float bristle=noise(p*vec2(33.,288.));
  float impasto=noise(p*vec2(63.,111.));
  float dry=smoothstep(.59,.88,bristle*.51+impasto*.49);
  vec3 c=paint*(.84+.18*wash+.13*(bristle-.5)+.17*(impasto-.5));
  c=mix(c,vec3(1.,.91,.71),.30*dry+.05);
  return c*(1.+.21*(noise(uv*391.)-.5)*detail);
}
vec3 shadeRoom(vec3 albedo, vec3 n, float vis, float nl){
  vec3 q=roomLocal(world);
  vec3 localN=roomLocal(chamber+n);
  vec3 bulb=chamber+vec3(0.,2.05,0.)-world;
  float lamp=clamp(dot(n,normalize(bulb)),0.,1.)/(.68+.20*dot(bulb,bulb));
  float rim=smoothstep(0.,.45,q.y);
  float spots=clamp(dot(n,normalize(chamber+vec3(0.,1.0,0.)-world)),0.,1.);
  vec3 bounce=mix(vec3(.43,.36,.36),vec3(.76,.77,.79),daylight);
  vec3 glow=mix(vec3(.89,.67,.36),vec3(.28,.19,.10),daylight);
  vec3 light=bounce*(.81+.19*rim+.13*spots)+glow*(lamp+.22)+warm*nl*vis*daylight*.33;
  float minShadow=1.;
  if(finish==ROOM_STUDIO_TABLE && n.y>.9){
    ${contacts}
  }
  if(realistic<.5)return albedo*light*(.77+.23*minShadow);

  vec3 view=normalize(eye-world);
  float sheen=pow(1.-max(0.,dot(n,view)),3.);
  float detail=1.-smoothstep(.003,.012,length(fwidth(q)));
  vec2 uv=abs(localN.y)>.72?q.xz:abs(localN.x)>.72?q.zy:q.xy;
  float grit=noise(uv*233.);
  float gloss=.0;
  if((finish>=ROOM_WOOD_X && finish<=ROOM_WOOD_Z)||finish==ROOM_STUDIO_TABLE){
    albedo=mix(albedo,vec3(dot(albedo,vec3(.31,.53,.16))),.135);
    albedo*=roomTimber(q,localN,finish,detail);
    gloss=.14*sheen+.024*grit;
  }else if(finish==ROOM_PLASTER){
    float rough=.31*noise(uv*8.)+.23*noise(uv*47.)+.46*grit;
    albedo=mix(albedo,vec3(.85,.82,.78),.49)*(.87+.22*rough);
  }else if(finish==ROOM_GOUACHE){
    albedo=roomPaint(albedo,uv,detail);
    gloss=.05*sheen;
  }else if(finish==ROOM_FABRIC||finish==ROOM_CANVAS){
    float weave=sin(uv.x*1470.)*sin(uv.y*1550.);
    albedo*=.82+.17*grit+.042*weave*detail;
  }else if(finish==ROOM_GLAZE){
    float reflection=pow(max(0.,dot(reflect(-view,n),normalize(vec3(-.63,.54,.46)))),12.);
    albedo*=.80+.16*grit+.12*noise(uv*31.);
    gloss=.21*reflection+.19*sheen;
  }else if(finish==ROOM_SEEDS){
    albedo*=.45+.74*grit;
  }else albedo*=.91+.10*grit;

  // Broad pools of skylight reach in through the rear and side windows.
  // The shadow map still determines where direct sun can hit a surface.
  vec3 offset=vec3(abs(q.x)-1.012,q.y-1.2,q.z+1.47);
  float rear=1./(1.+4.3*dot(offset,offset));
  vec3 side=vec3(abs(q.x)-1.89,q.y-1.2,q.z);
  float windows=rear+1./(1.+4.3*dot(side,side));
  float gap=axes.z>0.?axes.z-length(q.xz):min(1.92-abs(q.x),1.48-abs(q.z));
  float edge=smoothstep(.0,.36,gap);
  float floorLight=smoothstep(.0,.31,q.y);
  float ao=(.72+.28*edge)*(.74+.26*floorLight)*(.42+.58*minShadow);
  ao*=.73+.27*smoothstep(0.,.28,2.41-q.y);
  if(hinge.y==1.){
    ${underTables}
    if(finish==ROOM_GOUACHE || (finish==ROOM_CANVAS && abs(q.x)<.57)){
      // Soft occlusion under the easel's clamp and along its tray.
      vec2 m=max(vec2(0.),vec2(abs(q.x)-.119,1.655-q.y));
      ao*=.64+.36*smoothstep(.0,.038,length(m));
      ao*=.69+.31*smoothstep(.85,.90,q.y);
    }
  }
  light*=vec3(.86,.85,.86);
  light+=daylight*(vec3(.30,.33,.36)*windows+warm*vis*nl*.46);
  if(finish==ROOM_GOUACHE||finish==ROOM_CANVAS)light+=vec3(.066,.064,.055);
  return (albedo*light+gloss*mix(vec3(.85,.54,.23),vec3(.93,.93,.95),daylight))*ao;
}
`;
