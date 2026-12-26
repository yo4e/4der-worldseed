// Pure, versioned input for the generator. No network access and no evaluation of code.
import {validateInk} from './island.mjs';
export const defaults = Object.freeze({
  seed: 4217, form: 'bay', relief: 1, season: 'summer', density: .63, hour: 14,
  landmark: 'mill', roof: 'clay', grove: 'birch', extra: 'airship'
});
export const names = {
  form: {bay:'入り江',ridge:'山あい',lagoon:'環礁',cape:'岬',sketch:'手描きの島'},
  season: {spring:'春',summer:'夏',autumn:'秋',winter:'冬'},
  landmark: {mill:'風車',beacon:'灯台',observatory:'天文台'},
  roof: {clay:'赤瓦',blue:'青瓦',wood:'木板'},
  grove: {birch:'白樺の庭',bloom:'左の木に花',new:'中央を植え替え'},
  extra: {none:'空をあける',airship:'飛行船',orrery:'空中天球儀',whale:'空飛ぶクジラ'}
};
export const keys={seed:'種',form:'地形',ink:'線',relief:'起伏',season:'季節',density:'森の密度',hour:'時刻',landmark:'丘の建物',roof:'屋根',grove:'庭木',extra:'空'};
export const siteNames={port:'港',village:'村',garden:'白樺の庭',hill:'丘'};
export const limits={seed:[0,2147483647],hour:[0,23.99],relief:[.5,1.6],density:[0,1]};
export const isRecord=v=>v!==null && typeof v==='object' && !Array.isArray(v);
export function expectKeys(obj,allowed){
  if(!isRecord(obj))throw Error('JSON オブジェクトを指定してください');
  for(const k of Object.keys(obj))if(!allowed.includes(k))throw Error('未知の項目 '+k.slice(0,45));
}
export function recipe(input={}){
  expectKeys(input,[...Object.keys(defaults),'ink']);
  const out={...defaults,...input};
  if(out.form==='sketch'){
    out.ink=validateInk(out.ink);
  }else if(Object.hasOwn(out,'ink'))throw Error('線には form を sketch として指定してください');
  for(const [k,v] of Object.entries(out)){
    if(k==='ink')continue;
    if(names[k]){
      if(typeof v!=='string'||!Object.hasOwn(names[k],v))throw Error(keys[k]+' の候補を確認してください');
    }else{
      const [lo,hi]=limits[k];
      if(!Number.isFinite(v)||v<lo||v>hi||(k==='seed'&&!Number.isInteger(v)))throw Error(keys[k]+' は '+lo+'〜'+hi+' の範囲です');
    }
  }
  return out;
}
export function display(k,v){
  if(k==='ink')return v.length+' 点';
  if(k==='hour')return [Math.floor(v),Math.floor(v*60+.00001)%60].map(t=>String(t).padStart(2,'0')).join(':');
  if(k==='density')return Math.round(v*100)+'%';
  if(k==='relief')return v.toFixed(2)+'×';
  return names[k]?.[v]??String(v);
}
export const describe = values => Object.entries(values).map(([k,v])=>keys[k]+' '+display(k,v)).join(' ・ ');

// This is a finite vocabulary. Return the recognized changes for inspection.
const phrases={
  form:[[/入り江|入江|湾|bay/i,'bay'],[/山あい|山間|山岳|山の島|渓谷|ridge/i,'ridge'],[/ラグーン|環礁|湖|lagoon/i,'lagoon'],[/岬|半島|cape/i,'cape']],
  season:[[/春|桜|さくら|spring/i,'spring'],[/夏|新緑|summer/i,'summer'],[/秋|紅葉|もみじ|autumn/i,'autumn'],[/冬|雪|winter/i,'winter']],
  landmark:[[/風車|mill/i,'mill'],[/灯台|lighthouse|beacon/i,'beacon'],[/天文台|星見台|observatory/i,'observatory']],
  roof:[[/赤い?屋根|赤瓦|赤い?瓦|clay/i,'clay'],[/青い?屋根|青瓦|青い?瓦|blue roof/i,'blue'],[/木の屋根|木板|wood roof/i,'wood']],
  grove:[[/白樺に戻|元の白樺|白樺だけ|庭を戻/,'birch'],[/咲|花の木|開花/,'bloom'],[/植え替|植えかえ/,'new']],
  extra:[[/飛行船|airship/i,'airship'],[/天球儀|惑星|orrery/i,'orrery'],[/クジラ|くじら|鯨|whale/i,'whale'],[/空をあけ|空を空け|何もない空|空っぽ/,'none']],
  hour:[[/夜明け|明け方|日の出|朝焼け/,6.5],[/朝|午前|morning/i,9],[/昼|正午|日中|noon/i,12],[/夕|黄昏|たそがれ|日没|sunset/i,17.5],[/夜|星空|night/i,21]],
  density:[[/森を増|木を増|森を深|深い森|森を濃|森を広|林を増|森を茂|緑を増/,.93],[/木を減|森を減|草原|疎ら|まばら|見晴らし/,.17],[/森を消|木をなく|木のない|森のない/,0]],
  relief:[[/平ら|なだらか|平地|低い丘/,.54],[/険し|高い山|高く|起伏を強|山を高/,1.55]]
};
export function readWords(words){
  const text=words.normalize('NFKC').trim(), set={};
  if(!text || text.length>300)throw Error('300文字以内で書いてください');
  for(const [key,options] of Object.entries(phrases)){
    for(const [re,value] of options)if(re.test(text)){set[key]=value;break}
  }
  const seed=text.match(/(?:種|seed|シード)\s*(?:は|を|=|:)?\s*([+-]?\d+(?:\.\d+)?)/i);
  const time=text.match(/(午前|午後)?\s*([+-]?\d+(?:\.\d+)?)(?:時|:)(\d+)?/);
  const rate=text.match(/(?:森|密度|木)[^\d+.-]{0,4}([+-]?\d+(?:\.\d+)?)%/);
  if(seed)set.seed=+seed[1];
  if(rate)set.density=+rate[1]/100;
  if(time){
    if(time[1]&&!(+time[2]>=1&&+time[2]<=12))throw Error('午前と午後は1〜12時で指定してください');
    if(+time[3]>=60)throw Error('分は0〜59で指定してください');
    set.hour=(time[1]?+time[2]%12+(time[1]==='午後'?12:0):+time[2])+Number(time[3]||0)/60;
  }
  const visit= /道|散歩|歩|案内|巡/.test(text)?
    (/風車|灯台|天文台|丘/.test(text)?'hill':/白樺|庭/.test(text)?'garden':'village'):null;
  if(!Object.keys(set).length&&!visit)throw Error('対応する言葉が見つかりません。「春の岬に灯台」などを試してください');
  recipe(set);
  return {set,visit};
}
