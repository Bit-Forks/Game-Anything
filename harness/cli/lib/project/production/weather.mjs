import {studio,num,int,list,json,template} from './common.mjs';
export const weather=studio('weather','performance','build',{
  albedo:list(num(0,1),3,3),rain:num(0,1),exposure:num(.1,4),sun:num(0,12),samples:int(4,48)
},config=>({assets:{'weather.json':json(config),'weather.gd':template('weather.gd'),
  'wet.gdshader':template('wet.gdshader'),'storm.gdshader':template('storm.gdshader').replaceAll('TAPS',String(config.samples))}}));
