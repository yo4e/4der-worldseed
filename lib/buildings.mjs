// Original Little L 1 architecture for Worldseed. The same text is editable,
// exportable, and consumed directly by the island's mesh adapter.
export { drawBuildings, buildingLimits } from './little-mesh.mjs';

const roofs = {
  clay: ['#cf5834','#b3462c','#e28a4f'],
  blue: ['#386986','#2e526c','#63939c'],
  wood: ['#97633f','#74492e','#bb8554']
};
const flowers = {
  spring:['#ff7592','#f9db59'], summer:['#df3e36','#fff2aa'],
  autumn:['#ff9c24','#c33232'], winter:['#b53741','#fafaff']
};
const deg = 180/Math.PI;
const degrees = a => a*deg;
const number = x => {
  if (!Number.isFinite(x)) throw new RangeError('建物の座標が不正です');
  return String(Math.round(x*10000)/10000);
};

// Score a small number of oriented lots in each sector. Samples include the
// footprint perimeter so a road beside the wall remains usable.
function lots(island) {
  const v=island.sites.village;
  const choices=[-90,90,180].map(bearing=>{
    const options=[];
    for (const angle of [0, 18, -18, 36, -36, 54, -54]) {
      const a=(bearing+angle)/deg, s=Math.sin(a), c=Math.cos(a);
      for (const r of [5.15,4.8,5.55]) {
        const x=v.x+r*s, z=v.z+r*c;
        let low=Infinity, high=-Infinity, clearance=Infinity;
        for (const dx of [-2,-1,0,1,2]) for (const dz of [-1.7,0,1.7]) {
          const px=x+c*dx+s*dz, pz=z-s*dx+c*dz;
          const h=island.height(px,pz);
          low=Math.min(low,h); high=Math.max(high,h);
          clearance=Math.min(clearance,island.road(px,pz));
        }
        const badRoad=Math.max(0,1.1-clearance);
        const cost=badRoad*7+Math.abs(angle)*.012+Math.abs(r-5.15)+
          (high-low)*1.3+Math.max(0,.55-low)*8;
        options.push({x,y:high,z,yaw:bearing+angle+180,cost});
      }
    }
    return options;
  });
  let best=Infinity, answer;
  const proximity=(a,b)=>Math.max(0,5.6-Math.hypot(a.x-b.x,a.z-b.z))*30;
  for (const a of choices[0]) for (const b of choices[1]) for (const c of choices[2]) {
    const value=a.cost+b.cost+c.cost+proximity(a,b)+proximity(b,c)+proximity(c,a);
    if (value<best) { best=value; answer=[a,b,c]; }
  }
  if (!answer) throw new Error('村の敷地が見つかりません');
  return answer;
}

export function buildings(island, recipe) {
  const { port, hill, garden } = island.sites;
  const { season, landmark, seed, roof } = recipe;
  if (!Number.isInteger(seed) || seed<0 || seed>2147483647 ||
      !Object.hasOwn(roofs,roof) || !Object.hasOwn(flowers,season) ||
      !['mill','beacon','observatory'].includes(landmark))
    throw new Error('建物の設定が不正です');
  const snow=season==='winter', [tile,shade,ridge]=roofs[roof];
  const [bloom,second]=flowers[season];
  const lines=[];
  let indent=0;
  function line(...values) {
    const tokens=values.flat(2).map(x=>typeof x==='number'?number(x):x);
    lines.push('  '.repeat(indent)+tokens.join(' '));
  }
  function start(...args) { line(...args); indent++; }
  function end() { indent--; line('end'); }
  const at = (x,y,z,rx=0,ry=0,rz=0) =>
    ['at',x,y,z,...(rx||ry||rz?['rot',rx,ry,rz]:[])];
  const group = (id,...p) => start('group',id,...(p.length ? at(...p) : []));
  const box  = (id,mat,w,h,d,...p) => line('box',id,mat,w,h,d,at(...p));
  const rod  = (id,mat,r,s,h,...p) => line('rod',id,mat,r,s,h,at(...p));
  const orb  = (id,mat,w,h,d,...p) => line('orb',id,mat,w,h,d,at(...p));
  const hoop = (id,mat,r,s,...p) => line('hoop',id,mat,r,s,at(...p));
  const tri  = (id,mat,...v) => line('tri',id,mat,v);
  const use  = (id,def,...p) => line('use',id,def,at(...p));
  const post = (id,a,b,r,mat='wood') => {
    const [x,y,z]=b.map((p,i)=>p-a[i]), length=Math.hypot(x,y,z);
    rod(id,mat,r,r,length,...a,degrees(Math.acos(y/length)),degrees(Math.atan2(x,z)));
  };
  line('little 1');
  line('// Worldseed ·',landmark,season,roof);
  line('seed',seed);
  line('view',hill.x+11,hill.y+6,hill.z+18,hill.x,hill.y+4,hill.z);
  line('sky #599cc5 #ffe1ac');
  line('sun -4 8 5');
  line('water 0 #277e92');
  for (const [id,color,surface] of [
    ['cream','#fff0cd','matte'],['paint','#226466','wood'],['glass','#315964','metal'],
    ['timber','#563a32','wood'],['wood','#955733','wood'],['oak','#c68248','wood'],
    ['brass','#e0a63b','metal'],['lamp','#ffcb64','glow'],['iron','#273c46','metal'],
    ['red','#ce3c2a','matte'],['sail','#fff5da','matte'],['stone','#a9987d','rock'],
    ['tile',tile,'wood'],['shade',shade,'wood'],['ridge',ridge,'wood'],
    ['leaf',snow?'#376858':'#4c813f','leaf'],['frost','#f2f8ff','matte']
  ]) line('mat',id,color,surface);

  start('def','lantern');
  box('base','iron',.28,.06,.28,0,.03,0);
  box('light','lamp',.215,.31,.215,0,.205,0);
  box('cap','iron',.32,.07,.32,0,.38,0);
  rod('tip','brass',.105,.025,.12,0,.415,0);
  end();

  start('def','window');
  box('frame','cream',.8,1,.105,0,0,0);
  box('pane','glass',.685,.88,.05,0,0,.07);
  box('sash','cream',.052,.91,.04,0,0,.11);
  box('rail','cream',.69,.065,.04,0,.035,.11);
  box('sill','timber',1,.075,.27,0,-.5,.035);
  start('row','shutters',2,1.09,0,0,at(-.545,0,.045));
  box('panel','paint',.235,.92,.076,0,0,0);
  start('row','battens',2,0,.64,0,at(0,-.32,.044));
  box('slat','#40847d',.23,.077,.04,0,0,0);
  end(); end(); end();

  start('def','flowerbox');
  box('trough','wood',.98,.21,.28,0,0,0);
  box('rim','oak',1.03,.06,.32,0,.089,0);
  start('row','plants',4,.217,0,0,at(-.335,.15,0));
  orb('leaves','leaf',.14,.14,.127,0,0,0);
  orb('bloom',bloom,.089,.094,.085,0,.084,.071);
  orb('small',second,.058,.059,.053,.084,.1,-.047);
  end(); end();

  start('def','pot');
  rod('jar','#ac502e',.24,.33,.47,0,0,0);
  rod('lip','#db7242',.36,.36,.085,0,.405,0);
  orb('bush','leaf',.385,.28,.385,0,.56,0);
  start('ring','flowers',6,.27,at(0,.717,0));
  orb('bud',bloom,.11,.095,.11,0,0,0);
  end();
  orb('center',second,.13,.13,.13,0,.835,0);
  end();

  function house(id,lot,i) {
    const walls=['cream','#f1ca89','#c4e0d7'];
    const wall=walls[(i+seed%3)%3], h=i===1?4.52:2.77;
    const doorPaint=['paint','red','#345b82'][i];
    group(id,lot.x,lot.y,lot.z,0,lot.yaw);
    box('base','stone',4.11,1.43,3.34,0,-.56,0);
    box('wall',wall,4,h,3.2,0,h/2,0);
    box('threshold','stone',1.16,.23,.55,0,.04,1.82);
    box('doorframe','timber',1.036,2.08,.14,0,1.075,1.62);
    box('door',doorPaint,.86,1.9,.1,0,1.086,1.726);
    box('light','lamp',.49,.361,.035,0,1.651,1.789);
    box('glassbar','cream',.04,.37,.04,0,1.651,1.814);
    box('letter','brass',.34,.065,.05,0,1.2,1.798);
    orb('knob','brass',.064,.064,.064,.29,.92,1.798);
    box('canopy','shade',1.42,.108,.63,0,2.205,1.8,13);
    if (snow) box('icing','frost',1.43,.067,.66,0,2.287,1.814,13);
    for (const s of [-1,1]) {
      const side=s===1?'right':'left';
      use(side,'window',s*1.25,1.36,1.62);
      use(side+'Flowers','flowerbox',s*1.25,.72,1.806);
      use(side+'Back','window',s*1.012,1.36,-1.62,0,180);
      use(side+'End','window',s*2.025,1.36,-.03,0,s*90);
      box(side+'Corner','cream',.122,h,.145,s*1.94,h/2,1.57);
      if (i===1) {
        use(side+'High','window',s*1.25,3.35,1.62);
        use(side+'Upper','window',s*2.025,3.35,.05,0,s*90);
      }
    }
    if (i===1) {
      box('belt','timber',4.12,.115,3.36,0,2.54,0);
      use('middle','window',0,3.35,1.62);
    }
    tri('front',wall,-2,h,1.6,2,h,1.6,0,h+1.46,1.6);
    tri('back',wall,2,h,-1.6,-2,h,-1.6,0,h+1.46,-1.6);
    rod('loft','glass',.24,.24,.085,0,h+.544,1.59,90);
    hoop('trim','cream',.25,.05,0,h+.544,1.685,90);
    box('beam','timber',4.22,.125,3.45,0,h-.028,0);
    for (const s of [-1,1]) {
      group(s===1?'roofR':'roofL',s*1.11,h+.717,0,0,0,-s*36);
      box('boards','shade',2.81,.147,3.89,0,0,0);
      box('roof','tile',2.8,.125,3.94,0,.099,0);
      start('row','seams',12,0,0,.337,at(0,.175,-1.854));
      box('course','ridge',2.781,.039,.057,0,0,0);
      end();
      if (snow) box('snow','frost',2.83,.13,3.95,0,.247,0);
      end();
    }
    rod('ridge',snow?'frost':'ridge',.151,.151,4,0,h+(snow?1.78:1.645),-2,90);
    box('chimney','#bc6951',.459,1.52,.505,1.16,h+1.054,-.85);
    box('cap',snow?'frost':'cream',.563,.123,.599,1.16,h+1.84,-.85);
    box('flue','iron',.313,.034,.342,1.16,h+1.915,-.85);
    use('porch','pot',-.79,.04,2.3);
    use('porchLamp','lantern',.635,1.318,1.88);
    end();
  }
  const sites=lots(island);
  group('village');
  ['west','east','north'].forEach((id,i)=>house(id,sites[i],i));
  end();

  group('garden',garden.x,island.height(garden.x,garden.z+3),garden.z+3,0,180);
  group('bench');
  box('seat','oak',2.72,.13,.67,0,.533,0);
  start('row','legs',2,2.12,0,0,at(-1.06,0,0));
  box('rear','iron',.114,1.52,.13,0,.467,-.26);
  box('front','iron',.114,.867,.13,0,.319,.26);
  box('arm','timber',.12,.09,.718,0,.79,0);
  end();
  start('row','back',3,0,.166,0,at(0,.807,-.275));
  box('slat','wood',2.69,.128,.105,0,0,0);
  end();
  box('letter','sail',.356,.02,.207,.701,.615,.028,0,-17);
  rod('seal','red',.028,.028,.012,.706,.626,.029);
  use('left','pot',-1.862,0,0);
  use('right','pot',1.862,0,0);
  end(); end();

  // The three landmarks share their base, front door and wall IDs. Their
  // proportions deliberately differ so notes on the old wall can be held.
  group('hill',hill.x,hill.y,hill.z);
  const mill=landmark==='mill', beacon=landmark==='beacon';
  const [foot,head,h]=mill?[1.92,1.32,6.83]:beacon?[1.83,1.07,8.2]:[2,1.94,4.96];
  rod('base','stone',foot+.16,foot+.09,1.38,0,-1,0);
  rod('wall','cream',foot,head,h,0,0,0);
  rod('sill','stone',foot+.043,foot-.015,.168,0,.373,0);
  box('frame','timber',1.18,2.09,.37,0,1.09,foot-.143);
  box('door','paint',.96,1.966,.133,0,1.057,foot+.059);
  box('step','stone',1.39,.153,.54,0,.036,foot+.106);
  orb('handle','brass',.078,.078,.078,.328,1.037,foot+.143);
  rod('window','glass',.192,.192,.068,0,1.59,foot+.113,90);
  hoop('porthole','brass',.19,.031,0,1.59,foot+.187,90);
  box('awning','shade',1.517,.15,.572,0,2.18,foot-.03,14);
  use('pot','pot',1.011,0,foot-.078);
  use('lamp','lantern',-.807,1.125,foot-.044);
  const radius = y=>foot-(foot-head)*y/h;
  function windows(id,count,y,offset) {
    start('ring',id,count,radius(y),at(0,y,0,0,offset));
    group('window',0,0,0,-degrees(Math.atan((foot-head)/h)));
    box('wood','timber',.569,.891,.109,0,0,0);
    box('pane','lamp',.438,.78,.056,0,0,.069);
    box('mullion','cream',.05,.78,.04,0,0,.114);
    box('bar','cream',.45,.044,.04,0,.087,.113);
    box('ledge',snow?'frost':'stone',.667,.088,.24,0,-.463,.025);
    end(); end();
  }
  function flag(y) {
    rod('pole','iron',.038,.025,1.67,0,y,0);
    orb('finial','brass',.115,.116,.115,0,y+1.698,0);
    tri('flag','red',0,y+1.56,0,0,y+.93,0,1.515,y+1.234,.164);
  }
  if (mill) {
    windows('lower',5,3.13,0);
    windows('upper',5,5.382,36);
    rod('collar','timber',1.627,1.67,.294,0,6.59,0);
    rod('cap','tile',1.792,.064,2.04,0,6.857,0);
    rod('trim','ridge',1.78,1.673,.108,0,6.896,0);
    if (snow) rod('snow','frost',1.607,.045,1.907,0,7.103,0);
    flag(8.747);
    // Keep even the lowest tip above the walking camera at the door.
    rod('axle','timber',.227,.221,1.25,0,6.69,1.07,90);
    start('group','rotor',at(0,6.69,2.25),'spin 0 0 -14');
    for (let j=0;j<4;j++) {
      group('wing'+j,0,0,0,0,0,25+90*j);
      box('spar','timber',.135,4.82,.143,0,2.43,0);
      box('edge','wood',.079,3.42,.108,.972,3.102,0);
      box('cloth','sail',.867,3.28,.061,.491,3.109,-.03);
      box('stripe','red',.862,.147,.068,.493,4.438,-.026);
      start('row','ribs',8,0,.476,0,at(.436,1.456,.065));
      box('rib','oak',1.268,.056,.055,0,0,0);
      end(); end();
    }
    rod('hub','timber',.408,.377,.414,0,0,-.147,90);
    rod('nut','brass',.229,.179,.176,0,0,.258,90);
    end();
  } else if (beacon) {
    for (const [i,y] of [2.721,5.432].entries())
      rod('band'+i,'red',radius(y)+.011,radius(y+1.281)+.011,1.281,0,y,0);
    windows('lower',4,3.283,0); windows('upper',4,6.069,45);
    rod('gallery','iron',1.086,1.736,.354,0,7.904,0);
    rod('deck',snow?'frost':'cream',1.746,1.746,.15,0,8.25,0);
    start('ring','rails',20,1.64,at(0,8.356,0));
    rod('post','iron',.032,.032,.854,0,0,0);
    end();
    hoop('rail','iron',1.64,.044,0,9.219,0);
    hoop('handrail','iron',1.64,.027,0,8.777,0);
    rod('drum','red',1.014,.991,.526,0,8.379,0);
    rod('lens','lamp',.866,.866,1.228,0,8.889,0);
    start('ring','bars',10,.919,at(0,8.859,0));
    rod('post','iron',.062,.056,1.266,0,0,0);
    end();
    rod('frameCap','iron',1.193,1.22,.14,0,10.117,0);
    rod('roof',snow?'frost':'red',1.26,.12,1.048,0,10.234,0);
    flag(11.006);
  } else {
    windows('middle',7,3.218,0);
    rod('gallery','paint',1.969,2.212,.273,0,4.543,0);
    rod('rim','brass',2.236,2.236,.14,0,4.81,0);
    orb('dome',snow?'frost':'#38888c',1.967,2.04,1.967,0,4.9,0);
    hoop('seam','paint',1.988,.073,0,4.967,0);
    hoop('arch','iron',1.984,.122,0,4.948,0,0,0,90);
    group('telescope',0,4.96,0,53);
    rod('sleeve','iron',.51,.533,1.124,0,1.561,0);
    rod('barrel','brass',.388,.354,1.33,0,2.632,0);
    rod('edge','iron',.446,.451,.334,0,3.827,0);
    rod('lens','#65bbcc',.392,.392,.057,0,4.163,0);
    end();
    start('ring','stars',12,2.012,at(0,4.374,0));
    orb('dot','brass',.075,.088,.079,0,0,0);
    end();
  }
  end();

  // Two small moored sailing boats. A keel, four stations and triangular
  // sails keep the recognizable profile in the editable world description.
  start('def','boat');
  const stations=[[-1.67,.365],[-.9,.682],[.621,.625],[1.958,.015]];
  for (const s of [-1,1]) {
    group(s<0?'left':'right');
    for (let i=1;i<stations.length;i++) {
      const [z,w]=stations[i-1], [zz,ww]=stations[i];
      const a=[s*w,.494,z], b=[s*ww,.494,zz], c=[0,-.171,z], d=[0,-.171,zz];
      tri('sideA'+i,'paint',a,b,c);
      tri('sideB'+i,'paint',b,d,c);
      tri('deckA'+i,'oak',a,b,[0,.494,z]);
      tri('deckB'+i,'oak',b,[0,.494,zz],[0,.494,z]);
      post('rail'+i,a,b,.05,'cream');
    }
    end();
  }
  tri('stern','timber',-.365,.494,-1.67,.365,.494,-1.67,0,-.171,-1.67);
  rod('mast','timber',.061,.033,3.81,0,.499,.118);
  rod('boom','timber',.049,.039,1.706,0,1.13,.058,-90);
  box('cabin','cream',.789,.381,.832,0,.694,-.487);
  box('pane','glass',.802,.165,.553,0,.734,-.474);
  box('roof','wood',.899,.071,.903,0,.905,-.475);
  const headSail=[-.03,4.052,.029], footSail=[-.03,1.201,.018], clew=[-.099,1.22,-1.56];
  const along=(point,t)=>point.map((v,i)=>headSail[i]+t*(v-headSail[i]));
  const aa=along(footSail,.635), bb=along(clew,.635);
  const cc=along(footSail,.71), dd=along(clew,.71);
  tri('main','sail',headSail,aa,bb);
  tri('stripe','red',aa,bb,cc);
  tri('stripeEnd','red',bb,cc,dd);
  tri('lower','sail',cc,dd,footSail);
  tri('lowerEnd','sail',dd,footSail,clew);
  tri('jib','sail',.015,3.799,.23,.062,.972,1.777,.013,.974,.226);
  tri('pennant','red',0,4.312,.099,0,4.037,.099,0,4.233,-.702);
  post('forestay',[0,4.005,.139],[0,.52,1.948],.013,'cream');
  end();

  group('port',port.x,0,port.z);
  const deck=port.y+.12;
  start('row','deck',26,0,0,.33,at(0,deck-.087,-.435));
  box('plank','oak',2.6,.174,.321,0,0,0);
  start('row','nails',2,2.012,0,0,at(-1.006,.09,0));
  box('head','timber',.043,.008,.043,0,0,0);
  end(); end();
  for (const s of [-1,1]) {
    group(s===1?'east':'west',s*1.165,0,0);
    box('beam','timber',.21,.346,8.623,0,deck-.284,3.689);
    start('row','posts',6,0,0,1.568,at(0,0,-.238));
    rod('pile','wood',.132,.131,deck+1.296,0,-.543,0);
    rod('rope','cream',.139,.139,.127,0,deck+.485,0);
    rod('cap',snow?'frost':'timber',.151,.146,.091,0,deck+.731,0);
    end();
    start('row','ropes',5,0,0,1.568,at(0,deck+.47,-.238));
    post('a',[0,0,0],[0,-.197,.784],.022,'cream');
    post('b',[0,-.197,.784],[0,0,1.568],.022,'cream');
    end();
    use('light','lantern',0,deck+.826,7.602);
    use('entryLight','lantern',0,deck+.826,-.238);
    const knot=[.71*s,.784,7.68];
    post('ropeA',[0,deck+.543,7.602],knot,.022,'cream');
    post('ropeB',knot,[s*1.47,s===1?.519:.403,7.764],.022,'cream');
    end();
  }
  hoop('ring','red',.38,.098,1.338,deck+.41,3.036,0,0,90);
  box('box','wood',.636,.603,.664,-.592,deck+.316,6.829);
  box('lid','oak',.675,.063,.706,-.592,deck+.646,6.829);
  start('row','straps',2,.434,0,0,at(-.809,deck+.338,6.829));
  box('strap','timber',.055,.685,.718,0,0,0);
  end();
  box('clasp','brass',.107,.148,.055,-.592,deck+.571,6.487);
  line('use starboard boat',at(3.214,.027,7.95,0,-17));
  line('use portside boat',at(-3.106,.015,8.025,0,31),'scale .79 .79 .79');
  end();
  return lines.join('\n')+'\n';
}
