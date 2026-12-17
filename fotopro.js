/* AI Studio Editor — Foto Pro lokal, tanpa API.
   Muat setelah seluruh modul editor.
*/
(() => {
  'use strict';

  const defaults = () => ({
    tone: 0,
    wb: 0,
    vibrance: 0,
    detail: 0,
    denoise: 0
  });

  let settings = defaults();
  let working = false;

  const items = [
    ['tone', 'Rentang tonal', 80],
    ['wb', 'White balance otomatis', 100],
    ['vibrance', 'Vibrance', 70],
    ['detail', 'Detail / ketajaman', 80],
    ['denoise', 'Reduksi noise ringan', 60]
  ];

  const presets = {
    auto: {
      tone: 55, wb: 45, vibrance: 20, detail: 25, denoise: 8
    },
    natural: {
      tone: 25, wb: 30, vibrance: 12, detail: 15, denoise: 5
    },
    product: {
      tone: 55, wb: 65, vibrance: 25, detail: 35, denoise: 5
    },
    night: {
      tone: 35, wb: 25, vibrance: 10, detail: 10, denoise: 35
    },
    balance: {
      tone: 0, wb: 75, vibrance: 0, detail: 0, denoise: 0
    }
  };

  const limit = v => Math.max(0, Math.min(255, v));
  const yieldUI = () => new Promise(resolve => setTimeout(resolve, 0));

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function panel() {
    return `
      <h3>Foto Pro</h3>

      <div class="card">
        <b>Perbaikan sekali klik</b>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          <button class="pri" onclick="FOTOPRO.preset('auto')">
            ✨ Auto Enhance
          </button>
          <button onclick="FOTOPRO.preset('natural')">Natural</button>
          <button onclick="FOTOPRO.preset('product')">Produk</button>
          <button onclick="FOTOPRO.preset('night')">Foto Malam</button>
          <button onclick="FOTOPRO.preset('balance')">
            White Balance
          </button>
        </div>
        <p class="muted" style="margin-top:8px">
          Tombol di atas langsung memproses foto.
          Gunakan Undo untuk membatalkannya.
        </p>
      </div>

      <div class="card">
        <b>Kontrol manual</b>

        ${items.map(([key, label, max]) => `
          <div class="row">
            <label>
              ${label}
              <span id="fp_${key}">${settings[key]}</span>
            </label>
            <input type="range" min="0" max="${max}"
              value="${settings[key]}"
              oninput="FOTOPRO.set('${key}',this.value)">
          </div>
        `).join('')}

        <button class="pri" onclick="FOTOPRO.apply()">
          Terapkan ke foto
        </button>
        <button onclick="FOTOPRO.reset()">Reset slider</button>
      </div>

      <p class="muted">
        Slider belum mengubah foto sebelum Anda menekan Terapkan.
        Hasil diproses pada resolusi sumber dan ikut tersimpan saat Export.
      </p>

      <p class="muted">
        Penerapan berulang akan menumpuk efek.
        White balance otomatis kurang cocok untuk foto dengan pencahayaan
        artistik atau satu warna dominan. Reduksi noise dapat mengurangi
        tekstur halus.
      </p>
    `;
  }

  // Analisis memakai sampel kecil supaya lebih ringan.
  function analyze(source) {
    const k = Math.min(1, 600 / Math.max(source.width, source.height));
    const c = canvas(
      Math.max(1, Math.round(source.width * k)),
      Math.max(1, Math.round(source.height * k))
    );

    const x = c.getContext('2d', {willReadFrequently: true});
    x.drawImage(source, 0, 0, c.width, c.height);

    const d = x.getImageData(0, 0, c.width, c.height).data;
    const hist = new Uint32Array(256);
    const sums = [0, 0, 0];
    let count = 0, neutralCount = 0;

    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 230) continue;

      const r = d[i], g = d[i + 1], b = d[i + 2];
      const l = Math.round(.2126 * r + .7152 * g + .0722 * b);
      hist[l]++;
      count++;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);

      // Hindari bayangan pekat, putih terbakar, dan warna sangat jenuh.
      if (l > 25 && l < 235 && max - min < 65) {
        sums[0] += r;
        sums[1] += g;
        sums[2] += b;
        neutralCount++;
      }
    }

    function percentile(fraction) {
      const target = count * fraction;
      let n = 0;
      for (let i = 0; i < 256; i++) {
        n += hist[i];
        if (n >= target) return i;
      }
      return 255;
    }

    const low = count ? percentile(.01) : 0;
    const high = count ? percentile(.99) : 255;

    let gains = [1, 1, 1];

    if (neutralCount > 100) {
      const mean = sums.reduce((a, b) => a + b, 0) / 3;
      gains = sums.map(v =>
        Math.max(.8, Math.min(1.25, mean / Math.max(1, v)))
      );
    }

    return {low, high, gains};
  }

  async function processPhoto(values) {
    if (working || S.mode !== 'photo') return;
    if (!S.src) return toast('Buka foto terlebih dahulu');

    if (!Object.values(values).some(v => v > 0)) {
      return toast('Naikkan minimal satu slider');
    }

    working = true;
    const source = S.src;

    let out = null;
    let blurred = null;

    pause();
    busy(true, 'Memperbaiki foto...');

    try {
      await yieldUI();

      const {low, high, gains} = analyze(source);
      const w = source.width, h = source.height;

      out = canvas(w, h);
      const ctx = out.getContext('2d', {willReadFrequently: true});
      ctx.drawImage(source, 0, 0);

      const image = ctx.getImageData(0, 0, w, h);
      const d = image.data;

      const tone = values.tone / 100;
      const wb = values.wb / 100;
      const vibrance = values.vibrance / 100;

      // Jangan meregangkan foto yang rentang tonalnya terlalu sempit:
      // bisa jadi memang berupa latar polos atau desain.
      const stretch = high - low >= 45;

      const gain = gains.map(v => 1 + (v - 1) * wb);
      const stride = w * 4;

      for (let y = 0; y < h; y++) {
        const end = (y + 1) * stride;

        for (let i = y * stride; i < end; i += 4) {
          if (!d[i + 3]) continue;

          let r = d[i] * gain[0];
          let g = d[i + 1] * gain[1];
          let b = d[i + 2] * gain[2];

          if (stretch && tone) {
            const l = .2126 * r + .7152 * g + .0722 * b;
            const target = limit((l - low) * 255 / (high - low));
            const delta = (target - l) * tone;

            r += delta;
            g += delta;
            b += delta;
          }

          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const saturation = max > 0 ? (max - min) / max : 0;
          const l = .2126 * r + .7152 * g + .0722 * b;

          // Warna yang sudah jenuh diberi penguatan lebih sedikit.
          const boost = vibrance * (1 - saturation) * .85;

          d[i]     = limit(r + (r - l) * boost);
          d[i + 1] = limit(g + (g - l) * boost);
          d[i + 2] = limit(b + (b - l) * boost);
        }

        if (y % 128 === 0) await yieldUI();
      }

      ctx.putImageData(image, 0, 0);

      if (values.detail || values.denoise) {
        blurred = canvas(w, h);
        const bx = blurred.getContext('2d', {willReadFrequently: true});

        const radius = Math.max(.7, Math.min(2, Math.max(w, h) / 2200));
        bx.filter = `blur(${radius}px)`;
        bx.drawImage(out, 0, 0);
        bx.filter = 'none';

        const soft = bx.getImageData(0, 0, w, h).data;
        const sharp = values.detail / 100 * 1.2;
        const noise = values.denoise / 100;

        for (let y = 0; y < h; y++) {
          const end = (y + 1) * stride;

          for (let i = y * stride; i < end; i += 4) {
            // Hindari halo warna di pinggir objek transparan.
            if (d[i + 3] < 250 || soft[i + 3] < 250) continue;

            const difference = Math.max(
              Math.abs(d[i] - soft[i]),
              Math.abs(d[i + 1] - soft[i + 1]),
              Math.abs(d[i + 2] - soft[i + 2])
            );

            // Penghalusan lebih kuat pada area datar,
            // lebih lemah pada tepi yang kontras.
            const smoothing = noise * Math.max(0, 1 - difference / 24);

            for (let ch = 0; ch < 3; ch++) {
              const delta = d[i + ch] - soft[i + ch];
              const detail = Math.abs(delta) > 2
                ? Math.max(-24, Math.min(24, delta * sharp))
                : 0;

              d[i + ch] = limit(
                d[i + ch] - delta * smoothing
                + detail * (1 - smoothing)
              );
            }
          }

          if (y % 128 === 0) await yieldUI();
        }

        ctx.putImageData(image, 0, 0);
      }

      // Jangan menimpa foto jika sumber berubah saat pemrosesan.
      if (S.mode !== 'photo' || S.src !== source) {
        throw new Error('Foto sumber berubah. Silakan ulangi.');
      }

      pushHistory();
      S.src = out;
      out = null;

      render();
      toast('Foto Pro diterapkan. Gunakan Undo untuk membatalkan.');
    } catch (err) {
      console.error(err);
      toast('Foto Pro gagal: ' + (err.message || err));
    } finally {
      if (blurred) blurred.width = blurred.height = 1;
      if (out) out.width = out.height = 1;

      working = false;
      busy(false);

      if (S.mode === 'photo' && S.tool === 'fotopro') renderPanel();
    }
  }

  window.FOTOPRO = {
    set(key, value) {
      if (!Object.hasOwn(settings, key) || working) return;
      settings[key] = +value;

      const label = document.getElementById('fp_' + key);
      if (label) label.textContent = value;
    },

    reset() {
      if (working) return;
      settings = defaults();
      renderPanel();
    },

    preset(name) {
      if (working || !presets[name]) return;
      settings = {...presets[name]};
      processPhoto({...settings});
    },

    apply() {
      processPhoto({...settings});
    }
  };

  TOOLS.photo.splice(1, 0, ['fotopro', '✨', 'Foto Pro']);

  const previousPanel = renderPanel;
  renderPanel = () => {
    if (S.mode !== 'photo' || S.tool !== 'fotopro') {
      return previousPanel();
    }

    $('#panel').innerHTML = panel();
    $('#timeline').style.display = 'none';
  };

  if (S.mode === 'photo') renderTools();
})();
