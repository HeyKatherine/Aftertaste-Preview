import {validDay} from './collection.mjs';

const pad=n=>String(n).padStart(2,'0');
const iso=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const parse=s=>new Date(s+'T12:00:00');
const week='日一二三四五六';
function shift(s,n){
  const d=parse(s);
  d.setDate(d.getDate()+n);
  return iso(d);
}
export function displayDay(s,today){
  if(!validDay(s))return '未记录日期';
  const year=s.slice(0,4)===today.slice(0,4)?'':s.slice(0,4)+'年';
  return year+(+s.slice(5,7))+'月'+(+s.slice(8))+'日';
}

export function visitDatePicker(root,today,initial,days,select){
  const ago=n=>shift(today,-n);
  let day=initial,open=false,end,month;
  const latest=today.slice(0,7);
  function anchor(){
    const chosen=validDay(day)&&day<=today&&day>='1900-01-01'?day:today;
    month=chosen.slice(0,7);
    end=chosen>=ago(6)?today:chosen;
  }
  const button=(key,label,cls='',disabled=false,attrs='')=>
    '<button type="button" data-day="'+key+'" class="'+cls+'" '+(disabled?'disabled':'')+' '+attrs+'>'+label+'</button>';
  function cell(s,strip=false){
    const weekday=week[parse(s).getDay()];
    const label=strip?'<small>'+(s===today?'今天':s===ago(1)?'昨天':weekday)+'</small>':'';
    const cls=[days.has(s)?'marked':'',s===today?'now':'',day===s?'on':''].join(' ');
    return button(s,label+(+s.slice(8)),cls,s>today||s<'1900-01-01',
      'aria-pressed="'+(day===s)+'" aria-label="'+displayDay(s,today)+' 周'+weekday+(days.has(s)?' 已到访':'')+'"');
  }
  function calendar(){
    const [y,m]=month.split('-').map(Number);
    const count=new Date(y,m,0).getDate(),offset=(parse(month+'-01').getDay()+6)%7;
    const menu=(unit,values,v)=>'<select aria-label="'+unit+'">'+values.map(n=>
      '<option value="'+n+'" '+(n===v?'selected':'')+'>'+n+unit+'</option>').join('')+'</select>';
    const years=Array.from({length:+today.slice(0,4)-1899},(_,i)=>+today.slice(0,4)-i);
    const months=Array.from({length:y===years[0]?+today.slice(5,7):12},(_,i)=>i+1);
    return '<div class="month"><div class="row between">'+button('prev','‹','turn',month==='1900-01','aria-label="上个月"')+
      '<div>'+menu('年',years,y)+menu('月',months,m)+'</div>'+button('next','›','turn',month===latest,'aria-label="下个月"')+
      '</div><div class="grid7">'+[...'一二三四五六日'].map(w=>'<small>'+w+'</small>').join('')+
      '<i></i>'.repeat(offset)+Array.from({length:count},(_,i)=>cell(month+'-'+pad(i+1))).join('')+'</div></div>';
  }
  function paint(){
    const caption=validDay(day)?displayDay(day,today)+' · 周'+week[parse(day).getDay()]:'记不清日期';
    const unknown=button('unknown','记不清了',day===null?'on':'accent');
    const now=button(today,'今天','accent');
    root.innerHTML='<div class="row between caption"><span>到访日期</span><b>'+caption+'</b></div>'+
      (open?calendar()+'<div class="row between">'+now+button(ago(1),'昨天','accent')+unknown+button('fold','收起 ↑')+'</div>':
        '<div class="grid7 strip">'+Array.from({length:7},(_,i)=>cell(shift(end,i-6),true)).join('')+'</div>'+
        '<div class="row between">'+button('earlier','‹','weekturn',end<='1900-01-07','aria-label="前七天"')+
        button('expand','其他日期','accent')+(end!==today?now:'')+unknown+
        button('later','›','weekturn',end===today,'aria-label="后七天"')+'</div>');
  }
  function move(n){
    if(open){
      const d=parse(month+'-01');
      d.setMonth(d.getMonth()+n);
      const next=iso(d).slice(0,7);
      if(next<'1900-01'||next>latest)return;
      month=next;
    }else{
      const next=shift(end,n*7);
      end=next>today?today:next<'1900-01-01'?'1900-01-01':next;
    }
    paint();
  }
  root.onclick=e=>{
    const key=e.target.closest('button')?.dataset.day;
    if(!key)return;
    if(['prev','earlier'].includes(key))return move(-1);
    if(['next','later'].includes(key))return move(1);
    if(key==='expand'||key==='fold')open=key==='expand';
    else {
      day=key==='unknown'?null:key;
      open=false;
      if(!day||day>end||day<shift(end,-6))anchor();
      select(day);
    }
    paint();
  };
  root.onchange=()=>{
    const [y,m]=root.querySelectorAll('select');
    month=y.value+'-'+pad(m.value);
    if(month>latest)month=latest;
    paint();
  };
  let start;
  root.ontouchstart=e=>{start=e.target.closest('.grid7')?e.touches[0]:null};
  root.ontouchend=e=>{
    if(!start)return;
    const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
    start=null;
    if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.5){
      if(e.cancelable)e.preventDefault();
      move(dx>0?-1:1);
    }
  };
  anchor();paint();select(day);
}
