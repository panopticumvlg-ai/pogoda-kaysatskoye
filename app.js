const VERSION='v1.9';
const PLACES=[
 {name:'Кайсацкое',lat:49.74125,lon:46.85091},
 {name:'Эльтон',lat:49.1273,lon:46.84703},
 {name:'Палласовка',lat:50.04914,lon:46.8855}
];
const WMO={0:['☀️','ясно'],1:['🌤️','малооблачно'],2:['⛅','переменная облачность'],3:['☁️','пасмурно'],45:['🌫️','туман'],48:['🌫️','изморозь'],51:['🌦️','морось'],53:['🌦️','морось'],55:['🌧️','сильная морось'],61:['🌧️','небольшой дождь'],63:['🌧️','дождь'],65:['🌧️','сильный дождь'],71:['🌨️','снег'],73:['🌨️','снег'],75:['❄️','сильный снег'],77:['🌨️','снежные зёрна'],80:['🌦️','ливень'],81:['🌧️','ливень'],82:['⛈️','сильный ливень'],85:['🌨️','снегопад'],86:['❄️','сильный снегопад'],95:['⛈️','гроза'],96:['⛈️','гроза с градом'],99:['⛈️','сильная гроза']};
const DAYS=['вс','пн','вт','ср','чт','пт','сб'];
const MONTH=['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
const dirs=['С','СВ','В','ЮВ','Ю','ЮЗ','З','СЗ'];
function wmo(c){return WMO[c]||['🌡️','неясно']}
function windDir(deg){return dirs[Math.round(deg/45)%8]}
function f(v,d){return v==null?'—':Number(v).toFixed(d||0)}
function hourlyAt(h,dayIdx,hour){
  const target=new Date(h.time[dayIdx]+'T'+String(hour).padStart(2,'0')+':00');
  let best=0,bd=1e12;
  for(let i=0;i<h.time.length;i++){
    const d=Math.abs(new Date(h.time[i])-target);
    if(d<bd){bd=d;best=i}
  }
  return best;
}
async function load(){
  const p=new URLSearchParams({
    latitude:PLACES.map(x=>x.lat).join(','),
    longitude:PLACES.map(x=>x.lon).join(','),
    daily:'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset,uv_index_max',
    hourly:'relative_humidity_2m,apparent_temperature,pressure_msl,cloud_cover,visibility,wind_speed_10m,precipitation',
    timezone:'Europe/Volgograd',forecast_days:'7',wind_speed_unit:'ms',
    models:'ecmwf_ifs,best_match,icon_seamless'
  });
  const res=await fetch('https://api.open-meteo.com/v1/forecast?'+p);
  if(!res.ok)throw new Error('HTTP '+res.status);
  const raw=await res.json();
  const arr=Array.isArray(raw)?raw:[raw];
  // объединяем модели: среднее по числовым полям, weather_code — от best_match/ecmwf по очереди
  const MODELS=['best_match','ecmwf_ifs','icon_seamless'];
  for(const loc of arr){
    for(const part of ['daily','hourly']){
      const o=loc[part]; if(!o) continue;
      const keys=Object.keys(o);
      const baseKeys=[...new Set(keys.map(k=>k.replace(/_(best_match|ecmwf_ifs|icon_seamless)$/,'')))];
      for(const bk of baseKeys){
        if(bk==='time') continue;
        if(bk==='sunrise'||bk==='sunset'){
          if(!o[bk]){ for(const m of MODELS){ if(o[bk+'_'+m]){o[bk]=o[bk+'_'+m];break} } }
          continue;
        }
        if(keys.includes(bk)) continue;
        const n=o.time.length;
        const avg=new Array(n).fill(null);
        let any=false;
        for(let j=0;j<n;j++){
          let s=0,c=0;
          for(const m of MODELS){
            const v=o[bk+'_'+m]&&o[bk+'_'+m][j];
            if(typeof v==='number'){s+=v;c++}
          }
          if(c){avg[j]=s/c;any=true}
        }
        if(any) o[bk]=avg;
      }
      // weather_code: берём первую модель где его дали
      if(!o.weather_code){
        for(const m of MODELS){ if(o['weather_code_'+m]){o.weather_code=o['weather_code_'+m];break} }
      }
    }
  }
  return arr;
}
function renderChart(h,dayIdx){
  const temps=[];
  for(let hh=0;hh<24;hh+=3){temps.push(h.apparent_temperature[hourlyAt(h,dayIdx,hh)])}
  const min=Math.min(...temps),max=Math.max(...temps),span=(max-min)||1;
  const points=temps.map((t,i)=>`${(i/(temps.length-1)*240).toFixed(1)},${(34-(t-min)/span*26).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 240 38" preserveAspectRatio="none" style="width:100%;height:38px;margin:6px 0"><polyline points="${points}" fill="none" stroke="#5aa0ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function placeHTML(place,d){
  const day=d.daily;
  let cards='';
  for(let i=0;i<day.time.length;i++){
    const dt=new Date(day.time[i]+'T12:00:00');
    const [ico,desc]=wmo(day.weather_code[i]);
    const h=d.hourly;
    const mid=hourlyAt(h,i,12);
    const cards_html=`<div class="day ${i===0?'today':''}">
      <div class="left">
        <div class="dname">${i===0?'Сегодня':i===1?'Завтра':DAYS[dt.getDay()]}</div>
        <div class="ddate">${dt.getDate()} ${MONTH[dt.getMonth()]}</div>
        <div class="wico">${ico}</div>
        <div><span class="tmax">${f(day.temperature_2m_max[i],0)}°</span><span class="tmin">${f(day.temperature_2m_min[i],0)}°</span></div>
        <div class="desc">${desc}</div>
      </div>
      <div class="right">
      <div class="grid">
        <div>🌡️ ощущ. <b>${f(day.apparent_temperature_max[i],0)}°/${f(day.apparent_temperature_min[i],0)}°</b></div>
        <div>💧 влаж. <b>${f(h.relative_humidity_2m[mid])}%</b></div>
        <div>🌧️ осад. <b>${f(day.precipitation_sum[i],1)} мм</b></div>
        <div>☔ вероят. <b>${f(day.precipitation_probability_max[i])}%</b></div>
        <div>💨 ветер <b>${f(day.wind_speed_10m_max[i],1)} м/с</b></div>
        <div>🌬️ порывы <b>${f(day.wind_gusts_10m_max[i],1)} м/с</b></div>
        <div>🧭 напр. <b>${windDir(day.wind_direction_10m_dominant[i])}</b></div>
        <div>🌡️ давл. <b>${f(h.pressure_msl[mid],0)} гПа</b></div>
        <div>☁️ облач. <b>${f(h.cloud_cover[mid])}%</b></div>
        <div>👁 вид. <b>${f(h.visibility[mid]/1000,1)} км</b></div>
        <div>☀️ УФ <b>${f(day.uv_index_max[i],1)}</b></div>
        <div>🌅/🌇 <b>${day.sunrise[i].slice(11)}/${day.sunset[i].slice(11)}</b></div>
      </div>
      </div>
    </div>`;
    cards+=cards_html;
  }
  return `<div class="scroll">${cards}</div>`;
}
let current=0, DATA=null;
function setTab(i){
  current=i;
  document.querySelectorAll('.tab').forEach((t,n)=>t.classList.toggle('on',n===i));
  document.querySelectorAll('.pane').forEach((p,n)=>p.classList.toggle('on',n===i));
}
(async()=>{
  try{
    DATA=await load();
    const tabs=document.getElementById('tabs');
    tabs.innerHTML=PLACES.map((p,i)=>`<div class="tab ${i===0?'on':''}" data-i="${i}">${p.name}</div>`).join('');
    tabs.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>setTab(+t.dataset.i)));
    document.getElementById('app').innerHTML=DATA.map((d,i)=>`<div class="pane ${i===0?'on':''}">${placeHTML(PLACES[i],d)}</div>`).join('');
    document.getElementById('foot').textContent='обновлено '+new Date().toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' · '+VERSION;
    if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
  }catch(e){
    document.getElementById('err').hidden=false;
    document.getElementById('err').textContent='Нет связи с погодой: '+e.message;
    document.getElementById('app').innerHTML='';
  }
})();
