/* Cold WMS — sky.js
   Dekorasi interaktif: langit cuaca latar, langit panel Input Cepat,
   dan jam hidup. Dipindah apa adanya dari tiga blok script di akhir
   body index.html satu-file (Fase 1 modularisasi), urutan tetap. */
(function(){
  const sky=document.createElement("div");sky.id="sky";
  sky.innerHTML='<div class="orb" id="sky-orb"></div><canvas id="sky-cv"></canvas>';
  document.body.prepend(sky);
  const cv=document.getElementById("sky-cv"),ctx=cv.getContext("2d");
  let mode="clear",parts=[];
  function size(){cv.width=innerWidth;cv.height=innerHeight;}size();addEventListener("resize",size);
  function seed(){parts=[];const n=mode==="snow"?130:mode==="rain"?170:mode==="cloud"?26:70;
    for(let i=0;i<n;i++)parts.push({x:Math.random()*cv.width,y:Math.random()*cv.height,r:Math.random()*2.4+.7,s:Math.random()*1.6+.5,o:Math.random()*.7+.25});}
  function draw(){if(document.hidden){requestAnimationFrame(draw);return;}ctx.clearRect(0,0,cv.width,cv.height);
    for(const p of parts){
      if(mode==="rain"){ctx.strokeStyle="rgba(190,215,240,"+p.o+")";ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-3,p.y+16);ctx.stroke();p.y+=9*p.s;p.x-=1.2;}
      else if(mode==="snow"){ctx.fillStyle="rgba(255,255,255,"+(p.o+.2)+")";ctx.beginPath();ctx.arc(p.x,p.y,p.r+1,0,7);ctx.fill();p.y+=p.s;p.x+=Math.sin(p.y/40)*.6;}
      else if(mode==="cloud"){ctx.fillStyle="rgba(255,255,255,"+(p.o*.35)+")";ctx.beginPath();ctx.ellipse(p.x,p.y,70*p.r,20*p.r,0,0,7);ctx.fill();p.x+=p.s*.25;}
      else{const night=document.body.dataset.sky==="night";ctx.fillStyle=night?"rgba(255,246,200,"+p.o+")":"rgba(255,255,255,"+(p.o*.5)+")";ctx.beginPath();ctx.arc(p.x,p.y,p.r*.8,0,7);ctx.fill();p.y-=p.s*.12;}
      if(p.y>cv.height+20){p.y=-20;p.x=Math.random()*cv.width;}
      if(p.y<-20)p.y=cv.height+10;
      if(p.x>cv.width+90)p.x=-90;
    }requestAnimationFrame(draw);}
  function apply(code){const _now=new Date(),h=_now.getHours()+_now.getMinutes()/60;
    const monP=new Date().getMonth()+1,setP=monP>=11||monP<=2?17.3:monP>=5&&monP<=8?19.8:18.2,riseP=monP>=11||monP<=2?7.6:monP>=5&&monP<=8?5.2:6.3,phase=h<riseP-1||h>=setP?"night":h<riseP+1?"dawn":h>=setP-1.2?"dusk":"day";
    document.body.dataset.sky=phase;
    mode=[71,73,75,77,85,86].includes(code)?"snow":[51,53,55,61,63,65,80,81,82,95,96,99].includes(code)?"rain":[2,3,45,48].includes(code)?"cloud":"clear";
    const bg={dawn:"linear-gradient(180deg,#f6c9a8,#f9e8d8 55%,#fdf6ec)",day:"linear-gradient(180deg,#a8d4f0,#dff1fb 55%,#fdf8ee)",dusk:"linear-gradient(180deg,#e8907c,#f6c39a 55%,#fdf0e2)",night:"linear-gradient(180deg,#16233d,#2b3d5c 55%,#3d4a63)"};
    sky.style.background=mode==="rain"?"linear-gradient(180deg,#5d6f82,#93a5b5 60%,#c3ccd2)":mode==="snow"?"linear-gradient(180deg,#b9c9d9,#e6eef5 60%,#fbfcfe)":bg[phase];
    const orb=document.getElementById("sky-orb"),mon=new Date().getMonth()+1,rise=mon>=11||mon<=2?7.6:mon>=5&&mon<=8?5.2:6.3,set=mon>=11||mon<=2?17.3:mon>=5&&mon<=8?19.8:18.2,t=Math.min(1,Math.max(0,(h-rise)/(set-rise)));
    orb.style.left=(8+t*76)+"%";orb.style.top=(phase==="night"?9:26-Math.sin(t*Math.PI)*16)+"%";
    orb.style.background=phase==="night"?"radial-gradient(circle at 38% 38%,#fdf6d8,#e8ddae)":"radial-gradient(circle at 40% 40%,#fff3b0,#f7b731)";
    orb.style.boxShadow=phase==="night"?"0 0 40px 10px rgba(250,240,190,.45)":"0 0 60px 22px rgba(247,183,49,.5)";
    orb.style.opacity=(mode==="rain"||mode==="cloud")?.25:1;seed();}
  apply(0);draw();
  fetch("https://api.open-meteo.com/v1/forecast?latitude=36.94&longitude=127.69&current=weather_code")
    .then(r=>r.json()).then(d=>apply((d.current&&d.current.weather_code)||0)).catch(()=>{});
  setInterval(()=>apply(mode==="snow"?71:mode==="rain"?61:mode==="cloud"?3:0),600000);
})();

(function(){
 var panel=document.getElementById("quick-panel"),cv=document.getElementById("quick-sky");
 if(!panel||!cv)return; var x=cv.getContext("2d"),mode="clear",t=0;
 var drops=Array.from({length:50},function(){return{x:Math.random(),y:Math.random(),s:Math.random()*3+3};});
 function size(){cv.width=panel.clientWidth;cv.height=panel.clientHeight;}size();addEventListener("resize",size);
 function draw(){if(document.hidden){requestAnimationFrame(draw);return;}t++;var W=cv.width,H=cv.height;if(!W||!H){requestAnimationFrame(draw);return;}
  var now=new Date(),hr=now.getHours()+now.getMinutes()/60,mon=now.getMonth()+1;
  var rise=mon>=11||mon<=2?7.6:mon>=5&&mon<=8?5.2:6.3,set=mon>=11||mon<=2?17.3:mon>=5&&mon<=8?19.8:18.2;
  var night=hr<rise||hr>=set,dusk=hr>=set-1.2&&hr<set,dawn=hr>=rise&&hr<rise+1;
  var season=mon>=3&&mon<=5?"#ec4899":mon>=6&&mon<=8?"#f97316":mon>=9&&mon<=11?"#dc2626":"#38bdf8";
  var skies=mode==="rain"?["#334155","#64748b"]:mode==="snow"?["#475569","#94a3b8"]:night?["#0b1226","#1e2a4a"]:dusk?["#4c3a6b","#b45309"]:dawn?["#7c5a7a","#d97706"]:["#155e8a","#38bdf8"];
  var g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,skies[0]);g.addColorStop(1,skies[1]);
  x.globalAlpha=.55;x.fillStyle=g;x.fillRect(0,0,W,H);x.globalAlpha=1;
  var prog=Math.min(1,Math.max(0,(hr-rise)/(set-rise)));
  var sx=night?W*.84:W*(.1+prog*.8),sy=night?H*.12:H*(.34-Math.sin(prog*Math.PI)*.22);
  var glow=x.createRadialGradient(sx,sy,2,sx,sy,90);
  glow.addColorStop(0,night?"rgba(253,246,216,.7)":"rgba(255,225,130,.8)");glow.addColorStop(1,"rgba(255,225,130,0)");
  x.fillStyle=glow;x.beginPath();x.arc(sx,sy,90,0,7);x.fill();
  x.fillStyle=night?"#fdf6d8":"#ffd94d";x.beginPath();x.arc(sx,sy,20,0,7);x.fill();
  if(night){x.fillStyle=skies[0];x.beginPath();x.arc(sx+8,sy-5,17,0,7);x.fill();
   for(var i=0;i<40;i++){x.fillStyle="rgba(255,255,255,"+(.25+.6*Math.abs(Math.sin(t/30+i)))+")";x.fillRect((i*89)%W,(i*47)%(H*.7),2,2);}}
  x.fillStyle=season;x.globalAlpha=.18;x.fillRect(0,H-6,W,6);x.globalAlpha=1;
  if(mode==="rain"){x.strokeStyle="rgba(220,238,255,.7)";x.lineWidth=1.6;
   drops.forEach(function(d){x.beginPath();x.moveTo(d.x*W,d.y*H);x.lineTo(d.x*W-3,d.y*H+13);x.stroke();d.y+=d.s*.004;if(d.y>1.03){d.y=-.03;d.x=Math.random();}});}
  if(mode==="snow"){x.fillStyle="rgba(255,255,255,.85)";
   drops.forEach(function(d){x.beginPath();x.arc(d.x*W,d.y*H,2.2,0,7);x.fill();d.y+=d.s*.0014;d.x+=Math.sin(d.y*30)*.0006;if(d.y>1.03){d.y=-.03;d.x=Math.random();}});}
  requestAnimationFrame(draw);}
 draw();
 fetch("https://api.open-meteo.com/v1/forecast?latitude=36.94&longitude=127.69&current=weather_code")
  .then(function(r){return r.json();}).then(function(d){var c=(d.current&&d.current.weather_code)||0;
   mode=[71,73,75,77,85,86].indexOf(c)>=0?"snow":[51,53,55,61,63,65,80,81,82,95,96,99].indexOf(c)>=0?"rain":"clear";}).catch(function(){});
})();

(function(){function tick(){var el=document.getElementById("live-clock");if(!el)return;
 var d=new Date();el.textContent=String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");}
 tick();setInterval(tick,10000);})();
