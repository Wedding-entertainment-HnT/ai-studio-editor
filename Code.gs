/**
 * AI Studio Editor — backend Google Apps Script (opsional)
 * Created by Hizul Wahyudin
 *
 * Fungsi:
 *  - doGet()            : menyajikan index.html sebagai web app
 *  - setGeminiConfig()  : simpan API key & model Gemini di User Properties (aman, tidak tampil di browser)
 *  - aiSuggest()        : kirim frame/foto ke Gemini, terima saran nilai edit (JSON)
 *
 * Semua proses foto/video berat dijalankan di browser (client-side),
 * server hanya dipakai untuk memanggil API AI agar API key tidak bocor.
 */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('AI Studio Editor')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function setGeminiConfig(key, model) {
  const p = PropertiesService.getUserProperties();
  if (key) p.setProperty('GEMINI_KEY', String(key).replace(/[\s"'`]/g, ''));
  if (model) p.setProperty('GEMINI_MODEL', model);
  return true;
}

/**
 * CARA 1 — isi API key langsung dari editor Apps Script:
 * 1. Tempel API key di antara tanda kutip di bawah.
 * 2. Pilih fungsi "setupGeminiKey" di toolbar, klik Run (sekali saja).
 * 3. Setelah sukses, HAPUS lagi key dari kode ini agar tidak tersimpan di source.
 */
function setupGeminiKey() {
  const KEY = 'TEMPEL_API_KEY_DI_SINI';
  if (!KEY || KEY === 'TEMPEL_API_KEY_DI_SINI') throw new Error('Isi dulu variabel KEY dengan API key Gemini.');
  const clean = KEY.replace(/[\s"'`]/g, '');
  if (!/^(AIza|AQ\.)/.test(clean)) Logger.log('PERINGATAN: key biasanya diawali "AQ." (format baru) atau "AIza" (format lama). Cek lagi yang kamu salin.');
  PropertiesService.getUserProperties().deleteProperty('GEMINI_KEY'); // hapus key lama yang bisa menimpa
  PropertiesService.getScriptProperties().setProperty('GEMINI_KEY', clean);
  Logger.log('API key tersimpan di Script Properties. Sekarang hapus key dari kode, lalu jalankan testGemini.');
}

/** Tes koneksi ke Gemini dari editor (pilih "testGemini" lalu Run). */
function testGemini() {
  const cfg = getGeminiConfig_();
  const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + cfg.model + ':generateContent', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-goog-api-key': cfg.key },
    payload: JSON.stringify({ contents: [{ parts: [{ text: 'Jawab singkat: OK' }] }] })
  });
  const j = JSON.parse(res.getContentText());
  if (j.error) throw new Error('Gemini menolak: ' + j.error.message);
  Logger.log('Berhasil! Model ' + cfg.model + ' menjawab: ' + j.candidates[0].content.parts[0].text);
}

/** Diagnosa: tampilkan key mana yang terpakai (disamarkan) tanpa membuka key penuh. */
function cekGeminiKey() {
  const mask = k => k ? (k.slice(0, 6) + '...' + k.slice(-4) + ' (panjang ' + k.length + ' karakter)') : '(kosong)';
  const u = PropertiesService.getUserProperties().getProperty('GEMINI_KEY');
  const s = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  Logger.log('User Properties  : ' + mask(u));
  Logger.log('Script Properties: ' + mask(s));
  Logger.log('Yang DIPAKAI     : ' + (u ? 'User Properties' : 'Script Properties'));
  Logger.log('Key Gemini diawali "AQ." (format baru AI Studio) atau "AIza" (format lama).');
}

/** Hapus semua key tersimpan, lalu isi ulang dengan setupGeminiKey. */
function resetGeminiKey() {
  PropertiesService.getUserProperties().deleteProperty('GEMINI_KEY');
  PropertiesService.getScriptProperties().deleteProperty('GEMINI_KEY');
  Logger.log('Semua key dihapus. Isi ulang dengan setupGeminiKey.');
}

/** Ambil key: User Properties (diisi dari aplikasi) → Script Properties (diisi dari editor/Project Settings). */
function getGeminiConfig_() {
  const u = PropertiesService.getUserProperties(), s = PropertiesService.getScriptProperties();
  const key = u.getProperty('GEMINI_KEY') || s.getProperty('GEMINI_KEY');
  if (!key) throw new Error('API key Gemini belum diisi. Jalankan setupGeminiKey di editor, atau isi lewat aplikasi: AI Tools > Pengaturan API Key.');
  return { key: key, model: u.getProperty('GEMINI_MODEL') || s.getProperty('GEMINI_MODEL') || 'gemini-3.5-flash-lite' };
}

function aiSuggest(b64, prompt) {
  if (!b64) throw new Error('aiSuggest dipanggil dari aplikasi web, bukan dari editor. Untuk tes dari editor jalankan testGemini.');
  const cfg = getGeminiConfig_();
  const key = cfg.key, model = cfg.model;
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';

  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': key },
    muteHttpExceptions: true,
    payload: JSON.stringify(geminiBody_(b64, prompt))
  });

  const j = JSON.parse(res.getContentText());
  if (j.error) throw new Error(j.error.message);
  return j.candidates[0].content.parts[0].text;
}

function geminiBody_(b64, prompt) {
  return {
    contents: [{ parts: [
      { text: prompt },
      { inline_data: { mime_type: 'image/jpeg', data: b64 } }
    ]}],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.4 }
  };
}

function geminiRaw(model, bodyJson) {
  const cfg = getGeminiConfig_();
  const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-goog-api-key': cfg.key }, payload: bodyJson
  });
  return res.getContentText();
}

function geminiInteractions(bodyJson, rev) {
  const cfg = getGeminiConfig_();
  const headers = { 'x-goog-api-key': cfg.key };
  if (rev) headers['Api-Revision'] = rev;
  const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: headers, payload: bodyJson
  });
  return res.getContentText();
}
