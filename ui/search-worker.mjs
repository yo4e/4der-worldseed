import {searchIslands} from '../lib/search.mjs';
import {generateIsland} from '../lib/island.mjs';
self.onmessage=({data:{recipe,wishes}})=>{
  try{
    const {current,best}=searchIslands(recipe,wishes);
    // Tiny maps come from the actual solved coastlines and routes.
    const rows=[current,...best].map(row=>{
      const i=generateIsland({...recipe,seed:row.seed});
      const relief=new Uint8Array(128*128);
      for(let z=0;z<128;z++)for(let x=0;x<128;x++){
        const h=i.height(x-64,z-64);
        relief[z*128+x]=Math.min(255,Math.max(0,Math.round(h*15+40)));
      }
      return {...row,relief,sites:i.sites,routes:i.routes};
    });
    self.postMessage({rows});
  }catch(e){self.postMessage({error:e.message})}
};
