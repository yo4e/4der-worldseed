// Household details in the room's local frame. +Z faces the doorway.
// A point on the floor retains the same relation to the work when the lot moves.
const walnut=0x663c2f, cedar=0xa45b36, oak=0xd88c4e, honey=0xf2b863;
const paper=0xfff0cf, chalk=0xfff9e7, teal=0x167c7c, pine=0x135859;
const red=0xc2402c, navy=0x274563, brass=0xe5a444, iron=0x413643;
const foliage=[0x28795b,0x569855,0x9dbd54,0x2a766e];

// The contact shadows use these same centres, radii and footprints.
export const studioProps={
  cup:[-1.45,-1.09,.093],palette:[-.96,-.991,.183],vase:[1.34,-1.1,.142]
};
export const studioTables=[
  [-1.214,-1.074,1.066,.608,.782],[1.305,-1.098,.771,.545,.522]
];
export function homeFurnish(room,{box,rod,orb,beam,tri,block,finish}){
  // Small printed and painted details are plane patches, not thick boxes.
  function quad(a,b,c,d,color,coat){
    tri(a,b,c,color,6,coat);
    tri(c,d,a,color,6,coat);
  }
  function print(x,y,z,w,h,color,coat){
    quad([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],color,coat);
  }
  function mat(x,z,w,d,color,y=.009){
    quad([x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2],color,finish.FABRIC);
  }
  function rug(x,z,w,d,color,trim){
    mat(x,z,w,d,color);
    for(const s of [-1,1]){
      mat(x+s*(w/2-.052),z,.023,d-.088,trim,.011);
      mat(x,z+s*(d/2-.055),w-.09,.023,trim,.011);
      for(let i=-4;i<=4;i++){
        const a=x+i*w*.091,b=z+s*(d/2-.135);
        quad([a-.046,.012,b],[a,.012,b-.035],[a+.046,.012,b],[a,.012,b+.035],
             i%2?trim:paper);
        mat(a,z+s*(d/2+.018),.022,.046,paper,.008);
      }
    }
  }

  function table(x,z,w,d,h){
    block(x,z,w,d);
    box(x,h-.032,z,w,.064,d,oak,0,6,room.key==='west'?finish.STUDIO_TABLE:undefined);
    box(x,h-.105,z,w-.096,.085,d-.09,cedar);
    for(const a of [-1,1])for(const b of [-1,1])
      box(x+a*(w*.5-.075),(h-.145)/2,z+b*(d*.5-.075),.062,h-.145,.062,walnut);
  }
  function shade(x,y,z,r,color){
    rod(x,y,z,r,.52*r,r*.87,color);
    rod(x,y-.012,z,r+.003,r+.003,.019,brass);
    orb(x,y-.014,z,r*.42,.052,r*.42,0xffdf93,2);
  }
  function pendant(x,z,color){
    beam([x,2.392,z],[x,2.18,z],.011,iron);
    rod(x,2.145,z,.062,.039,.062,brass,6,8);
    shade(x,1.985,z,.192,color);
  }
  function pot(x,y,z,r,h,c){
    // A continuous skin and a single soil cap. The pot beside the easel
    // has room for a rolled, glazed lip around the recessed soil.
    const studio=room.key==='west',n=studio?14:r<.13?6:8;
    const ring=(i,d,v)=>[x+d*r*Math.sin(i*2*Math.PI/n),y+h*v,z+d*r*Math.cos(i*2*Math.PI/n)];
    for(let i=0;i<n;i++){
      const a=ring(i,.71,0),b=ring(i+1,.71,0);
      const p=ring(i,.98,.84),q=ring(i+1,.98,.84);
      const j=ring(i,1.09,1.03),k=ring(i+1,1.09,1.03);
      quad(a,b,q,p,c,finish.GLAZE);quad(p,q,k,j,c,finish.GLAZE);
      if(studio){
        const edge=ring(i,1.085,1.062),next=ring(i+1,1.085,1.062);
        const inside=ring(i,.96,1.041),after=ring(i+1,.96,1.041);
        quad(j,k,next,edge,0x163352,finish.GLAZE);
        quad(edge,next,after,inside,0x527495,finish.GLAZE);
        tri(inside,after,[x,y+h*.98,z],0x472824);
      }else tri(j,k,[x,y+h*.98,z],walnut);
    }
  }
  function leaf(x,y,z,dx,dy,dz,w,k){
    // Creased leaves catch a different amount of lamplight on each half.
    const stem=[x,y,z],tip=[x+dx,y+dy,z+dz],length=Math.hypot(dx,dy)||1;
    const a=x+dx*.54,b=y+dy*.54,c=z+dz*.54;
    const left=[a-dy*w/length,b+dx*w/length,c],right=[a+dy*w/length,b-dx*w/length,c];
    const mid=[a,b,c+w*.67];
    quad(stem,left,tip,mid,foliage[k%4]);
    quad(stem,mid,tip,right,foliage[(k+1)%4]);
  }
  function plant(x,y,z,r,c){
    pot(x,y,z,r,1.28*r,c);
    for(let i=0;i<14;i++){
      const a=i*2.4,d=(.83+.39*(i%3))*r;
      leaf(x,y+1.22*r,z,Math.sin(a)*d,(1.21+Math.cos(i*4)*.74)*r,
        Math.cos(a)*d,.33*r,i);
    }
  }

  // The petals lean up towards the light and fold back around a raised disc.
  function flower(x,y,z,r,c,center,n,tilt){
    const s=Math.sin(tilt),t=Math.cos(tilt);
    const p=(a,k,v)=>[x+r*k*Math.cos(a),y+r*(t*k*Math.sin(a)+s*v),z+r*(t*v-s*k*Math.sin(a))];
    const sunflower=room.key==='west';
    const peak=p(0,0,.29);
    if(sunflower)n+=6;
    for(let i=0;i<n;i++){
      const step=2*Math.PI/n,a=i*step,b=a+step;
      const heart=sunflower?.37:.27;
      const u=p(a,heart,.18),v=p(b,heart,.18);
      const radius=sunflower?.96+.05*Math.sin(i*4.3):i%2?.98:1;
      const l=p(a,.77,-.08),tip=p((a+b)/2,radius,.09),h=p(b,.77,-.08);
      tri(u,l,tip,c);tri(tip,v,u,sunflower?0xeca01b:c);tri(v,tip,h,c);
      tri(peak,u,v,sunflower?0x7b3e18:center,6,sunflower?finish.SEEDS:0);
    }
  }
  function bunch(x,y,z,r,h,count,palette,c){
    const top=y+h;
    pot(x,y,z,r,h,c);
    for(let i=0;i<count;i++){
      const a=i*2.4,spread=i===0?0:r*(i%2?1.33:1.03);
      const dx=spread*Math.cos(a),dz=spread*Math.sin(a)*.57;
      const rise=r*(i===0?2.64:1.23+.59*(1+Math.sin(a*.44)));
      const base=[x+dx*.24,top,z+dz*.19],tip=[x+dx,top+rise,z+dz];
      beam(base,tip,.009,foliage[0]);
      for(const s of [-1,1]){
        const f=s>0?.31:.63;
        leaf(x+dx*(.24+.76*f),top+rise*f,z+dz*(.19+.81*f),s*r*.82,.68*r,dz,.214*r,i+(s>0?1:0));
      }
      flower(...tip,(i===0?.79:.61)*r,palette[i%palette.length],i%2?0xffc431:0x833e21,
        i%2?6:8,.18+.19*(i%3));
    }
  }

  function studio(){
    rug(.02,-.24,1.43,1.39,0x2d8986,0xffbc68);
    pendant(-.81,-.51,teal);

    // A wood easel, its clamp, and a framed gouache of a neighbouring cape.
    block(0,-1.014,.99,.59);
    for(const s of [-1,1])
      beam([s*.438,.012,-.807],[s*.135,1.788,-1.028],.041,cedar);
    beam([0,.011,-1.283],[0,1.69,-.97],.041,walnut);
    box(0,1.542,-1.024,.096,.79,.061,oak);
    box(0,.452,-.836,.748,.069,.044,walnut);
    box(0,.813,-.822,1.23,.062,.22,cedar);
    box(0,.849,-.72,1.243,.047,.029,oak);
    box(0,1.273,-.906,1.157,.856,.055,walnut);
    box(0,1.273,-.871,1.129,.829,.025,paper,0,6,finish.CANVAS);
    box(0,1.704,-.891,.248,.101,.115,oak);
    orb(0,1.706,-.82,.025,.025,.023,brass);

    // All painted layers face the viewer. Each one advances by half a millimetre.
    let plane=-.856;
    const point=([x,y])=>[x,y,plane];
    const layer=()=>{plane+=.00055};
    function paint(c,...pts){
      layer();
      for(let i=1;i<pts.length-1;i++)tri(point(pts[0]),point(pts[i]),point(pts[i+1]),c,6,finish.GOUACHE);
    }
    function stripe(x,y,w,h,c){layer();print(x,y,plane,w,h,c,finish.GOUACHE)}
    stripe(0,1.27,1.035,.72,0x8acfe0);
    stripe(0,1.376,1.035,.137,0xffda96);
    for(let i=0;i<18;i++){
      const a=i*Math.PI/9,b=(i+1)*Math.PI/9;
      const sun=t=>[-.225+.092*Math.cos(t),1.462+.092*Math.sin(t)];
      paint(0xfff2a4,[-.225,1.462],sun(a),sun(b));
    }
    stripe(-.34,1.513,.17,.016,chalk);
    stripe(.339,1.55,.21,.013,chalk);
    paint(0x6a94ad,[-.517,1.33],[-.517,1.406],[-.42,1.45],[-.289,1.33]);
    paint(0x497d9d,[-.437,1.33],[-.27,1.393],[-.128,1.33]);
    stripe(0,1.123,1.035,.426,0x197ca1);
    stripe(0,1.246,1.035,.165,0x43b8c4);
    for(let i=0;i<11;i++)stripe(-.22+.042*Math.sin(i*4),1.309-i*.013,.08+.039*Math.cos(i*9),.005,0xffebaa);
    for(let i=0;i<10;i++)stripe(-.45+((i*7)%11)*.081,.945+i*.035,.061,.006,0xbfe8df);
    paint(0x275968,[-.102,1.087],[.051,1.218],[.196,1.273],[.517,1.219],[.517,1.009]);
    paint(0x599b5e,[-.102,1.087],[.085,1.308],[.26,1.342],[.517,1.274],[.517,1.14]);
    paint(0xa9c863,[.031,1.213],[.085,1.308],[.26,1.342],[.517,1.274],[.395,1.244]);
    paint(0x41844c,[-.517,.91],[-.517,1.076],[-.124,.91]);
    paint(0xfffbdf,[.091,1.299],[.117,1.482],[.173,1.482],[.198,1.299]);
    stripe(.145,1.386,.072,.031,red);
    stripe(.145,1.473,.114,.018,navy);
    stripe(.145,1.507,.067,.054,0xfff191);
    paint(red,[.086,1.534],[.145,1.596],[.204,1.534]);
    for(let i=0;i<5;i++){
      const x=.276+i*.049,y=1.284-i*.014;
      paint(0x154f52,[x-.042,y],[x,y+.094+.073*Math.sin(i*2)**2],[x+.039,y]);
    }
    paint(paper,[-.386,1.115],[-.327,1.217],[-.327,1.115]);
    paint(red,[-.317,1.115],[-.317,1.241],[-.261,1.115]);
    paint(navy,[-.399,1.103],[-.249,1.103],[-.271,1.081],[-.373,1.081]);

    table(...studioTables[0]);
    const [cx,cz,cr]=studioProps.cup,[px,pz,pr]=studioProps.palette,[vx,vz,vr]=studioProps.vase;
    rod(cx,.782,cz,cr,.097,.158,teal,6,14,finish.GLAZE);
    rod(cx,.937,cz,.099,.099,.007,0x4aaba3,6,14,finish.GLAZE);
    rod(cx,.944,cz,.091,.091,.001,0x153c3b,6,14);
    for(let i=0;i<6;i++){
      const dx=(i-2.5)*.051;
      const end=[cx+dx,1.146+.061*Math.sin(i),cz+.068*Math.sin(i*2)];
      const start=[cx,.858,cz], part=t=>start.map((v,j)=>v+(end[j]-v)*t);
      beam(start,end,.008,oak);
      beam(part(.76),part(.94),.011,brass);
      orb(...end,.016,.039,.016,[pine,red,brass][i%3]);
    }
    rod(px,.784,pz,pr,pr,.021,paper,6,16,finish.CANVAS);
    for(let i=0;i<6;i++)
      orb(px+.122*Math.cos(i),.807,pz+.122*Math.sin(i),.03,.012,.024,[red,honey,teal,navy,iron,oak][i]);
    block(-1.09,-.435,.407,.407);
    rod(-1.09,.445,-.435,.225,.214,.061,cedar);
    for(let i=0;i<3;i++){
      const a=Math.PI*2*i/3;
      beam([-1.09+.201*Math.cos(a),.01,-.435+.201*Math.sin(a)],
        [-1.09+.104*Math.cos(a),.455,-.435+.104*Math.sin(a)],.022,walnut);
    }
    table(...studioTables[1]);
    bunch(vx,.524,vz,vr,.284,5,[0xffbb25,0xffd13a,0xf5a61e],navy);
    // Unfinished panels, nested by height.
    block(1.572,.594,.408,.755);
    for(let i=0;i<3;i++){
      const x=1.685-.081*i,h=1.116-i*.253;
      box(x,h/2,.605,.048,h,.75-.089*i,cedar);
      box(x-.029,h/2,.605,.019,h-.08,.686-.089*i,i===2?0xb4dcd0:paper);
    }
  }

  function library(){
    const bindings=[navy,red,pine,0xce884a,0x843a48,0x22747b,0xe0b36e,0x647250];
    rug(0,-.234,1.25,1.788,0xa73f3b,0xf4b863);
    const depth=-1.246;
    block(0,depth,1.145,.351);
    box(0,1.035,-1.402,1.137,2.07,.046,0x452329);
    for(const s of [-1,1]){
      box(.555*s,1.036,depth,.052,2.072,.355,cedar);
      box(.555*s,1.038,-1.07,.029,2.071,.022,oak);
    }
    box(0,.077,depth,1.169,.154,.377,walnut);
    box(0,2.09,depth,1.204,.075,.402,walnut);
    box(0,2.05,depth,1.178,.035,.38,oak);
    for(let row=0;row<6;row++){
      const base=.185+row*.313, direction=row%2?1:-1;
      box(0,base-.022,depth,1.08,.044,.36,cedar);
      print(0,base-.013,-1.065,1.067,.02,oak);
      const count=[12,8,6,13,8,11][row];
      let edge=-.52;
      for(let i=0;i<count;i++){
        const w=.058+.036*(.5+.5*Math.sin(i*4+row)),h=.181+.078*(.5+.5*Math.cos(2.1*i+row*3));
        if(edge+w>.526)break;
        const x=(edge+w/2)*direction,z=-1.193-.021*Math.cos(i*row+2*i);
        box(x,base+h/2,z,w-.003,h,.183,bindings[(row*3+i*5)%bindings.length]);
        print(x,base+h*.77,z+.093,w-.011,.009,honey);
        if(i%3===0)print(x,base+h*.4,z+.093,w*.71,.045,paper);
        edge+=w;
      }
      if(count<9&&row!==2){
        for(let i=0;i<3;i++){
          box(direction*(.337+.023*Math.sin(i)),base+.035+i*.067,-1.201,.283,.067,.216,bindings[(i+row)%8]);
          print(direction*(.337+.023*Math.sin(i)),base+.035+i*.067,-1.09,.274,.049,paper);
        }
      }
    }
    // A little brass clock occupies the break in the third shelf.
    const clock=-.291;
    box(clock,.84,-1.196,.296,.082,.189,brass);
    function dial(r,z,color){
      for(let i=0;i<18;i++){
        const xy=t=>[clock+r*Math.sin(t*Math.PI/9),.944+r*Math.cos(t*Math.PI/9),z];
        tri([clock,.944,z],xy(i),xy(i+1),color);
      }
    }
    dial(.127,-1.101,brass);dial(.105,-1.096,chalk);
    for(const x of [-1,1])beam([clock,.944,-1.087],[clock+x*.044,.998+.017*x,-1.087],.008,iron);
    plant(.322,2.128,-1.236,.056,teal);

    // Small reading corner and its floor lamp.
    block(-1.173,-.87,.84,.844);
    box(-1.173,.231,-.899,.788,.291,.658,walnut);
    box(-1.173,.399,-.846,.73,.139,.671,0x398577);
    box(-1.173,.683,-1.184,.72,.712,.144,0x2e726b);
    for(const s of [-1,1]){
      box(-1.173+.364*s,.425,-.88,.134,.44,.756,pine);
      box(-1.173+.364*s,.648,-.88,.159,.093,.769,0x419887);
    }
    box(-1.175,.611,-1.001,.393,.285,.124,brass,-.097);
    box(-1.169,.611,-.931,.238,.06,.026,0xffdb91,-.097);
    block(-1.624,-.426,.237,.237);
    rod(-1.624,.006,-.426,.159,.136,.049,walnut);
    rod(-1.624,.053,-.426,.019,.019,1.332,brass,6,8);
    shade(-1.624,1.352,-.426,.201,0xffce8d);

    table(1.182,-.987,1.152,.644,.741);
    rod(1.584,.742,-1.16,.128,.11,.039,brass);
    beam([1.584,.768,-1.16],[1.584,1.172,-1.16],.018,brass);
    beam([1.584,1.172,-1.16],[1.466,1.172,-1.03],.018,brass);
    box(1.466,1.155,-1.03,.281,.111,.176,teal,-.24);
    box(1.466,1.094,-1.03,.244,.018,.142,0xffe6a6,-.24,2);
    // The two halves of the book rise from its spine.
    box(1.059,.758,-.93,.468,.034,.352,red);
    for(const s of [-1,1]){
      quad([1.059,.775,-1.098],[1.059+s*.213,.803,-1.098],
        [1.059+s*.213,.803,-.764],[1.059,.775,-.764],chalk);
      for(let i=0;i<8;i++){
        const u=1.059+s*.034,v=1.059+s*.177,z=-1.054+i*.031;
        quad([u,.781,z],[v,.801,z],[v,.801,z+.006],[u,.781,z+.006],cedar);
      }
    }
    mat(1.059,-.8,.016,.173,red,.782);
    block(1.135,-.302,.473,.438);
    box(1.135,.431,-.302,.467,.063,.421,oak);
    for(const s of [-1,1]){
      box(1.135+s*.183,.39,-.123,.034,.78,.034,walnut);
      box(1.135+s*.183,.201,-.465,.034,.402,.034,walnut);
    }
    box(1.135,.773,-.123,.471,.113,.049,cedar);
    table(-1.493,.834,.533,.687,.69);
    for(let i=0;i<5;i++)
      box(-1.493,.724+i*.068,.834,.265,.068,.414,bindings[i],Math.sin(i)*.19);
  }

  function florist(){
    const terracotta=0xc6623b;
    rug(0,-.192,1.742,1.307,0xffc771,0xd06842);
    pendant(.842,-.914,0xc75037);
    table(0,-1.039,1.637,.663,.734);
    // A broad creamware vase with a cobalt stripe.
    bunch(0,.737,-1.095,.224,.329,9,[0xf45043,0xffe3cf,0xffa623,0xf08398,0xfff8ed],paper);
    rod(0,.818,-1.095,.184,.196,.052,navy,6,8);
    rod(0,.889,-1.095,.2,.202,.016,teal,6,8);
    for(let i=0;i<3;i++){
      const x=.385+.107*i;
      rod(x,.737,-.941,.042,.042,.101,oak,6,6);
      rod(x,.749,-.941,.057,.056,.075,[red,honey,pine][i],6,6);
    }
    // Rolls of wrapping paper with hollow ends.
    for(let i=0;i<4;i++){
      const x=-.679+i*.081,h=.191+i%3*.054;
      rod(x,.737,-1.095,.039,.039,h,[0xffd2a1,teal,0xed9fa3,paper][i],6,6);
      mat(x,-1.095,.031,.031,walnut,.739+h);
    }
    table(-1.363,-1.044,.812,.542,.491);
    table(1.359,-1.053,.8,.522,.328);
    bunch(-1.423,.494,-1.067,.156,.331,5,[0xffb93d,0xffd551],teal);
    bunch(1.336,.331,-1.041,.158,.375,6,[0xf2d4ed,0xaa84c2,0xe26c6a],0x7a9eab);
    block(-1.489,-.38,.51,.44);
    pot(-1.489,0,-.38,.227,.231,terracotta);
    for(let i=0;i<15;i++){
      const a=i*2.4;
      leaf(-1.489,.224,-.38,.219*Math.sin(a),.548+.267*Math.sin(i*4),.235*Math.cos(a),.072,i);
    }
    // Hanging basket and a trailing vine in front of the far wall.
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3;
      beam([-1.343,2.392,-.948],[-1.343+.14*Math.cos(a),1.944,-.948+.14*Math.sin(a)],.007,cedar);
    }
    plant(-1.343,1.767,-.948,.133,terracotta);
    for(let i=0;i<8;i++){
      const x=-1.214+.023*Math.sin(i),y=1.941-i*.054;
      const u=-1.214+.023*Math.sin(i+1);
      quad([x-.005,y,-.876],[x+.005,y,-.876],[u+.005,y-.054,-.876],[u-.005,y-.054,-.876],foliage[0]);
      leaf(x,y,-.876,i%2?.082:-.078,-.075,.02,.036,i);
    }
    // A brass watering can, a cup of cuttings, and nesting clay pots.
    table(1.496,.287,.491,1.027,.488);
    rod(1.487,.489,.411,.148,.137,.241,teal);
    rod(1.487,.719,.411,.145,.145,.026,brass);
    rod(1.487,.74,.411,.108,.108,.011,pine);
    beam([1.487,.531,.325],[1.47,.824,.032],.032,teal);
    beam([1.47,.824,.032],[1.469,.848,.009],.056,brass);
    beam([1.487,.517,.512],[1.487,.548,.664],.015,brass);
    beam([1.487,.548,.664],[1.487,.709,.664],.015,brass);
    beam([1.487,.709,.664],[1.487,.723,.523],.015,brass);
    plant(1.521,.492,-.09,.094,paper);
    block(-1.536,.785,.529,.564);
    box(-1.536,.128,.785,.523,.256,.562,oak);
    box(-1.536,.222,.785,.54,.045,.576,cedar);
    for(let i=0;i<3;i++){
      const x=-1.536+.132*Math.cos(i*2.095),z=.785+.138*Math.sin(i*2.095);
      pot(x,.259,z,.093,.162,terracotta);
      if(i===1)pot(x,.33,z,.093,.162,terracotta);
    }
  }

  // Two pieces of local colour on the return walk. Bunting over the left
  // window, and a little framed print at eye level beside the right one.
  function wallArt(colors){
    const knot=i=>[-1.828,2.154-.145*Math.sin(i*Math.PI/10),-1.18+i*.231];
    for(let i=0;i<10;i++){
      const a=knot(i),b=knot(i+1);
      quad(a,b,[b[0],b[1]+.009,b[2]],[a[0],a[1]+.009,a[2]],walnut);
      tri(a,b,[a[0]+.019,a[1]-.219,(a[2]+b[2])/2],colors[i%3]);
    }
    const y=1.515,z=.902;
    box(1.839,y,z,.036,.733,.587,walnut);
    const p=(u,v,x=1.811)=>[x,y+v,z+u];
    function panel(x,r,h,c){
      quad(p(-r,-h,x),p(r,-h,x),p(r,h,x),p(-r,h,x),c);
    }
    panel(1.819,.268,.342,paper);
    panel(1.815,.222,.286,colors[0]);
    for(let i=0;i<16;i++){
      const pt=j=>p(.056+.096*Math.cos(j*Math.PI/8),.122+.096*Math.sin(j*Math.PI/8));
      tri(p(.056,.122),pt(i),pt(i+1),colors[1]);
    }
    tri(p(-.222,-.21,1.809),p(-.08,.148,1.809),p(.144,-.21,1.809),colors[2]);
    tri(p(-.12,.048,1.807),p(-.08,.148,1.807),p(-.017,.048,1.807),chalk);
    quad(p(-.222,-.286,1.805),p(-.222,-.161,1.805),p(.222,-.056,1.805),p(.222,-.286,1.805),pine);
    for(const v of [-.183,-.217,-.251]){
      quad(p(-.17,v,1.804),p(-.034,v,1.804),p(-.034,v+.009,1.804),p(-.17,v+.009,1.804),paper);
    }
  }
  wallArt(room.key==='west'?[0x87c8d1,0xffdb6f,red]:room.key==='east'?[navy,honey,teal]:[0xffbb95,red,teal]);
  if(room.key==='west')studio();
  if(room.key==='east')library();
  if(room.key==='north')florist();
}
