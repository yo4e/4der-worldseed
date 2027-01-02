// Both styles sample the same measured slope, shoreline and graded road.
// All pattern coordinates are in metres and stay put during a camera move.
export const landscapeShader=`
uniform sampler2D slopes;
uniform float seasonIndex;
in vec3 rest;
vec2 groundUV(vec2 p){return p*(216./(136.*217.))+.5;}
vec3 landNormal(vec2 p){
  vec2 slope=(texture(slopes,groundUV(p)).rg*255.-128.)/127.;
  return normalize(vec3(slope.x,sqrt(max(.001,1.-dot(slope,slope))),slope.y));
}
vec3 groundPaint(inout vec3 n){
  vec2 p=world.xz;
  float road=texture(heights,groundUV(p)).g*4.;
  bool spring=seasonIndex==0., autumn=seasonIndex==2.;
  if(realistic<.5){
    // A skewed triangular colour field with larger planes than the collision
    // grid. Sample the normal at each facet's centroid; keep the real coast.
    vec2 uv=mat2(.32,.09,-.13,.31)*p;
    uv+=.34*vec2(noise(p*.17),noise(p*.23+41.));
    vec2 cell=floor(uv),f=fract(uv);
    float upper=step(1.,f.x+f.y);
    float facet=hash(cell+vec2(upper*.421,upper*.73));
    vec2 off=mat2(2.8,-.81,1.17,2.88)*(vec2((1.+upper)/3.)-f);
    n=normalize(mix(landNormal(p),landNormal(p+off),.79));
    float meadow=.21+.54*noise((p+off)*.139)+.37*(facet-.5);
    vec3 grass=snow?mix(vec3(.73,.84,.91),vec3(.98,.99,.98),meadow):
      autumn?mix(vec3(.61,.48,.19),vec3(.95,.76,.28),meadow):
      mix(spring?vec3(.38,.66,.32):vec3(.30,.56,.23),vec3(.79,.83,.27),meadow);
    vec3 rock=mix(vec3(.46,.42,.43),vec3(.68,.62,.52),facet);
    grass=mix(grass,rock,smoothstep(.22,.46,1.-n.y));
    vec3 beach=snow?vec3(.78,.84,.82):vec3(.97,.807,.52);
    grass=mix(beach,grass,smoothstep(.43,.69,world.y+.12*facet));
    vec3 path=snow?vec3(.63,.74,.78):vec3(.96,.744,.44);
    return mix(path*(.93+.11*facet),grass,smoothstep(.955,1.05,road));
  }
  n=landNormal(p);
  float broad=noise(p*.24),bits=noise(p*3.7),grit=noise(p*23.);
  float tuft=noise(p*vec2(13.,9.)+bits*1.8);
  float fine=noise(p*87.);
  float pixel=length(fwidth(p));
  float micro=1.-smoothstep(.018,.071,pixel);
  float distanceFade=smoothstep(.029,.19,pixel);
  tuft=mix(tuft,.5,.68*distanceFade);
  grit=mix(grit,.5,.74*distanceFade);
  float moss=clamp(.08+.55*broad+.25*bits+.18*(tuft-.5),0.,1.);
  vec3 grass=snow?mix(vec3(.69,.79,.84),vec3(.94,.96,.97),moss):
    autumn?mix(vec3(.33,.28,.126),vec3(.79,.56,.19),moss):
    mix(spring?vec3(.21,.38,.15):vec3(.23,.32,.11),
        spring?vec3(.62,.72,.30):vec3(.69,.69,.27),moss);
  grass*=.735+.27*tuft+.25*grit+.26*(fine-.5)*micro;
  vec3 rock=mix(vec3(.29,.29,.27),vec3(.63,.59,.51),.22*bits+.42*grit+.36*broad);
  float slope=smoothstep(.13,.37,1.-n.y+.19*(bits-.5)+.10*(grit-.5));
  grass=mix(grass,rock,slope);
  float wash=smoothstep(.055,.43,world.y+.11*(bits-.5));
  vec3 beach=mix(vec3(.53,.42,.33),vec3(.84,.73,.55),wash);
  if(snow)beach=vec3(.63,.69,.71);
  grass=mix(beach*(.83+.29*grit+.19*(fine-.5)*micro),grass,
    smoothstep(.35,.86,world.y+.26*(bits-.5)+.31*(tuft-.5)));
  float edge=road+.23*(broad-.5)+.28*(bits-.5)+.18*(grit-.5);
  vec3 path=snow?vec3(.57,.67,.73):vec3(.77,.61,.42);
  // Sand, exposed aggregate and the darker compressed wheel tracks.
  float track=1.-smoothstep(.035,.196,abs(road-.58+.09*broad));
  float pebbles=smoothstep(.69,.91,grit+.18*(fine-.5));
  path*=.72+.24*bits+.32*grit+.32*(fine-.5)*micro-.107*track;
  path=mix(path,rock,pebbles*.58);
  n=normalize(n+vec3(grit-.5,0.,tuft-.5)*(.146+.24*micro));
  return mix(path,grass,smoothstep(.74,1.26,edge));
}

vec3 exterior(vec3 paint,vec3 n){
  vec3 p=rest;
  vec2 uv=abs(n.y)>.76?p.xz:abs(n.x)>.72?p.zy:p.xy;
  float fine=noise(uv*103.),grit=noise(uv*35.),mottle=noise(uv*3.4);
  float micro=1.-smoothstep(.011,.065,length(fwidth(uv)));
  float pores=.30*(fine-.5)*micro+.21*(grit-.5)+.16*(mottle-.5);
  if(finish==1.){ // lime wash
    return paint*(.98+.54*pores+.067*(noise(uv*11.)-.5));
  }
  if(finish==4.||finish==3.){ // laid stone or terracotta courses
    if(finish==3.)uv=vec2(dot(p.xz,normalize(vec2(n.z,-n.x)+.0001)),p.y*1.7);
    vec2 bricks=uv*(finish==3.?vec2(3.,3.6):vec2(2.,4.2));
    bricks.x+=.51*mod(floor(bricks.y),2.)+.032*grit;
    vec2 edge=abs(fract(bricks)-.5);
    float seam=smoothstep(.42,.5,max(edge.x,edge.y));
    float raised=finish==3.?.15*cos(bricks.x*6.283):0.;
    return paint*(.91+.18*(hash(floor(bricks))-.5)+pores+(raised-.30*seam)*micro);
  }
  if(finish==6.){ // outcrops, pale lichen on sky-facing planes
    float lichen=smoothstep(.64,.76,.35*grit+.65*mottle+.13*n.y);
    return mix(paint,vec3(.50,.52,.28),.48*lichen)*(.82+1.51*pores);
  }
  if(finish==7.){ // birch lenticels and fissures on darker timber
    bool pale=paint.g>.57;
    vec2 q=vec2(p.x+.56*p.z,p.y);
    float streak=noise(q*(pale?vec2(12.,112.):vec2(47.,4.)));
    float marks=smoothstep(.67,.91,streak+.26*(mottle-.5));
    return paint*(.96+pores-.38*marks+.19*(streak-.5));
  }
  if(finish==2.||finish==8.||finish==9.){
    if(finish==9.)uv=vec2(p.y,p.x+.72*p.z);
    float plane=finish==8.?floor((p.z-dock.z+.435+3.6+.165)/.33):0.;
    uv.y+=plane*.29+.027*noise(uv*vec2(1.8,8.))+.005*grit;
    float band=noise(uv*vec2(2.7,67.));
    float veins=noise(uv*vec2(9.,240.));
    float seam=finish==9.?smoothstep(.45,.5,abs(fract(uv.y*6.)-.5)):0.;
    float plank=hash(vec2(plane,7.));
    return mix(paint,vec3(.57,.51,.43),finish==8.?.28:.07)*
      (.70+.18*plank+pores*.54+.29*band+.28*micro*(veins-.5)-.36*seam);
  }
  return paint*(.977+.31*pores);
}
`;
