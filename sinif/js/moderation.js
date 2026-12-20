// Uygunsuz fotoğraf kontrolü: tamamen telefonda/bilgisayarda çalışır, fotoğraf hiçbir yere gönderilmeden incelenir.
// Model: NSFWJS MobileNetV2 (MIT). Çıplaklık ve müstehcen içeriği yakalar; şiddet vb. içerikleri her zaman yakalayamaz.
const CLASSES = ["Drawing", "Hentai", "Neutral", "Porn", "Sexy"];
let modelPromise = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    if (window.tf) return res();
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = () => rej(new Error("Kontrol aracı yüklenemedi"));
    document.head.append(s);
  });
}

async function getModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      await loadScript(new URL("../vendor/tf.min.js", import.meta.url).href);
      await window.tf.ready();
      // Model ağırlıkları base64 JSON olarak saklanır (her sunucuda sorunsuz açılsın diye)
      const base = new URL("../model/", import.meta.url).href;
      const mj = await (await fetch(base + "model.json")).json();
      const wj = await (await fetch(base + "weights.json")).json();
      const bin = Uint8Array.from(atob(wj.data), (c) => c.charCodeAt(0));
      return window.tf.loadLayersModel(window.tf.io.fromMemory({
        modelTopology: mj.modelTopology, weightSpecs: mj.weightsManifest[0].weights, weightData: bin.buffer, format: mj.format,
      }));
    })().catch((e) => { modelPromise = null; throw e; });
  }
  return modelPromise;
}

// Kare kırpılmış, küçültülmüş fotoğraf (canvas) hazırlar
export async function prepareSquare(file, size = 512) {
  if (!file.type.startsWith("image/")) throw new Error("Lütfen bir fotoğraf seçin.");
  if (file.size > 15 * 1024 * 1024) throw new Error("Fotoğraf çok büyük (en fazla 15 MB).");
  let img;
  try { img = await createImageBitmap(file); } catch { throw new Error("Bu fotoğraf açılamadı. JPG veya PNG bir fotoğraf deneyin."); }
  const side = Math.min(img.width, img.height);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  c.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  return c;
}

// { ok, reason, scores } döner. Kontrol yapılamazsa güvenli tarafta kalır ve fotoğrafı reddeder.
export async function checkImage(canvas) {
  let model;
  try { model = await getModel(); } catch { return { ok: false, reason: "Fotoğraf kontrol edilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin." }; }
  const tf = window.tf;
  const probs = tf.tidy(() => {
    const t = tf.browser.fromPixels(canvas).toFloat().div(255);
    return model.predict(tf.image.resizeBilinear(t, [224, 224], true).reshape([1, 224, 224, 3]));
  });
  const arr = await probs.data(); probs.dispose();
  const scores = Object.fromEntries(CLASSES.map((c, i) => [c, arr[i]]));
  const bad = scores.Porn > 0.2 || scores.Hentai > 0.25 || scores.Sexy > 0.4;
  return bad
    ? { ok: false, reason: "Bu fotoğraf uygun görünmüyor ve yüklenmedi. Lütfen çocuğunuzun yüzünün göründüğü, uygun bir fotoğraf seçin.", scores }
    : { ok: true, scores };
}
