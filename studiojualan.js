/* AI Studio Editor — Studio Jualan lokal.
   Muat sesudah modul editor yang lain. */
(() => {
  'use strict';

  const BRAND_KEY = 'aistudio-brand-jualan-v1';
  const SIZES = {
    square: [1080, 1080],
    feed: [1080, 1350],
    story: [1080, 1920]
  };

  const TEMPLATES = {
   premium: {
     label: 'Premium Showcase',
     badge: 'KOLEKSI PILIHAN',
     bg: '#10121c',
     fg: '#fff8eb'
   },
    promo: {label:'Promo Produk', badge:'PROMO', bg:'#171a28', fg:'#ffffff'},
    new:   {label:'Produk Baru', badge:'PRODUK BARU', bg:'#f5f1e8', fg:'#222222'},
    flash: {label:'Flash Sale', badge:'FLASH SALE', bg:'#38152b', fg:'#ffffff'},
    menu:  {label:'Menu / Harga', badge:'MENU', bg:'#fff7e6', fg:'#262016'},
    proof: {label:'Testimoni', badge:'TESTIMONI', bg:'#eaf3ed', fg:'#173128'}
  };

  function readBrand() {
    try {
      const saved = JSON.parse(localStorage.getItem(BRAND_KEY) || '{}');
      return saved && typeof saved === 'object' ? saved : {};
    } catch {
      return {};
    }
  }

  const brand = readBrand();
  const f = {
    business: String(brand.business || '').slice(0, 50),
    wa: String(brand.wa || '').slice(0, 28),
    color: /^#[0-9a-f]{6}$/i.test(brand.color) ? brand.color : '#f4b740',
    product:'', oldPrice:'', price:'', message:'',
    template:'premium', size:'feed'
  };
  let lastDesign = null;

  const limits = {
    business:50, wa:28, product:65, oldPrice:24, price:24, message:120
  };

  function field(key, label, placeholder = '') {
    return `<div class="row">
      <label for="sj_${key}">${label}</label>
      <input id="sj_${key}" class="inp" maxlength="${limits[key]}"
        placeholder="${placeholder}" value="${esc(f[key])}"
        oninput="STUDIOJUALAN.set('${key}',this.value)">
    </div>`;
  }

  function options(list, current) {
    return Object.entries(list).map(([k, label]) =>
      `<option value="${k}" ${k === current ? 'selected' : ''}>${label}</option>`
    ).join('');
  }

  function panel() {
    return `<h3>Studio Jualan</h3>
      <div class="card">
        <b>Desain posting</b>
        <label for="sj_template">Template</label>
        <select id="sj_template" class="inp"
          onchange="STUDIOJUALAN.set('template',this.value)">
          ${options(Object.fromEntries(Object.entries(TEMPLATES)
            .map(([k, t]) => [k, t.label])), f.template)}
        </select>
        <label for="sj_size">Ukuran</label>
        <select id="sj_size" class="inp"
          onchange="STUDIOJUALAN.set('size',this.value)">
          ${options({
            square:'Feed persegi · 1:1',
            feed:'Feed potret · 4:5',
            story:'Story / Status · 9:16'
          }, f.size)}
        </select>

        ${field('product', 'Nama produk', 'Kopi Susu Gula Aren')}
        ${field('price', 'Harga sekarang', 'Rp18.000')}
        ${field('oldPrice', 'Harga sebelumnya (opsional)', 'Rp22.000')}

        <label for="sj_message">Keterangan promo atau kutipan pelanggan</label>
        <textarea id="sj_message" class="inp" rows="3" maxlength="120"
          placeholder="Tulis promo atau kutipan asli pelanggan"
          oninput="STUDIOJUALAN.set('message',this.value)">${esc(f.message)}</textarea>

        <button class="pri" onclick="STUDIOJUALAN.apply()">Buat desain</button>
        <button onclick="STUDIOJUALAN.caption()">Buat caption</button>
        <p class="muted">Buka foto produk dahulu. Setelah desain dibuat,
          ubah tulisan di menu Teks atau tekan Undo untuk kembali.</p>
      </div>

      <div class="card">
        <b>Brand Kit</b>
        ${field('business', 'Nama usaha')}
        ${field('wa', 'Nomor WhatsApp usaha')}
        <label for="sj_color">Warna merek</label>
        <input id="sj_color" type="color" value="${f.color}"
          oninput="STUDIOJUALAN.set('color',this.value)">
        <button onclick="STUDIOJUALAN.saveBrand()">Simpan Brand Kit</button>
        <p class="muted">Disimpan di browser ini. Cantumkan hanya
          nomor yang memang ingin dipublikasikan.</p>
      </div>

      <div class="card" id="sj_captionBox" hidden>
        <label for="sj_caption">Caption siap salin</label>
        <textarea id="sj_caption" class="inp" rows="7"></textarea>
        <button onclick="STUDIOJUALAN.copy()">Salin caption</button>
        <p class="muted">Disusun dari isian Anda, tanpa AI generatif.</p>
      </div>`;
  }

  function makeCanvas(w, h) {
    return Object.assign(document.createElement('canvas'), {width:w, height:h});
  }

  function paintPhoto(ctx, img, x, y, w, h, cover) {
    const k = cover
      ? Math.max(w / img.width, h / img.height)
      : Math.min(w / img.width, h / img.height);
    const iw = img.width * k, ih = img.height * k;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
    ctx.restore();
  }

  function design(source) {
    const [w, h] = SIZES[f.size];
    const t = TEMPLATES[f.template];
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const text = [];

    // Samakan ukuran tulisan antarformat: ukur dari lebar,
    // lalu ubah ke satuan tinggi yang dipakai editor.
    function add(value, x, y, px, color, maxW, bold = true) {
      const str = value.trim().replace(/\s+/g, ' ');
      if (!str) return;
      ctx.font = `${bold ? 700 : 400} ${px}px Arial`;
      const width = ctx.measureText(str).width;
      const fit = Math.min(px, px * maxW / Math.max(1, width));

      text.push({
        text:str, x:x * 100, y:y * 100, size:fit / h * 100,
        color, font:'Arial', bold, shadow:false
      });
    }

    function block(value, x, y, px, color, maxW, bold = true) {
      const words = value.trim().split(/\s+/);
      if (!words[0]) return;
      ctx.font = `${bold ? 700 : 400} ${px}px Arial`;
      let first = '';

      for (let i = 0; i < words.length; i++) {
        const line = first ? `${first} ${words[i]}` : words[i];
        if (first && ctx.measureText(line).width > maxW) {
          add(first, x, y, px, color, maxW, bold);
          add(words.slice(i).join(' '), x, y + px * 1.10 / h,
            px, color, maxW, bold);
          return;
        }
        first = line;
      }
      add(first, x, y + px * .32 / h, px, color, maxW, bold);
    }

    const rect = (x, y, ww, hh, fill) => {
      ctx.fillStyle = fill;
      ctx.fillRect(x * w, y * h, ww * w, hh * h);
    };
   if (f.template === 'premium') {
     const accent = f.color;
     const ink = '#fff8eb';
     const muted = '#c5c8d5';
   
     function rounded(x, y, ww, hh, radius) {
       const a = x * w, b = y * h;
       const width = ww * w, height = hh * h;
       const r = Math.min(radius, width / 2, height / 2);
       ctx.beginPath();
       ctx.moveTo(a + r, b);
       ctx.arcTo(a + width, b, a + width, b + height, r);
       ctx.arcTo(a + width, b + height, a, b + height, r);
       ctx.arcTo(a, b + height, a, b, r);
       ctx.arcTo(a, b, a + width, b, r);
       ctx.closePath();
     }
   
     function box(x, y, ww, hh, radius, fill, stroke) {
       rounded(x, y, ww, hh, radius);
       ctx.fillStyle = fill;
       ctx.fill();
       if (stroke) {
         ctx.lineWidth = 2;
         ctx.strokeStyle = stroke;
         ctx.stroke();
       }
     }
   
     // Latar gelap dengan cahaya lembut mengikuti warna merek.
     rect(0, 0, 1, 1, t.bg);
     const glow = ctx.createRadialGradient(
       .78 * w, .27 * h, 0, .78 * w, .27 * h, .86 * w
     );
     glow.addColorStop(0, `${accent}48`);
     glow.addColorStop(.55, `${accent}18`);
     glow.addColorStop(1, `${accent}00`);
     rect(0, 0, 1, 1, glow);
   
     // Batasi desain Story agar informasi penting tidak terlalu
     // dekat dengan bagian atas dan bawah antarmuka aplikasi.
     const story = f.size === 'story';
     const top = story ? .10 : .045;
     const bottom = story ? .88 : .955;
     const usable = bottom - top;
     const Y = v => top + v * usable;
   
     add(f.business.trim() || t.badge, .5, Y(.03), 30, ink, .83*w);
     rect(.44, Y(.066), .12, .003, accent);
   
     // Foto ditampilkan utuh: cocok untuk produk dan PNG transparan.
     const frameY = Y(.095), frameH = .49 * usable;
     ctx.save();
     ctx.shadowColor = 'rgba(0,0,0,.45)';
     ctx.shadowBlur = 42;
     ctx.shadowOffsetY = 18;
     box(.06, frameY, .88, frameH, 34, '#252938');
     ctx.restore();
   
     const photoX = .08, photoY = frameY + .015 * usable;
     const photoW = .84, photoH = frameH - .03 * usable;
     ctx.save();
     rounded(photoX, photoY, photoW, photoH, 23);
     ctx.clip();
     paintPhoto(ctx, source, photoX*w, photoY*h, photoW*w, photoH*h, false);
     ctx.restore();
     box(.06, frameY, .88, frameH, 34, 'transparent', `${accent}80`);
   
     // Tulisan tetap berupa lapisan yang dapat diedit.
     block(f.product, .5, Y(.635), 51, ink, .86*w);
     if (f.price.trim()) {
       // Warna netral menjaga harga terbaca meski warna merek gelap.
       add(f.price, .5, Y(.765), 59, ink, .84*w);
     }
     if (f.oldPrice.trim()) {
       add(`Sebelumnya ${f.oldPrice.trim()}`, .5, Y(.82), 24, muted, .84*w);
     }
     if (f.message.trim()) {
       add(f.message, .5, Y(.875), 28, muted, .85*w, false);
     }
   
     if (f.wa.trim()) {
       const rgb = accent.slice(1).match(/../g)
         .map(n => parseInt(n, 16) / 255)
         .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
       const luminance = .2126*rgb[0] + .7152*rgb[1] + .0722*rgb[2];
       const ctaInk = luminance > .179 ? '#10121c' : '#ffffff';
   
       box(.13, Y(.922), .74, .078 * usable, 28, accent);
       add(`Pesan via WhatsApp: ${f.wa.trim()}`,
         .5, Y(.961), 29, ctaInk, .66*w);
     }
   
     return {canvas:c, text};
   }

    rect(0, 0, 1, 1, t.bg);
    rect(0, 0, 1, .014, f.color);

    // Template punya area foto berbeda, tetapi teks tetap berupa
    // lapisan editor, bukan dilebur ke latar.
    const layouts = {
      promo: [.06, .15, .88, .42, false],
      new:   [.00, .13, 1.00, .44, true],
      flash: [.06, .17, .88, .40, true],
      menu:  [.17, .14, .66, .41, false],
      proof: [.23, .15, .54, .37, false]
    };
    const [x, y, ww, hh, cover] = layouts[f.template];
    rect(x, y, ww, hh, f.color);
    const pad = cover ? 0 : .013 * w;
    paintPhoto(ctx, source, x*w + pad, y*h + pad,
      ww*w - pad*2, hh*h - pad*2, cover);

    rect(.31, .085, .38, .046, f.color);
    // Hitam atau putih dipilih dari luminans warna merek.
    const rgb = f.color.slice(1).match(/../g).map(n => parseInt(n, 16) / 255);
    const lin = rgb.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    const luminance = .2126 * lin[0] + .7152 * lin[1] + .0722 * lin[2];
    const badgeInk = luminance > .179 ? '#121212' : '#ffffff';

    add(f.business, .5, .052, 32, t.fg, .88*w);
    add(t.badge, .5, .108, 30, badgeInk, .34*w);
    block(f.product, .5, .617, 58, t.fg, .88*w);
    const prices = [f.oldPrice ? `Sebelumnya ${f.oldPrice.trim()}` : '',
      f.price.trim()].filter(Boolean).join('  →  ');
    add(prices, .5, .758, 44, t.fg, .88*w);
    block(f.message, .5, .818, 30, t.fg, .86*w, false);
    if (f.wa.trim()) {
      rect(.11, .917, .78, .058, f.color);
      add(`Pesan via WhatsApp: ${f.wa.trim()}`, .5, .946, 32, badgeInk, .73*w);
    }

    return {canvas:c, text};
  }

  function apply() {
    if (S.mode !== 'photo' || !S.src) return toast('Buka foto produk dahulu.');
    if (!f.product.trim()) return toast('Isi nama produk dahulu.');
    if (f.template === 'proof' && !f.message.trim()) {
      return toast('Masukkan kutipan pelanggan yang asli.');
    }
    if (f.oldPrice.trim() && !f.price.trim()) {
      return toast('Isi harga sekarang jika memakai harga sebelumnya.');
    }
    if (S.src === lastDesign) {
      return toast('Ini sudah berupa poster. Tekan Undo atau buka foto produk untuk membuat variasi.');
    }
    if (!confirm('Buat poster dari foto saat ini? Teks dan pengaturan foto saat ini akan diganti di editor. Anda bisa membatalkan dengan Undo.')) return;

    const photo = makeCanvas(1, 1);
    try {
      const size = Math.max(S.src.width, S.src.height);
      // Pakai hasil warna/crop editor saat ini, tetapi jangan
      // ikut menyalin tulisan lama ke dalam foto produk.
      const ok = drawPhoto(photo, photo.getContext('2d'), {
        scale:Math.min(1, 1600 / size), text:false
      });
      if (!ok) throw new Error('Foto tidak tersedia.');

      const next = design(photo);
      const edits = newEdits();
      edits.texts = next.text;
      edits.selText = next.text.length ? 0 : -1;

      pushHistory();
      S.src = lastDesign = next.canvas;
      S.ed.photo = edits;
      setTool('text');
      render();
      toast('Desain siap. Edit tulisan di menu Teks, lalu Export.');
    } catch (e) {
      console.error(e);
      toast('Desain gagal dibuat: ' + e.message);
    } finally {
      photo.width = photo.height = 1;
    }
  }

  window.STUDIOJUALAN = {
    set(key, value) {
      if (Object.hasOwn(limits, key)) {
        f[key] = String(value).slice(0, limits[key]);
      } else if (
        (key === 'color' && /^#[0-9a-f]{6}$/i.test(value)) ||
        (key === 'template' && Object.hasOwn(TEMPLATES, value)) ||
        (key === 'size' && Object.hasOwn(SIZES, value))
      ) {
        f[key] = value;
      }
    },

    saveBrand() {
      try {
        const {business, wa, color} = f;
        localStorage.setItem(BRAND_KEY, JSON.stringify({business, wa, color}));
        toast('Brand Kit disimpan di browser ini.');
      } catch {
        toast('Browser tidak mengizinkan penyimpanan Brand Kit.');
      }
    },

    apply,

    caption() {
      if (!f.product.trim()) return toast('Isi nama produk dahulu.');
      const lines = [
        f.business.trim(),
        f.product.trim(),
        f.price.trim() ? `Harga: ${f.price.trim()}` : '',
        f.price.trim() && f.oldPrice.trim()
          ? `Harga sebelumnya: ${f.oldPrice.trim()}` : '',
        f.message.trim(),
        f.wa.trim() ? `Pesan via WhatsApp: ${f.wa.trim()}` : ''
      ];
      $('#sj_captionBox').hidden = false;
      $('#sj_caption').value = lines.filter(Boolean).join('\n');
      $('#sj_caption').focus();
    },

    async copy() {
      const input = $('#sj_caption');
      if (!input?.value) return;
      try {
        await navigator.clipboard.writeText(input.value);
        toast('Caption disalin.');
      } catch {
        input.focus();
        input.select();
        toast('Salin teks yang sudah dipilih secara manual.');
      }
    }
  };

  TOOLS.photo.splice(1, 0, ['jualan', '🛍️', 'Studio Jualan']);

  const basePanel = renderPanel;
  renderPanel = () => {
    if (S.mode !== 'photo' || S.tool !== 'jualan') return basePanel();
    $('#panel').innerHTML = panel();
    $('#timeline').style.display = 'none';
  };

  if (S.mode === 'photo') renderTools();
})();
