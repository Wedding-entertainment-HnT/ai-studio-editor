/* AI Studio Editor — tema & ikon. Muat PALING AKHIR (setelah fase7.js). Created by Hizul Wahyudin */
(() => {
document.head.appendChild(document.createElement('style')).textContent = `
:root{color-scheme:light;--bg:#fff;--panel:#fff;--panel2:#f1f2f4;--line:#dfe1e5;--text:#1d2025;--muted:#626873;--acc:#2456d6;--acc2:#2456d6;--stage:#e6e7ea;--chk:#d4d6da}
:root[data-tema=abu]{color-scheme:dark;--bg:#34363a;--panel:#3b3d42;--panel2:#47494f;--line:#55585f;--text:#f3f4f5;--muted:#bfc2c8;--acc:#8fb0ff;--acc2:#8fb0ff;--stage:#2b2d31;--chk:#404247}
:root[data-tema=gelap]{color-scheme:dark;--bg:#18191b;--panel:#1f2023;--panel2:#2a2c30;--line:#383a40;--text:#eceef0;--muted:#a0a4ac;--acc:#8fb0ff;--acc2:#8fb0ff;--stage:#101113;--chk:#232427}
#app{gap:0;padding:0}
header,#tools,#panel,#timeline,#stageWrap{border-radius:0;border-width:0}
header{border-bottom-width:1px}#tools{border-right-width:1px}#panel{border-left-width:1px}#timeline{border-top-width:1px}
#stageWrap{background:var(--stage)}
#stage{box-shadow:0 2px 16px rgba(0,0,0,.18);background:repeating-conic-gradient(var(--chk) 0 25%,var(--stage) 0 50%) 50%/20px 20px}
button,select,.inp{border-radius:6px}
button:hover,button.pri:hover{background:var(--panel2);border-color:var(--acc)}
button.pri,.tabs button.on,button.pri:hover{background:var(--acc);border-color:var(--acc);color:var(--bg)}
#tools button.on{background:var(--panel2);color:var(--acc);box-shadow:none}
#tools svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.card,.card.hero{background:none;border:0;border-bottom:1px solid var(--line);border-radius:0;padding:4px 0 16px;margin-bottom:12px}
.chips button{border-radius:6px}
#busy{color:#fff}`;

const I = {
  adjust:'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4', face:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8.5 14q3.5 3.5 7 0M9 9.5h.01M15 9.5h.01',
  filter:'M9 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12M15 8a6 6 0 1 0 0 12 6 6 0 0 0 0-12', tpl:'M4 4h16v6H4zM4 14h7v6H4zM15 14h5v6h-5z',
  crop:'M7 2v15h15M2 7h15v15', text:'M5 6V4h14v2M12 4v16M9 20h6', sticker:'M4 4h16v10l-6 6H4zM14 20v-6h6',
  frame:'M3 3h18v18H3zM7 7h10v10H7z', collage:'M3 3h18v18H3zM12 3v18M12 12h9', project:'M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7',
  ai:'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z', clips:'M3 5h18v14H3zM8 5v14M16 5v14',
  fx:'M13 2L4 14h7l-1 8 9-12h-7z', sub:'M3 5h18v14H3zM7 12h5M15 12h2M7 15h10', audio:'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0'
};
Object.values(TOOLS).forEach(list => list.forEach(t => { if(I[t[0]]) t[1] = `<svg viewBox="0 0 24 24"><path d="${I[t[0]]}"/></svg>`; }));
$('#tabPhoto').textContent = 'Foto'; $('#tabVideo').textContent = 'Video';
document.querySelectorAll('header button').forEach(b => b.textContent = b.textContent.replace(/[📂⬇◐]\s*/gu,''));

// hapus emoji dekoratif di panel (stiker & teks buatan pengguna tidak disentuh)
const bersih = () => { if(S.tool==='sticker') return;
  document.querySelectorAll('#panel b, #panel button, #panel summary').forEach(el => el.childNodes.forEach(n => {
    if(n.nodeType===3 && /[\u{1F300}-\u{1FAFF}✨]/u.test(n.data)) n.data = n.data.replace(/[\u{1F300}-\u{1FAFF}✨]\uFE0F?\s*/gu,'');
  }));
};
new MutationObserver(bersih).observe($('#panel'), {childList:true});

const NAMA = {terang:'Terang', abu:'Abu', gelap:'Gelap'};
const pilih = document.createElement('select'); pilih.title = 'Tema';
pilih.innerHTML = Object.entries(NAMA).map(([k,v]) => `<option value="${k}">${v}</option>`).join('');
const pakai = t => { document.documentElement.dataset.tema = pilih.value = NAMA[t] ? t : 'terang'; try{ localStorage.setItem('tema', pilih.value); }catch(e){} };
pilih.onchange = () => pakai(pilih.value);
$('#expFmt').before(pilih);
let awal; try{ awal = localStorage.getItem('tema'); }catch(e){}
pakai(awal);
setMode(S.mode);
})();
