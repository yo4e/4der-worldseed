// Ground-floor workshops. Each alcove is tangent to the circular room.
// Local +Z points inward. The same frame locates furniture and its footprint.
const {sin,cos,PI}=Math;
const tau=PI*2;
const walnut=0x643a29, oak=0xb36835, honey=0xe9a759, iron=0x273947;
const bronze=0xa76a32, gold=0xffca67, linen=0xffedc3, blue=0x204d60, red=0xd74532;

export function towerFurnish(room,{box,rod,orb,beam,tri,block}){
  function alcove(yaw,r){
    const s=sin(yaw), c=cos(yaw);
    const p=([x,y,z])=>[x*c+(z-r)*s,y,(z-r)*c-x*s];
    return {
      box:(x,y,z,w,h,d,col)=>box(...p([x,y,z]),w,h,d,col,yaw),
      beam:(a,b,...args)=>beam(p(a),p(b),...args),
      rod:(x,y,z,...args)=>rod(...p([x,y,z]),...args),
      block:(x,z,w,d)=>{const [u,,v]=p([x,0,z]);block(u,v,w,d,yaw)},
      tri:(a,b,c,...args)=>tri(p(a),p(b),p(c),...args)
    };
  }
  // Front face and bevel of a wooden or metal rim. Segment colors allow
  // the same construction to describe a wheel rim and signal stripes.
  function rim(f,x,y,z,r,w,depth,n,color){
    const at=(i,radius,h)=>[x+radius*cos(tau*i/n),y+radius*sin(tau*i/n),z+h];
    for(let i=0;i<n;i++){
      const col=typeof color==='function'?color(i):color;
      const a=at(i,r,0), b=at(i+1,r,0), c=at(i+1,r-w,0), d=at(i,r-w,0);
      const e=at(i,r-w*.22,-depth), q=at(i+1,r-w*.22,-depth);
      const h=at(i,r-w*.8,-depth), k=at(i+1,r-w*.8,-depth);
      f.tri(a,b,c,col); f.tri(a,c,d,col);
      if(depth){
        f.tri(a,e,q,col); f.tri(a,q,b,col);
        f.tri(c,k,h,col); f.tri(c,h,d,col);
      }
    }
  }
  function wheel(f,x,y,z,r,teeth){
    const at=(a,t,h=0)=>[x+t*r*cos(a),y+t*r*sin(a),z+h];
    rim(f,x,y,z,r,r*.19,.055,24,teeth?0x944524:walnut);
    rim(f,x,y,z+.002,r*.94,r*.036,0,24,gold);
    for(let i=0;i<8;i++){
      const a=i*PI/4;
      f.beam(at(a,.1,-.023),at(a,teeth?.86:1.22,-.023),r*.067,honey);
      if(!teeth)f.beam(at(a,1.13,-.023),at(a,1.31,-.023),.027,oak);
    }
    if(teeth)for(let i=0;i<teeth;i++){
      const a=tau*(i+.5)/teeth;
      f.beam(at(a,.98,-.03),at(a,1.125,-.03),r*.075,0xa15e2a);
    }
    f.beam([x,y,z-.17],[x,y,z+.024],r*.24,iron);
    f.beam([x,y,z+.024],[x,y,z+.045],r*.15,gold);
  }
  function lantern(x,y,z){
    rod(x,y,z,.11,.095,.055,iron);
    rod(x,y+.055,z,.073,.08,.166,0xffca64,2);
    for(const i of [-1,1])for(const j of [-1,1])
      rod(x+i*.06,y+.05,z+j*.06,.01,.01,.177,bronze,6,5);
    rod(x,y+.22,z,.106,.042,.07,iron);
    rod(x,y+.29,z,.03,.03,.024,gold);
    beam([x-.042,y+.27,z],[x,y+.36,z],.009,bronze);
    beam([x+.042,y+.27,z],[x,y+.36,z],.009,bronze);
  }
  function compass(x,y,z,r,colors){
    const point=(a,d)=>[x+r*d*cos(a),y,z+r*d*sin(a)];
    for(let i=0;i<8;i++){
      const a=i*PI/4, tip=point(a,i%2?.68:1);
      tri(point(a,0),point(a-PI/8,.26),tip,colors[0]);
      tri(point(a,0),tip,point(a+PI/8,.26),colors[1]);
    }
  }

  if(room.key==='mill'){
    // Two millstones and a braced oak gear train, with a shaft to the sails.
    const m=alcove(.86,1.175);
    m.block(0,0,.83,.592);
    m.box(0,.25,0,.82,.5,.583,walnut);
    for(const i of [-1,1])m.box(i*.339,.36,.258,.091,.72,.1,oak);
    m.rod(0,.50,0,.35,.35,.144,0x998071,6,18);
    m.rod(0,.647,0,.35,.347,.128,0xd3c3a0,6,18);
    m.rod(0,.775,0,.18,.105,.061,iron);
    m.box(0,1.633,-.058,.146,1.734,.146,walnut);
    m.box(0,1.827,-.074,.83,.125,.164,oak);
    for(const s of [-1,1]){
      m.beam([s*.326,1.831,-.1],[0,2.175,-.1],.051,oak);
      m.box(s*.339,.65,.258,.103,.063,.111,iron);
    }
    m.box(0,.319,.297,.49,.21,.034,oak);
    m.box(0,.319,.321,.122,.029,.037,iron);
    for(const h of [.89,2.29])m.rod(0,h,-.058,.113,.113,.085,iron);
    wheel(m,-.036,1.33,.073,.39,18);
    wheel(m,.296,1.827,.073,.193,9);
    // Filled flour bin and a sheaf of wheat on the other side of the mill.
    const k=alcove(-.86,1.196);
    k.block(0,0,.77,.54);
    k.box(0,.306,0,.72,.61,.47,oak);
    for(const y of [.09,.55])k.box(0,y,0,.75,.075,.5,walnut);
    k.box(0,.648,0,.81,.08,.54,honey);
    k.rod(-.162,.688,0,.127,.155,.34,0xbb4827);
    k.rod(-.162,.998,0,.165,.165,.056,0xe19352);
    k.rod(-.162,.897,0,.149,.151,.042,linen);
    k.rod(-.162,.926,0,.153,.153,.014,blue);
    for(let i=-3;i<=3;i++){
      const x=-.162+i*.08, y=1.58-.026*i*i+(i%2)*.046, z=.045*cos(i*2.5);
      k.beam([-.162,.94,0],[x,y,z],.008,0xc59640);
      for(let j=0;j<5;j++){
        const a=x-i*.008*j,b=y-j*.027,d=j%2?1:-1;
        k.tri([a-.014,b,z],[a+.014,b,z],[a+d*.045,b+.059,z],j%2?gold:0xef9d2b);
        k.tri([a+.012*d,b+.035,z],[a+d*.045,b+.059,z],[a+.032*d,b+.026,z],j%2?0xfde08d:0xe99821);
      }
    }
    k.rod(.182,.688,0,.115,.175,.14,blue);
    k.rod(.182,.826,0,.163,.046,.075,linen);
    k.beam([.19,.85,0],[.315,1.032,0],.019,oak);
    // Sacks sit under the window. A pieced runner picks up the grain colors.
    for(const [x,r,h] of [[-.18,.194,.475],[.214,.208,.568]]){
      const z=-1.195;
      block(x,z,2*r,2*r);
      rod(x,0,z,r*.8,r,h*.36,0xd8aa70);
      rod(x,.36*h,z,r,.8*r,h*.51,0xeac491);
      rod(x,.87*h,z,.8*r,.044,h*.19,linen);
      rod(x,1.048*h,z,.058,.058,.039,red);
      rod(x,1.048*h+.039,z,.045,.09,.068,linen);
      rod(x,.54*h,z,r*.951,r*.932,.031,red);
    }
    box(0,.009,.035,1.01,.017,1.403,0x216f72);
    for(const s of [-1,1]){
      for(const [o,w,col] of [[.654,.045,linen],[.572,.082,0xe78441],[.51,.015,gold]])
        box(0,.02,.035+s*o,1.006,.004,w,col);
      box(s*.446,.021,.035,.024,.004,.97,honey);
    }
    compass(0,.024,.035,.326,[honey,linen]);
    beam([.58,2.5,-1.08],[.58,2.084,-1.08],.01,iron);
    lantern(.58,1.728,-1.08);
  }

  if(room.key==='beacon'){
    // Chart table and sailboat model on a crimson signal cloth.
    const z=-.979;
    block(0,z,1.22,.54);
    box(0,.793,z,1.22,.088,.54,oak);
    box(0,.705,z,1.134,.1,.444,blue);
    for(const i of [-1,1])for(const j of [-1,1]){
      const x=i*.504,t=z+j*.182;
      box(x,.382,t,.084,.764,.085,blue);
      box(x,.12,t,.092,.042,.092,bronze);
    }
    box(-.371,.842,z,.389,.009,.539,red);
    box(-.371,.746,z+.271,.389,.19,.01,red);
    box(-.371,.667,z+.278,.39,.025,.009,linen);
    box(.067,.843,z,.466,.009,.425,linen);
    box(.067,.849,z,.407,.004,.379,0x78bcb8);
    const pts=[[-.079,-.031],[-.058,-.17],[.027,-.15],[.121,-.079],[.173,.015],[.074,.12],[.028,.046],[-.038,.066]];
    for(const [i,[x,t]] of pts.entries()){
      const [a,b]=pts[(i+1)%pts.length];
      tri([.05,.853,z-.03],[x,.853,z+t],[a,.853,z+b],0x988843);
    }
    compass(.201,.854,z+.111,.055,[red,blue]);
    lantern(.441,.837,z);
    const boat=alcove(0,.979);
    boat.box(-.371,.875,0,.174,.056,.094,walnut);
    boat.box(-.371,.948,0,.322,.088,.095,blue);
    boat.box(-.371,.991,0,.37,.024,.117,linen);
    for(const s of [-1,1]){
      boat.tri([-.371+s*.161,.912,.047],[-.371+s*.161,.989,.047],[-.371+s*.185,.989,.047],blue);
      for(let i=0;i<4;i++)boat.box(-.47+i*.066,.952,s*.049,.018,.018,.009,gold);
    }
    boat.beam([-.389,1,0],[-.389,1.362,0],.009,oak);
    boat.tri([-.404,1.031,0],[-.403,1.283,0],[-.532,1.031,0],linen);
    boat.tri([-.372,1.032,0],[-.372,1.312,0],[-.207,1.032,0],0xffda85);
    boat.tri([-.390,1.36,0],[-.390,1.296,0],[-.294,1.329,0],red);
    const helm=alcove(.788,1.34), buoy=alcove(-.788,1.34);
    for(const f of [helm,buoy]){
      f.box(0,1.434,0,.707,1.028,.063,blue);
      f.block(0,.109,.76,.249);
      for(const t of [-1,1])for(const b of [-1,1])
        f.box(t*.288,1.434+b*.434,.038,.035,.035,.019,gold);
      for(const h of [.919,1.951])f.box(0,h,0,.742,.046,.104,honey);
    }
    wheel(helm,0,1.416,.178,.305);
    rim(buoy,0,1.414,.137,.342,.117,.106,32,i=>(i+2)%8<4?red:linen);
    buoy.beam([0,1.908,.04],[-.213,1.653,.062],.014,honey);
    buoy.beam([0,1.908,.04],[.213,1.653,.062],.014,honey);
    for(const s of [-1,1]){
      const f=alcove(s*1.64,1.145);
      f.block(0,0,.435,.44);
      f.rod(0,0,0,.206,.22,.441,oak);
      for(const h of [.057,.345])f.rod(0,h,0,.226,.226,.043,iron);
      f.rod(0,.441,0,.222,.222,.033,honey);
      for(let j=0;j<4;j++)f.rod(0,.474+j*.034,0,.164,.164,.032,linen,6,12);
      f.rod(0,.608,0,.09,.09,.005,walnut);
    }
    rod(0,0,.072,.635,.635,.015,blue,6,24);
    compass(0,.017,.072,.548,[linen,gold]);
  }

  if(room.key==='observatory'){
    // An orrery. Flat annular strips give the orbital planes independent tilts.
    const z=-1.18,cy=1.375;
    block(0,z,1.03,.94);
    rod(0,0,z,.462,.445,.109,walnut,6,20);
    rod(0,.109,z,.34,.206,.529,blue);
    rod(0,.599,z,.252,.434,.094,bronze);
    rod(0,.693,z,.47,.47,.104,0x162844,6,24);
    rod(0,.796,z,.478,.478,.026,gold,6,24);
    rod(0,.822,z,.164,.034,.143,bronze);
    rod(0,.957,z,.024,.024,.43,gold);
    orb(0,cy,z,.145,.145,.145,0xffb33d,2);
    for(const [r,tilt,turn,a,rp,col] of [
      [.227,.26,-.28,1.97,.042,0xdd5831],[.306,-.414,.04,.345,.062,0x70e1da],
      [.406,.581,-.16,3.36,.093,0xea9150],[.512,.93,.17,.76,.078,0x2c93d4]
    ]){
      const at=(angle,dist)=>{
        const x=dist*cos(angle), d=dist*sin(angle);
        return [x*cos(turn)+d*cos(tilt)*sin(turn),cy+d*sin(tilt),z+d*cos(tilt)*cos(turn)-x*sin(turn)];
      };
      for(let i=0;i<32;i++){
        const u=i*tau/32,v=(i+1)*tau/32;
        tri(at(u,r-.009),at(v,r-.009),at(v,r+.009),gold);
        tri(at(u,r-.009),at(v,r+.009),at(u,r+.009),gold);
      }
      const p=at(a,r);
      beam([0,cy,z],p,.009,bronze);
      orb(...p,rp,rp,rp,col);
    }
    const outer=alcove(0,-z);
    rim(outer,0,cy,0,.561,.03,.018,48,bronze);
    for(let i=0;i<24;i++){
      const a=i*PI/12,t=i%3?.515:.476;
      outer.beam([.556*cos(a),cy+.556*sin(a),.005],[t*cos(a),cy+t*sin(a),.005],.008,gold);
      const tick=(u,v)=>[.471*sin(a)+u*cos(a),.742+v,z+.471*cos(a)-u*sin(a)];
      const h=i%3?.014:.029;
      tri(tick(-.015,h),tick(.015,h),tick(.015,-h),gold);
      tri(tick(-.015,h),tick(-.015,-h),tick(.015,-h),gold);
    }
    // A star atlas on midnight-blue panels.
    for(const s of [-1,1]){
      const f=alcove(.791*s,1.66);
      f.box(0,1.371,0,1.02,1.35,.037,0x18284c);
      for(const n of [-1,1]){
        f.box(n*.5,1.37,.024,.039,1.379,.042,honey);
        f.box(0,1.37+n*.666,.026,1.03,.037,.038,honey);
      }
      const stars=s===1?
        [[-.354,.105],[-.32,.284],[-.13,.235],[.01,.023],[.22,.056],[.32,-.163],[.126,-.278],[.01,.023]]:
        [[-.284,.42],[-.095,.314],[.124,.359],[.039,.094],[-.135,-.073],[.143,-.288],[.365,-.136]];
      let prev;
      for(const [x,y] of stars){
        const p=[x,1.394+y,.047];
        if(prev)f.beam(prev,p,.007,0xaecae8);
        prev=p;
        for(const sign of [-1,1])
          f.tri([x-.047,p[1],.059],[x+.047,p[1],.059],[x,p[1]+sign*.077,.059],gold,2);
      }
      for(let i=0;i<18;i++){
        const x=.401*sin(i*41+s),y=1.385+.568*cos(i*137);
        f.tri([x-.012,y,.03],[x+.012,y,.03],[x,y+.026,.03],linen,2);
      }
      f.block(0,.125,.835,.342);
      f.box(0,.352,.109,.884,.704,.336,walnut);
      f.box(0,.712,.117,.936,.053,.381,oak);
      for(let j=0;j<3;j++){
        f.box(0,.149+j*.212,.287,.808,.174,.027,blue);
        for(const t of [-1,1])f.box(.245*t,.149+j*.212,.315,.089,.027,.04,gold);
      }
      for(let j=0;j<3;j++){
        const x=.16*s+.033*j,y=.741+j*.068;
        f.box(x,y+.03,.12,.303,.058,.219,(s<0?[0x2c8875,0xac6139,0x7b467d]:[red,blue,bronze])[j]);
        f.box(x,y+.03,.228,.258,.038,.013,linen);
      }
    }
    rod(0,0,.19,.78,.78,.015,0x25305e,6,32);
    compass(0,.017,.19,.676,[gold,0x7b72c2]);
    for(let i=0;i<16;i++){
      const a=i*PI/8;
      box(.705*cos(a),.018,.19+.705*sin(a),.052,.005,.052,gold,-a+PI/4);
    }
  }
}
