// The sea ray hits y=0 in both views. Use the same bathymetry and depth
// coordinate as the meshes; only the reflection, ripples and foam differ.
export const seaShader=`
uniform sampler2D mirror;
uniform vec2 screenSize;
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
    if(realistic>.5){
      // Layered edges and a thinner high veil crossing the low cloud bank.
      vec2 curl=vec2(noise(cloud*5.7),noise(cloud*8.3));
      float wisp=clouds(cloud*4.2+.75*curl);
      float body=.72*a+.18*wisp+.1*clouds(cloud*17.+2.*curl);
      vec3 col=mix(haze*.86,vec3(1.,.99,.965)*(.24+.76*daylight),smoothstep(.46,.67,body));
      c=mix(c,col,smoothstep(.49,.646,body)*smoothstep(.0,.135,v.y)*.93);
      c=mix(c,haze,.17*smoothstep(.43,.62,wisp));
    }else{
      c=mix(c,haze*(.9+.10*step(.73,a)),smoothstep(.66,.68,a)*smoothstep(.04,.19,v.y)*.57);
    }
  }
  c+=warm*(pow(s,14.)*.14+pow(s,120.)*.42+smoothstep(.9984,.99896,s)*.8);
  float band=atan(v.z,v.x)*5.;
  for(int i=0;i<2;i++){
    float f=float(i);
    float ridge=clouds(vec2(band,7.8+f*2.))-0.3;
    // Join the two ends of atan continuously behind the west coast.
    if(band>13.)ridge=mix(ridge,clouds(vec2(band-31.4159265,7.8+f*2.))-.3,
      smoothstep(13.,15.70796,band));
    float h=ridge*(.31-.10*f)-.014;
    float pine=.005*hash(vec2(floor(band*98.),f));
    vec3 m=mix(haze,vec3(.13,.33,.42)*(.32+.68*daylight),.37+.26*f);
    if(snow && v.y>h*.66+.018)m=mix(m,haze,.55);
    c=mix(c,m,1.-smoothstep(h+pine,h+pine+.003,v.y));
  }
  return c;
}
vec3 flatSea(vec2 p,float depth,float w,vec3 v){
  // Long broken strokes run parallel to the wave crests.
  vec2 uv=mat2(.37,.27,-.06,2.6)*p;
  uv.x+=.24*tm;
  float h=hash(floor(uv));
  vec2 f=fract(uv);
  float streak=(1.-smoothstep(.035,.16,abs(f.y-.5)))*
    (1.-smoothstep(.20,.34,abs(f.x-.5)))*smoothstep(.76,.98,h);
  float a=depth+.11*(w-.5);
  vec3 c=mix(vec3(.09,.72,.72),vec3(.047,.426,.56),smoothstep(.28,4.85,a));
  c=mix(vec3(.54,.87,.77),c,smoothstep(.26,.32,a));
  c=mix(c,vec3(.94,.97,.88),1.-smoothstep(.07,.13,abs(a-.10-.055*sin(1.8*tm+4.*w))));
  c+=.14*streak+.043*(w-.5);
  return (c+vec3(.071,.055,.022)*pow(1.+v.y,3.))*mix(vec3(.22,.37,.55),vec3(1.),daylight);
}
vec3 openWater(vec2 p,float depth,float w,vec3 v,float d){
  // Broad swells and two crossing capillary-wave fields. Resolve less of the
  // smallest ripples where one pixel already covers several wave periods.
  float small=1.-smoothstep(12.,61.,d);
  float t=tm*.58;
  vec2 r=mat2(.79,.61,-.61,.79)*p;
  float swell=noise(r*vec2(.44,1.43)+vec2(w,-.74*t));
  float ripple=noise(p*vec2(1.52,4.9)+vec2(.46*t,1.84*t)+1.8*swell);
  float chop=noise(r*vec2(3.1,8.6)+vec2(-.51*t,2.1*t)+ripple);
  float grain=noise(p*vec2(7.1,17.4)+vec2(.61*t,4.*t)+3.*ripple);
  vec2 shift=vec2(.49*w+.51*ripple,.52*swell+.48*chop)-.5;
  shift+=vec2(chop-.5,ripple-.5)*.44+small*(grain-.5)*.24;
  vec3 wave=normalize(vec3(.39*shift.x,1.,.52*shift.y));
  vec3 reflected=reflect(v,wave);
  float facing=clamp(1.+v.y,.0,1.);
  float fresnel=.075+.6*pow(facing,3.);
  float a=depth+.15*(swell-.5)+.12*(w-.5);
  vec3 shelf=mix(vec3(.46,.76,.66),vec3(.026,.51,.53),smoothstep(.0,1.01,a));
  vec3 c=mix(shelf,vec3(.027,.276,.393),smoothstep(.62,4.9,a+.34*w));
  c*=.76+.21*w+.25*ripple+.12*(chop-.5);
  float foam=1.-smoothstep(.06,.34,abs(a-.18-.11*sin(tm*1.6+6.*w)));
  foam+=.47*(1.-smoothstep(.025,.18,abs(a-.50-.19*cos(tm*1.8+w*9.))));
  foam*=smoothstep(.24,.67,.49*ripple+.30*grain+.21*swell);
  c=mix(c,vec3(.96,.985,.933),min(.95,foam));
  c*=mix(vec3(.19,.34,.56),vec3(1.),daylight);
  vec3 blue=mix(haze,zenith,smoothstep(.0,.77,reflected.y));
  vec2 offset=shift*vec2(.023,.081)*(.36+facing);
  vec4 land=texture(mirror,gl_FragCoord.xy/screenSize+offset);
  vec3 reflection=land.rgb+blue*(1.-land.a);
  c=mix(c,reflection,clamp(fresnel+.20*land.a,0.,.84));
  float crest=smoothstep(.65,.96,.48*ripple+.52*chop);
  float k=clamp(dot(reflected,sun),0.,1.);
  c+=warm*(.115*pow(k,10.)+.87*pow(k,274.)+.11*crest);
  return c;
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
    float depth=(.5-texture(heights,q/136.*(216./217.)+.5).r)*12.;
    float w=noise(q*.32+vec2(.09*tm,.06*tm));
    c=realistic>.5?openWater(q,depth,w,v,d):flatSea(q,depth,w,v);
    vec3 sh=shadowCoord(p);
    if(all(lessThan(abs(sh-.5),vec3(.495))))c*=.76+.24*texture(shade,sh);
    c=mix(c,haze,smoothstep(145.,500.,d)*.81);
    if(d>340.)c=mix(c,sky(v),smoothstep(360.,500.,d));
    float z=dot(p-eye,forwardV);
    gl_FragDepth=clamp(1.00025-.08/z,0.,1.);
  }
  frag=vec4(c,1.);
}
`;
