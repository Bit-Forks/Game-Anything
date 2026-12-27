import {studio,num,int,list,obj,json,template,check} from './common.mjs';
const xy=list(num(),2,2);
export const dynamics=studio('dynamics','gameplay','build',{
  speed:num(1,4000),acceleration:num(1,20000),gravity:num(1,4000),fracture:num(1,4000),
  spacing:num(2,100),rows:int(2,48),columns:int(2,48),iterations:int(1,16),
  waterline:num(),density:num(0,5),anchor:xy,
  barriers:list(obj({center:xy,size:list(num(1,10000),2,2),breakable:int(0,1)}),0,512)
},config=>{
  check(config.columns*config.rows*config.iterations<=16384,'Constraint budget exceeded');
  return {assets:{'dynamics.json':json(config),'dynamics.gd':template('dynamics.gd')}};
});
