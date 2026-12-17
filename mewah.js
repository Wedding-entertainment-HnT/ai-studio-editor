/* AI Studio Editor — sentuhan mewah: navy, emas, huruf serif. Muat setelah tema.js. Created by Hizul Wahyudin */
(() => {
document.head.appendChild(Object.assign(document.createElement('link'), {rel:'stylesheet', crossOrigin:'anonymous', href:'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600&display=swap'}));
document.head.appendChild(document.createElement('style')).textContent = `
:root[data-tema=terang]{--bg:#fff;--panel:#fffefc;--panel2:#f4f2ed;--line:#e5e1d8;--text:#1a2233;--muted:#656b7a;--acc:#846420;--acc2:#846420;--stage:#ebe9e4;--chk:#dedbd4}
:root[data-tema=abu],:root[data-tema=gelap]{--acc:#d9bc7a;--acc2:#d9bc7a}
#app{grid-template-rows:68px minmax(0,1fr) auto}
header{--bg:#141c2f;--panel2:#202a44;--line:#39435f;--text:#f6f2e9;--muted:#bcc2d2;--acc:#d9bc7a;background:#141c2f;color:var(--text);color-scheme:dark;border-bottom:2px solid #b8964f;padding:0 18px;gap:10px}
.logo,h3,#empty .judul{font-family:'Cormorant Garamond',Georgia,serif}
.logo{font-size:25px;font-weight:700}.logo b{color:#d9bc7a;font-style:italic}
.wm{font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-size:15px;color:#d9bc7a}
h3{font-size:21px;font-weight:700;padding-bottom:8px;border-bottom:1px solid var(--line)}
button,select,.inp{border-radius:8px}
button.pri{box-shadow:0 3px 10px rgba(132,100,32,.25)}
#panel{padding:20px;box-shadow:-8px 0 24px rgba(20,28,47,.05)}
#tools{padding:12px 8px;gap:6px}
#tools button{padding:11px 2px}
#tools button.on{box-shadow:inset 0 0 0 1px var(--acc)}
.row{margin-bottom:18px}
.card b{font-size:13.5px;margin-bottom:8px}
input[type=range]{height:2px}
input[type=range]::-webkit-slider-thumb{width:17px;height:17px;background:var(--panel);border:2px solid var(--acc);box-shadow:0 1px 4px rgba(0,0,0,.2)}
input[type=range]::-moz-range-thumb{width:13px;height:13px;border-radius:50%;background:var(--panel);border:2px solid var(--acc)}
.preset canvas{border-radius:4px;box-shadow:0 3px 10px rgba(0,0,0,.14)}
#stageWrap{padding:32px}
#stage{box-shadow:0 18px 50px rgba(20,28,47,.28)}
#empty{border:1px solid var(--line)}#empty.drag{border-color:var(--acc)}
#empty svg{width:56px;height:56px;fill:none;stroke:var(--acc);stroke-width:1}
#empty .judul{font-size:30px;font-weight:700;color:var(--text)}
@media (max-width: 820px) {
  #app {
    height: 100vh;
    height: 100dvh;

    /* Header, pratinjau, penyesuaian, timeline, menu alat. */
    grid-template-rows: 60px minmax(0, 1fr) clamp(80px, 17vh, 130px) auto auto;
    grid-template-rows: 60px minmax(0, 1fr) clamp(80px, 17dvh, 130px) auto auto;
  }

  #app > header { padding: 0 10px; }
  .logo { font-size: 20px; }

  #app > #stageWrap {
    min-width: 0;
    min-height: 0;
    padding: 4px;
  }

  #app > #panel {
    min-height: 0;
    padding: 10px 12px;
    overflow-y: auto;
  }

  #panel h3 {
    margin-bottom: 6px;
    padding-bottom: 4px;
    font-size: 18px;
  }

  #panel .row { margin-bottom: 10px; }

  #empty svg { display: none; }
  #empty .judul { font-size: 22px; }
}`;
const kosong = $('#empty');
kosong.querySelector('.big').outerHTML = `<svg viewBox="0 0 24 24"><path d="M3 3h18v18H3zM6 6h12v12H6zM6 16l4-4 3 3 2-2 3 3"/></svg><div class="judul">Mulai karya Anda</div>`;
kosong.insertAdjacentHTML('beforeend', `<button class="pri" onclick="$('#file').click()">Pilih foto atau video</button>`);
})();
