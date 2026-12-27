import {studio,id,int,num,str,obj,list,unique,check,json,template} from './common.mjs';
const tokens = text => {
  const pattern=/\{[a-zA-Z][a-zA-Z0-9_]*\}/g;
  check(!/[{}]/.test(text.replace(pattern,'')),'Invalid placeholder');
  return (text.match(pattern) || []).sort().join();
};
export const languages=studio('languages','narrative','build',{
  cues:list(obj({key:id,start:num(0),end:num(0),width:int(1,8192),height:int(1,8192)}),1),
  locales:list(obj({code:id,cultureNote:str,lines:list(obj({key:id,text:str,voice:id}),1)}),1,128)
},({cues,locales})=>{
  unique(cues.map(c=>c.key),'cue');
  unique(locales.map(l=>l.code),'locale');
  check(cues.every((c,i)=>c.end>c.start && (!i || c.start>=cues[i-1].end)),'Overlapping or reversed cues');
  const expected = new Map();
  const tables = {};
  for(const l of locales){
    const table = Object.fromEntries(l.lines.map(line=>[line.key,line]));
    check(Object.keys(table).length===l.lines.length && l.lines.length===cues.length,'Invalid coverage '+l.code);
    for(const c of cues){
      check(Object.hasOwn(table,c.key),'Missing line '+c.key);
      const vars=tokens(table[c.key].text);
      if(!expected.has(c.key)) expected.set(c.key,vars);
      check(expected.get(c.key)===vars,'Placeholder mismatch '+l.code+'/'+c.key);
    }
    tables[l.code]=table;
  }
  return {assets:{'languages.gd':template('languages.gd'),'languages.json':json({cues,tables}),
    'review.json':json(locales.map(({code,cultureNote})=>({code,cultureNote,status:'pending'})))},
    warnings:['Review cultural notes and run font and voice audit in engine']};
});
