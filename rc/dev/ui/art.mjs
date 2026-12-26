const paths = {
  pin:'M12 22S4 15 4 9a8 8 0 1 1 16 0c0 6-8 13-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  book:'M5 3h14v18l-7-5-7 5z',
  me:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 1 1 16 0',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  plus:'M5 12h14M12 5v14',
  map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
  list:'M8 6h12M8 12h12M8 18h12M3 6h1M3 12h1M3 18h1',
  die:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4M8 8h.5M12 12h.5M16 16h.5',
  filter:'M3 7h3m6 0h9M3 17h9m6 0h3M12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M18 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  down:'m6 9 6 6 6-6', next:'m9 6 6 6-6 6', close:'M6 6l12 12M6 18 18 6',check:'m4 12 5 5L20 6',
  compass:'M3 10 21 3l-7 18-3-8z',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
};
export const icon = (name,size=19) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;


function fallback(i) {
  const plates = ['#ffdfbf','#e0edcb','#ffdacb','#f6e2bf','#cce1df','#e5deef'];
  const fills = ['#af4426','#fffbe5','#f28360','#e0aa4c','#843d26','#db795e'];
  const k=i%plates.length;
  if(i===4 || i===7 || i===8) {
    return `<svg class="art" viewBox="0 0 80 80" aria-hidden="true">
      <rect width="80" height="80" fill="${plates[k]}"/>
      <circle cx="38" cy="41" r="31" fill="#fffaf0"/>
      <circle cx="38" cy="41" r="27" fill="none" stroke="#d6bc99"/>
      <path d="M56 35h6a7 7 0 1 1 0 14h-6" stroke="#cfaf89" stroke-width="5" fill="none"/>
      <circle cx="38" cy="41" r="23" fill="#fff8eb" stroke="#cfaf89"/>
      <circle cx="38" cy="41" r="19" fill="${i===4?'#9a5029':'#8d9c50'}"/>
      <path d="M38 54C13 34 32 25 38 36C45 25 63 34 38 54" fill="#ffebc9"/>
    </svg>`;
  }
  const slices = Array.from({length:5},(_,n)=>`
    <g transform="rotate(${72*n} 40 40)">
      <rect x="31" y="18" width="18" height="14" rx="${k%2?7:4}" fill="${fills[k]}" stroke="#be7d4e"/>
      <path d="M35 22q4-2 9 0" stroke="#ffdeb2" fill="none" stroke-width="2"/>
    </g>`).join('');
  return `<svg class="art" viewBox="0 0 80 80" aria-hidden="true">
    <rect width="80" height="80" fill="${plates[k]}"/>
    <circle cx="40" cy="43" r="32" fill="#30140a18"/>
    <circle cx="40" cy="40" r="32" fill="#fffdf5"/>
    <circle cx="40" cy="40" r="25" fill="#f8dfb3" stroke="#ceab73"/>
    ${slices}<path d="M40 41Q23 32 40 34Q54 27 44 41Q49 57 38 44Q22 48 40 41" fill="#628451"/>
  </svg>`;
}


const designs={
 轻食快餐:['#e3efd4','<path fill="#79b45a" d="M17 39Q4 27 15 24Q13 14 24 18Q31 8 37 21Q45 3 53 17Q65 11 62 25Q76 26 63 41Z"/><path fill="#b8d969" d="M19 39Q14 29 26 30Q24 17 36 25Q45 16 49 29Q60 26 58 40Z"/><circle cx="25" cy="31" r="8" fill="#ff7456"/><path d="M22 28l2-1" stroke="#fff"/><circle cx="54" cy="29" r="10" fill="#fffdf3"/><circle cx="54" cy="29" r="5" fill="#ffc645" stroke="none"/><path fill="#fffaf0" d="M10 37Q40 43 70 37Q66 63 40 63Q14 63 10 37Z"/><path d="M14 45Q40 50 66 45" stroke="#69a595" stroke-width="3"/>'],
 韩料:['#ffdfcd','<path fill="#645962" d="M10 35Q12 66 40 66T70 35Z"/><ellipse cx="40" cy="35" rx="30" ry="18" fill="#fff4cf"/><path fill="#acd16a" d="M14 35Q17 23 33 21L40 35Z"/><path fill="#ff8159" d="M40 35L52 22Q65 26 66 35Z"/><path stroke="#e07948" stroke-width="4" d="M23 42l9-4m-4 9 8-5m12 4 7-6"/><path fill="#fffdfa" d="M28 30Q28 22 40 24T53 34Q55 44 41 43T28 30Z"/><circle cx="40" cy="33" r="6" fill="#ffba28"/>'],
 东南亚菜:['#d9ecd4','<path fill="#fff6d8" d="M10 34Q13 64 40 64T70 34Z"/><ellipse cx="40" cy="34" rx="30" ry="17" fill="#ff9758"/><path d="M20 35q10-19 24 0q6 11-10 10l-5-6 8-4" fill="#ffcf98"/><path d="M21 29l8 5m3-10-1 8m8-4-4 6"/><circle cx="53" cy="23" r="12" fill="#d8ed87"/><path d="M53 12v22M42 23h22m-18-8 14 16m-14-1 14-14" stroke="#79954d"/><path d="M22 48l-6 12m12-10-6 12" stroke="#729449"/>'],
 酒吧:['#e5ddfa','<path d="M40 45V65M27 66H53M12 20H68L40 48Z" fill="#fffaf0"/><path d="M21 29H59L40 48Z" fill="#ff8e81"/><path d="M32 10l14 27"/><circle cx="42" cy="30" r="5" fill="#a6bd61"/><path fill="#ffca58" d="M52 10a12 12 0 1 1 12 20Z"/><path d="M58 20l12-4m-12 4 13 3"/>'],
 川菜湘菜:['#fbe1ce','<path fill="#ed5941" d="M14 57Q37 50 41 24C46 13 65 21 61 34Q54 61 14 57Z"/><path d="M41 24L51 22 55 30 62 31 59 22Q60 15 68 13L65 9Q53 10 51 17Z" fill="#80a74d"/><path stroke="#ffbe97" d="M47 29q-2 11-11 17"/><g fill="#b64a36"><circle cx="21" cy="25" r="4"/><circle cx="29" cy="20" r="3"/><circle cx="28" cy="30" r="3"/></g>'],

 日料:['#ffe2ca','<rect x="14" y="32" width="52" height="26" rx="13" fill="#fffdf3"/><path fill="#ff9172" d="M11 43Q13 17 41 22T69 43Q40 35 11 43Z"/><path d="M26 26l-5 12m17-15-6 14m19-12-5 12m13-8-3 9" stroke="#ffebca" stroke-width="3"/><path d="M24 49h2m8 4h2m13-6h2"/>'],
 甜点:['#ffe0df','<path fill="#ffd68a" d="M13 34L65 24V58L13 62Z"/><path fill="#fffaf0" d="M13 43L65 36V46L13 52Z"/><path fill="#fffaf0" d="M13 34L44 15 65 24 63 34Q55 42 51 33Q40 44 35 35L13 40Z"/><circle cx="43" cy="21" r="7" fill="#f57861"/><path d="M43 15Q43 8 51 8"/>'],
 西餐:['#e0eace','<path fill="#ffd67f" d="M12 23Q35 3 66 22L41 69Z"/><path d="M12 23Q35 3 66 22L62 29Q36 14 16 30Z" fill="#d79b60"/><g fill="#f57e5c"><circle cx="30" cy="33" r="6"/><circle cx="48" cy="30" r="5"/><circle cx="41" cy="49" r="5"/></g>'],
 火锅:['#ffdfbd','<path d="M21 20Q14 15 22 9M40 18Q34 13 40 7M57 20Q51 15 58 9M11 38H6V47H14M68 38H74V47H66"/><path fill="#ffbb59" d="M10 36L18 60Q40 70 62 60L70 36Z"/><ellipse cx="40" cy="36" rx="30" ry="13" fill="#ff8762"/><path fill="#fff2c4" d="M40 23C12 31 68 38 40 49A30 13 0 0 0 40 23Z"/><circle cx="26" cy="35" r="4" fill="#fff"/>'],
 烧烤:['#ffeab6','<g transform="rotate(32 40 40)">'+[27,51].map(x=>'<path d="M'+x+' 6v67"/>'+[12,27,42].map((y,i)=>'<rect x="'+(x-9)+'" y="'+y+'" width="18" height="15" rx="5" fill="'+(i===1?'#b5cc71':'#ee965b')+'"/><path d="M'+(x-4)+' '+(y+5)+'l7 4"/>').join('')).join('')+'</g>']
};
export function dishArt(cat){
 if(cat==='粤菜')return '<span class="sketch dim">'+('<svg viewBox="0 0 80 80" fill="#ffcc75" stroke="#372d27" stroke-width="1.8" stroke-linejoin="round"><ellipse cx="40" cy="62" rx="31" ry="7" fill="#dbaf79" stroke="none"/><path d="M9 36v16a31 14 0 0 0 62 0V36"/><path d="M9 45a31 14 0 0 0 62 0" fill="none"/><ellipse cx="40" cy="36" rx="31" ry="15"/><ellipse cx="40" cy="36" rx="27" ry="12" fill="#be773e"/>'+[[29,31],[50,32],[39,43]].map(([x,y])=>'<g transform="translate('+x+' '+y+')"><path fill="#fffbe6" d="M-11 0Q-11-6 0-12Q11-6 11 0C11 9-11 9-11 0Z"/><path d="M-5-3L0-10 4-4M0-10V-3"/></g>').join('')+'</svg>')+'</span>';
 if(!Object.hasOwn(designs,cat))return fallback(cat==='咖啡茶饮'?4:0);
 const [bg,art]=designs[cat];
 return '<span class="sketch dish" style="background:'+bg+'"><svg aria-hidden="true" viewBox="0 0 80 80" fill="none" stroke="#302820" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="40" cy="66" rx="27" ry="4" fill="#3824111c" stroke="none"/>'+art+'</svg></span>';
}

const ratingMarks={
 '必回访':['#a23d31','#ffdfcc','M12 20S3 14 3 8.8C3 3 10 3 12 7C14 3 21 3 21 8.8C21 14 12 20 12 20Z'],
 '不错':['#456330','#e0edc8','M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M9 10v1m6-1v1M9 14q3 4 6 0'],
 '想去':['#60478b','#e8defd','M6 21V5Q6 3 8 3H16Q18 3 18 5V21L12 16Z'],
 '去过':['#305e6b','#dcedee','M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M8 12l3 3 5-6'],
 '一般':['#675c47','#eee8d9','M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M9 10v1m6-1v1M9 15h6'],
 '踩雷':['#87372e','#f6d7d1','M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M6 6l12 12']
};

export function mark(value){
 const [ink,bg,path]=ratingMarks[value]||ratingMarks['去过'];
 return '<span class="ratingMark"><svg aria-hidden="true" style="background:'+bg+';color:'+ink+'" viewBox="0 0 24 24" fill="'+(value==='必回访'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'"/></svg>'+(Object.hasOwn(ratingMarks,value)?value:'去过')+'</span>';
}
export const navShape='<svg viewBox="0 0 344 67" preserveAspectRatio="none" aria-hidden="true"><path fill="#191916" d="M33.5 0 H117 C141 0 139 36 172 36 S203 0 227 0 H310.5 A33.5 33.5 0 0 1 310.5 67 H33.5 A33.5 33.5 0 0 1 33.5 0Z"/></svg>';
