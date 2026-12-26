import {samples} from '../lib/craft.mjs';
import {wishNames} from '../lib/search.mjs';
import {siteNames,describe} from '../lib/recipe.mjs';
import {bytes,propose,materialize} from '../lib/world.mjs';
import {icon} from './icons.mjs';

const $=id=>document.getElementById(id);
const labels={coast:'村から海',quiet:'庭から最寄りの港・村',trail:'港から丘の道',close:'村と庭',view:'丘の標高'};

function map(row){
  const m=document.createElement('canvas');m.width=m.height=128;
  const g=m.getContext('2d');
  row.relief.forEach((h,i)=>{
    g.fillStyle=h<29?'#3182ac':h<41?'#59bdc3':h<53?'#fbe2ab':h<104?'#88bd7d':h<167?'#33957d':'#31766b';
    g.fillRect(i%128,Math.floor(i/128),1,1);
  });
  g.translate(64,64);
  g.strokeStyle='#fef5de';g.lineWidth=2;
  for(const path of Object.values(row.routes)){
    g.beginPath();for(const [x,,z] of path)g.lineTo(x,z);
    g.stroke();
  }
  for(const [key,p] of Object.entries(row.sites)){
    g.fillStyle=key==='garden'?'#194a37':key==='village'?'#cf5036':'#234960';
    g.beginPath();g.arc(p.x,p.z,4,0,7);g.fill();g.stroke();
  }
  return m;
}
export function searchControls({getWorld,set,node,button}){
  const dlg=$('findDialog'),msg=$('searchMsg'),results=$('results');
  let choices=[],worker=null,changes={};
  function stop(){
    worker?.terminate();worker=null;results.replaceChildren();msg.textContent='';
    $('find').disabled=!choices.length;
  }
  function update(){
    stop();
    for(const b of $('wishes').children){
      const on=choices.includes(b.dataset.value);
      b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);
      b.disabled=!on&&choices.length>=3;
    }
    if(changes&&Object.keys(changes).length)msg.textContent='合わせて変更　'+describe(changes);
  }
  for(const [k,label] of Object.entries(wishNames)){
    const b=button(label,()=>{
      choices=choices.includes(k)?choices.filter(x=>x!==k):[...choices,k];
      update();
    });
    b.dataset.value=k;$('wishes').append(b);
  }
  const show=(wishes=['coast','quiet'],input={},run=false)=>{
    choices=wishes.slice(0,3);changes=input;update();dlg.showModal();
    if(run)$('find').click();
  };
  $('openFind').onclick=()=>show();
  dlg.onclose=stop;
  $('find').onclick=()=>{
    stop();
    $('find').disabled=true;
    const before=getWorld().book;
    const r={...before.recipe,...changes};
    if(r.form!=='sketch')delete r.ink;
    msg.textContent='海岸と道を測っています…';
    worker=new Worker(new URL('./search-worker.mjs',import.meta.url),{type:'module'});
    worker.onerror=()=>{stop();msg.textContent='候補を生成できませんでした。'};
    worker.onmessage=({data})=>{
      stop();
      if(data.error){msg.textContent=data.error;return}
      const header=Object.keys(changes).length?'条件　'+describe(changes)+'。':'';
      msg.textContent=header+'希望に近い順です。赤い点は村、緑は庭です。';
      data.rows.forEach((row,i)=>{
        const b=i?button('',async()=>{
          if(getWorld().book!==before){stop();msg.textContent='島が変わりました。探し直してください。';return}
          dlg.close();await set({...changes,seed:row.seed},{home:true});
        }):node('div');
        b.className='result';
        const d=node('div');
        d.append(node('b',(i?'候補 '+i:'比較元')+'　種 '+row.seed));
        for(const k of choices)d.append(node('small',labels[k]+'　'+row.metrics[k].toFixed(1)+' m'));
        b.append(map(row),d);if(i)b.append(icon('arrow'));
        results.append(b);
      });
    };
    worker.postMessage({recipe:r,wishes:choices});
  };
  return show;
}

export function workshopControls({getWorld,commit,explorer,button,toast}){
  const dlg=$('workshop'),plot=$('plot'),text=$('craft'),msg=$('craftMsg');
  const titles={lantern:'紙提灯',kiosk:'製図机',sculpture:'潮の花'};
  let revision;
  const count=()=>{$('used').textContent=bytes(text.value).toLocaleString('en-US')+' / 8,000 B';msg.textContent=''};
  text.oninput=count;
  const choose=()=>{
    const {book}=getWorld();
    revision=book.revision;
    const source=book.crafts[plot.value];
    text.value=source||samples.lantern;
    $('removeWork').disabled=!source;count();
    msg.textContent=source?'作品を置くと、この場所の作品を差し替えます。':'色は #rrggbb、長さはメートル。';
  };
  for(const [k,label] of Object.entries(siteNames))plot.add(new Option(label,k));
  plot.onchange=choose;
  for(const [k,code] of Object.entries(samples))$('samples').append(button(titles[k],()=>{text.value=code;count()}));
  $('openCraft').onclick=()=>{choose();dlg.showModal()};
  const focus=site=>{
    const {positions,island}=getWorld();
    if(!positions[site])return;
    const [x,,z]=positions[site];
    explorer.focus(site);
    explorer.center=[x,island.height(x,z)+1.25,z];
    explorer.radius=6.7;explorer.pitch=.25;explorer.yaw=site==='port'?Math.sign(x-island.sites.port.x)*.24:.16;
  };
  const apply=async source=>{
    const site=plot.value,w=getWorld();
    try{
      const patch={base:revision,crafts:{[site]:source}};
      const next=materialize(propose(w.book,patch),w,w.detail);
      await commit(next,patch);dlg.close();
      if(source)focus(site);else explorer.focus(site);
      toast(siteNames[site]+(source?'に作品を置きました':'の作品を外しました'));
    }catch(e){msg.textContent=e.message}
  };
  $('removeWork').onclick=()=>apply(null);
  $('placeWork').onclick=()=>apply(text.value);
  const sync=()=>{
    $('works').replaceChildren();
    for(const key of Object.keys(getWorld().book.crafts)){
      $('works').append(button(siteNames[key]+'の作品',()=>focus(key),'locate'));
    }
  };
  return {sync,focus};
}
