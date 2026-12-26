// A small world-relative Little L vocabulary. These props use the same public grammar as the houses.
const airship=`
orb body #ffe2a8 3.95 1.47 1.47
orb nose #e47144 .92 1.19 1.19 at 2.69 0 0
row bands 3 1.36 0 0 at -1.36 0 0
  hoop wire #af643d 1.454 .036 rot 0 0 90
end
row ropes 2 1.54 0 0 at -.77 -2 0
  rod cord #573b34 .033 .033 .65
end
box cab #70412b 1.87 .58 .87 at 0 -2.06 0
row windows 4 .39 0 0 at -.58 -2.02 0
  box glass #ffc453 .27 .25 .89
end
tri fin #be4932 -3 0 0 -4.2 1.72 0 -2.5 1.06 0
tri wing #be4932 -2.6 0 -1.5 -4.1 0 -1.85 -3.1 0 1.95`;
const whale=`
orb body #4289a6 4.4 1.9 1.72
orb chin #ffeed6 3.86 1.1 1.55 at .43 -.89 0
orb tail #3b799b 2.46 .94 .94 at -3.63 .16 0 rot 0 0 -13
row eyes 2 0 0 -2.94 at 1.94 -.18 1.47
  orb eye #163747 .17 .17 .15
end
orb left #4289a6 1.03 .2 1.66 at -5.73 .91 1.12 rot -16 -15 0
orb right #4289a6 1.03 .2 1.66 at -5.73 .91 -1.12 rot 16 15 0
orb flipper #316985 1.72 .26 .62 at .04 -1.08 1.79 rot -20 32 26
orb far #316985 1.72 .26 .62 at .04 -1.08 -1.79 rot 20 -32 26
row spray 8 .07 0 .07
  orb drop #ddfaff .07 .18 .07 at -.8~.6 2.25~3.58 -.5~.5 rot 0 0 -33~33
end`;
const orrery=`
orb star #ffbe50 1.42 1.42 1.42
group system rot 24 12 33
  hoop brass #e9a962 3 .084
  hoop outer #e9a962 4.6 .056 rot -47 17 16
  ring planets 4 3
    orb globe #f47658 .35 .35 .35
  end
  orb moon #6cd0d3 .71 .71 .71 at 4.6 0 0
end`;
export function skyObject(island,{extra}){
  if(extra==='none')return '';
  const p=island.sites.hill;
  const x=p.x<0?20:-20,z=Math.min(-12,p.z-4);
  const y=Math.max(island.height(x,z)+13,p.y+7,18);
  return '\ngroup skywork at '+x+' '+y.toFixed(2)+' '+z+' rot 0 -22 0'+({airship,whale,orrery})[extra]+'\nend\n';
}
