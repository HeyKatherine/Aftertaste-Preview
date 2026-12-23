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

// Small illustrated covers for the fictional collection.
export function art(i) {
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

