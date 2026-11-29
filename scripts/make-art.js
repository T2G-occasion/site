// Génère les illustrations "studio" des pièces (public/img/parts/*.svg)
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'public', 'img', 'parts');
fs.mkdirSync(out, { recursive: true });

const S = 'fill="none" stroke="#f2f2f2" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
const T = 'fill="none" stroke="#8a8a8a" stroke-width="1.5" stroke-linecap="round"';
const Y = 'fill="none" stroke="#00aeef" stroke-width="3" stroke-linecap="round"';

function wrap(name, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
<defs>
<radialGradient id="l" cx="50%" cy="18%" r="75%"><stop offset="0" stop-color="#3a3a3a"/><stop offset=".55" stop-color="#1c1c1c"/><stop offset="1" stop-color="#101010"/></radialGradient>
<radialGradient id="f" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs>
<rect width="800" height="600" fill="url(#l)"/>
<ellipse cx="400" cy="512" rx="260" ry="26" fill="url(#f)"/>
<line x1="0" y1="512" x2="800" y2="512" stroke="#2c2c2c" stroke-width="1"/>
${body}
<text x="40" y="568" fill="#6a6a6a" font-family="Arial Narrow, Arial, sans-serif" font-size="14" letter-spacing="3">T2G.OCCASION — ${name.toUpperCase()}</text>
</svg>`;
}

const ring = (cx, cy, n, r, hr) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return `<circle cx="${(cx + Math.cos(a) * r).toFixed(1)}" cy="${(cy + Math.sin(a) * r).toFixed(1)}" r="${hr}" ${S}/>`;
}).join('');

const art = {
  frein: wrap('Disque de frein', `
    <circle cx="400" cy="290" r="190" ${S}/>
    <circle cx="400" cy="290" r="176" ${T}/>
    <circle cx="400" cy="290" r="92" ${S}/>
    <circle cx="400" cy="290" r="38" ${S}/>
    ${ring(400, 290, 5, 64, 8)}
    ${ring(400, 290, 24, 140, 7)}
    ${Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return `<line x1="${400 + Math.cos(a) * 92}" y1="${290 + Math.sin(a) * 92}" x2="${400 + Math.cos(a + .25) * 112}" y2="${290 + Math.sin(a + .25) * 112}" ${T}/>`; }).join('')}
    <path d="M560 170 q70 60 60 170 l-46 -8 q8 -90 -44 -140 z" ${Y}/>`),
  echappement: wrap('Échappement', `
    <path d="M110 380 C190 380 210 300 300 300" ${S}/>
    <path d="M110 410 C200 410 230 330 300 330" ${S}/>
    <path d="M300 280 L620 230 L680 250 L680 360 L620 380 L300 350 Z" ${S}/>
    <path d="M330 286 L330 346" ${T}/><path d="M600 236 L600 374" ${T}/>
    <ellipse cx="680" cy="305" rx="18" ry="55" ${S}/>
    <ellipse cx="680" cy="305" rx="8" ry="30" ${Y}/>
    <path d="M380 300 L560 276" ${T}/><path d="M380 330 L560 350" ${T}/>`),
  reservoir: wrap('Réservoir', `
    <path d="M150 380 C150 250 260 170 420 170 C560 170 650 230 660 300 C665 350 640 390 600 400 L200 410 C170 410 150 400 150 380 Z" ${S}/>
    <path d="M200 380 C220 290 300 230 420 222" ${T}/>
    <ellipse cx="450" cy="196" rx="46" ry="12" ${S}/>
    <ellipse cx="450" cy="196" rx="22" ry="5" ${Y}/>
    <path d="M560 260 C600 280 620 320 600 360" ${T}/>
    <path d="M250 410 L250 440 M560 402 L560 432" ${S}/>`),
  phare: wrap('Optique de phare', `
    <path d="M250 200 L550 200 L610 300 L520 420 L280 420 L190 300 Z" ${S}/>
    <path d="M280 236 L520 236 L560 300 L500 384 L300 384 L240 300 Z" ${T}/>
    <path d="M300 280 L380 260 L380 300 L300 320 Z" ${S}/>
    <path d="M500 280 L420 260 L420 300 L500 320 Z" ${S}/>
    <path d="M320 350 L480 350" ${Y}/>
    <circle cx="400" cy="330" r="6" ${S}/>`),
  jante: wrap('Jante', `
    <circle cx="400" cy="290" r="200" ${S}/>
    <circle cx="400" cy="290" r="180" ${T}/>
    <circle cx="400" cy="290" r="44" ${S}/>
    <circle cx="400" cy="290" r="16" ${Y}/>
    ${Array.from({ length: 3 }, (_, i) => { const a = i / 3 * Math.PI * 2 - Math.PI / 2; const b = a + .5; return `<path d="M${400 + Math.cos(a) * 44} ${290 + Math.sin(a) * 44} L${400 + Math.cos(a - .12) * 178} ${290 + Math.sin(a - .12) * 178} M${400 + Math.cos(b - .3) * 44} ${290 + Math.sin(b - .3) * 44} L${400 + Math.cos(b) * 178} ${290 + Math.sin(b) * 178}" ${S}/>`; }).join('')}`),
  moteur: wrap('Bloc moteur', `
    <path d="M220 420 L220 300 L300 260 L300 170 L470 170 L470 260 L580 300 L600 420 Z" ${S}/>
    ${[190, 210, 230, 250].map(y => `<line x1="300" y1="${y}" x2="470" y2="${y}" ${T}/>`).join('')}
    <circle cx="300" cy="360" r="46" ${S}/><circle cx="300" cy="360" r="20" ${T}/>
    <circle cx="500" cy="370" r="34" ${S}/>
    <path d="M330 150 L440 150 L440 170 L330 170 Z" ${S}/>
    <path d="M470 220 L560 200 L600 220" ${Y}/>`),
  retro: wrap('Rétroviseurs', `
    <path d="M180 200 C180 150 330 140 340 190 C350 240 200 260 180 200 Z" ${S}/>
    <path d="M460 190 C470 140 620 150 620 200 C600 260 450 240 460 190 Z" ${S}/>
    <path d="M260 230 L300 420" ${S}/><path d="M540 230 L500 420" ${S}/>
    <circle cx="300" cy="420" r="10" ${S}/><circle cx="500" cy="420" r="10" ${S}/>
    <path d="M200 196 C230 170 300 170 320 192" ${T}/>
    <path d="M480 192 C500 170 570 170 600 196" ${Y}/>`),
  selle: wrap('Selle', `
    <path d="M120 360 C160 300 260 280 360 290 C420 296 450 260 520 250 C600 240 680 270 690 320 L690 360 Z" ${S}/>
    <path d="M140 360 L690 360" ${S}/>
    <path d="M170 340 C220 310 300 306 370 312 C430 318 470 284 540 276 C600 270 650 290 666 320" ${T}/>
    <path d="M360 290 C380 300 400 300 420 284" ${Y}/>
    <path d="M200 360 L200 390 M620 360 L620 390" ${S}/>`),
  fourche: wrap('Fourche', `
    <path d="M300 120 L500 120 L500 160 L300 160 Z" ${S}/>
    <path d="M310 220 L490 220 L490 250 L310 250 Z" ${S}/>
    <path d="M330 160 L330 470 M370 160 L370 470" ${S}/>
    <path d="M430 160 L430 470 M470 160 L470 470" ${S}/>
    <path d="M325 300 L375 300 M425 300 L475 300" ${T}/>
    <path d="M320 470 L380 470 L380 490 L320 490 Z M420 470 L480 470 L480 490 L420 490 Z" ${S}/>
    <circle cx="400" cy="140" r="8" ${Y}/>`),
  levier: wrap('Commandes', `
    <path d="M160 260 L360 260 L380 240 L460 240 L470 300 L380 300 L360 290 L160 290 Z" ${S}/>
    <path d="M460 270 C560 270 640 300 690 350" ${S}/>
    <path d="M460 292 C560 296 630 320 676 362" ${S}/>
    <path d="M380 200 L460 200 L460 240 L380 240 Z" ${S}/>
    <path d="M390 214 L450 214" ${Y}/>
    <circle cx="420" cy="270" r="10" ${T}/>`),
  carenage: wrap('Carénage', `
    <path d="M140 400 L240 220 L520 180 L660 260 L640 360 L420 420 Z" ${S}/>
    <path d="M260 260 L480 230 L560 280 L420 350 Z" ${T}/>
    <path d="M220 370 L380 330" ${Y}/>
    <circle cx="560" cy="330" r="10" ${S}/><circle cx="260" cy="310" r="10" ${S}/>`),
  placeholder: wrap('Pièce', `
    <path d="M330 220 L470 220 L520 300 L470 380 L330 380 L280 300 Z" ${S}/>
    <circle cx="400" cy="300" r="34" ${Y}/>`),
};

for (const [k, v] of Object.entries(art)) fs.writeFileSync(path.join(out, k + '.svg'), v);
console.log('Illustrations générées :', Object.keys(art).join(', '));
