import {clamp} from '../lib/geometry.mjs';

// The browser supplies the inertial tail. Consume each delta once and keep
// one axis per event so a diagonal swipe cannot both rotate and zoom.
export function scrollIntent(event,previous){
  const mode=event.deltaMode;
  const unit=mode===1?16:mode===2?100:1;
  const x=event.ctrlKey?0:event.deltaX*unit,y=event.deltaY*unit;
  const time=event.timeStamp;
  const ax=Math.abs(x),ay=Math.abs(y);
  if(!ax&&!ay)return {axis:'',time,turn:0,zoom:1};

  let axis=ax>ay?'x':'y';
  const elapsed=time-previous?.time;
  if(!event.ctrlKey&&previous?.axis&&elapsed>=0&&elapsed<125&&axis!==previous.axis){
    // A deliberate change in direction can override the current axis.
    // Ignore small cross-axis-only ticks without extending the lock.
    if(Math.max(ax,ay)<6||Math.max(ax,ay)<1.8*Math.min(ax,ay)){
      axis=previous.axis;
      if(!Math.min(ax,ay))return {axis,time:previous.time,turn:0,zoom:1};
    }
  }
  const turn=axis==='x'?clamp(x,-100,100)*.0045:0;
  const zoom=axis==='y'?Math.exp(clamp(y,-100,100)*.0023):1;
  return {axis,time,turn,zoom};
}
