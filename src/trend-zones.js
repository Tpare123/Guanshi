// A series primitive follows the chart's own render/zoom/resize lifecycle.
// It does not change price autoscaling or the visible time range.
export class TrendZones {
 constructor(){this.zones=[];this.view={zOrder:()=> 'bottom',renderer:()=>({draw:target=>this.draw(target)})};}
 attached({series,requestUpdate}){this.series=series;this.requestUpdate=requestUpdate;}
 detached(){this.series=null;this.requestUpdate=null;}
 paneViews(){return [this.view];}
 setZones(zones){this.zones=zones;this.requestUpdate?.();}
 draw(target){if(!this.series||!this.zones.length)return;
  target.useMediaCoordinateSpace(({context:ctx,mediaSize})=>{
   ctx.save();ctx.font='10px Microsoft YaHei UI';const labelYs=[];
   for(const z of this.zones){const a=this.series.priceToCoordinate(z.high),b=this.series.priceToCoordinate(z.low);if(a==null||b==null)continue;
    const top=Math.max(0,Math.min(a,b)),bottom=Math.min(mediaSize.height,Math.max(a,b));if(top>bottom)continue;
    ctx.fillStyle=z.support?'#26a69a18':'#e4b95b18';ctx.fillRect(0,top,mediaSize.width,Math.max(2,bottom-top));
    ctx.strokeStyle=z.support?'#26a69a70':'#e4b95b70';ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(0,top);ctx.lineTo(mediaSize.width,top);ctx.moveTo(0,bottom);ctx.lineTo(mediaSize.width,bottom);ctx.stroke();
    const labelY=Math.min(mediaSize.height-3,Math.max(12,top+12));
    if(labelYs.every(y=>Math.abs(y-labelY)>13)){ctx.fillStyle=z.support?'#62b9ac':'#d8bd81';ctx.fillText(z.label,8,labelY);labelYs.push(labelY);}
   }ctx.restore();
  });
 }
}
