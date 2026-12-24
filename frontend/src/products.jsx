import React, { useState, useEffect, useMemo } from "react";
import { DEFAULT_CATALOG } from "./device-catalog.js";
import { suggestCompatible, typeOf, ACCESSORY_CATEGORIES, PART_CATEGORIES } from "./compatibility.js";
import { ScanButton } from "./barcode-scanner.jsx";

// Products: built for adding THOUSANDS of accessories fast.
//  • Quick add: photo + category + "fits" (tap a whole series) + price → one
//    listing per model is created automatically, with a ready-made description.
//  • Bulk import: paste rows straight from Excel / Google Sheets.
//  • List: search, edit price/stock inline, bulk price change / hide / remove.
const ink = "var(--mr-bg)", panel = "var(--mr-surface)", panel2 = "var(--mr-surface-2)", paper = "var(--mr-text)", muted = "var(--mr-muted)", brass = "var(--mr-brand)", red = "var(--mr-bad)", green = "var(--mr-ok)", line = "var(--mr-line)";
export const CATEGORIES = [...ACCESSORY_CATEGORIES, ...PART_CATEGORIES];
const MARKUP = { "Cases & covers": 3, "Screen protectors": 4, "Chargers & cables": 2.5, "DIY repair kits": 1.8, "Audio": 2, "Power banks": 2, "Watch bands": 3, "Other": 2.5,
  "Screens & displays": 1.6, "Batteries": 1.8, "Back glass & housings": 1.8, "Charging ports & flex": 2, "Cameras & lenses": 1.8, "Other parts": 1.8 };
const input = { padding: "11px 12px", borderRadius: 10, border: `1px solid ${line}`, background: panel2, color: paper, fontSize: 15, boxSizing: "border-box", fontFamily: "inherit", width: "100%" };
const btn = (bg, fg = "#fff", extra = {}) => ({ padding: "11px 16px", borderRadius: 10, border: bg === "transparent" ? `1px solid ${line}` : "none", background: bg, color: fg, fontSize: 14.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", ...extra });
// First letter capitalised ("clear case" -> "Clear case"), but brand styles like
// iPhone / iPad / iMac are left exactly as typed.
export const capFirst = (t) => { const s = String(t || "").trim(); return !s || /^i[A-Z]/.test(s) ? s : s[0].toUpperCase() + s.slice(1); };
const genId = () => "ACC-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
const money = (n) => "$" + Number(n || 0).toFixed(2);

// Price ending in .95, from cost × markup.
export function autoPrice(cost, category) {
  const c = Number(cost); if (!c) return "";
  return (Math.max(1, Math.ceil(c * (MARKUP[category] || 2.5))) - 0.05).toFixed(2);
}
// Neutral, always-true descriptions (staff can edit). Never claims specs we can't verify.
export function autoDescription(category, fits) {
  const f = fits && fits.length ? fits.join(", ") : "a range of devices";
  switch (category) {
    case "Cases & covers": return `Case designed for ${f}, with cut-outs for buttons, ports and cameras.`;
    case "Screen protectors": return `Screen protector for ${f}. Helps protect your display from scratches and everyday knocks.`;
    case "DIY repair kits": return `DIY repair kit for ${f}. Watch our repair tutorials first, or let us fit it for you in store.`;
    case "Watch bands": return `Replacement band for ${f}.`;
    case "Screens & displays": case "Batteries": case "Back glass & housings": case "Charging ports & flex": case "Cameras & lenses": case "Other parts":
      return `Replacement ${category.toLowerCase().replace(/ & .*/, "").replace(/s$/, "")} for ${f}. Parts are model-specific, so check your exact model before ordering — or let us fit it in store with a 90-day warranty.`;
    default: return `Compatible with ${f}.`;
  }
}
// "iPhone 16 Pro" -> "iPhone 16 series" etc, for one-tap series selection.
export function seriesOf(model) {
  let m;
  if ((m = /^iPhone (\d+)/.exec(model))) return `iPhone ${m[1]} series`;
  if ((m = /^Galaxy S(\d+)/.exec(model))) return `Galaxy S${m[1]} series`;
  if ((m = /^Galaxy Z (Fold|Flip)/.exec(model))) return `Galaxy Z ${m[1]}`;
  if (/^Galaxy A/.test(model)) return "Galaxy A series";
  if ((m = /^Pixel (\d+)/.exec(model))) return `Pixel ${m[1]} series`;
  if (/^iPad/.test(model)) return "iPad";
  if (/Watch/.test(model)) return "Watch";
  return null;
}
// Paste from Excel/Sheets (tabs) or a CSV file (commas, quotes).
export function parseRows(text) {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], errors: ["Paste a header row plus at least one product row."] };
  const sep = lines[0].includes("\t") ? "\t" : ",";
  const split = (l) => { if (sep === "\t") return l.split("\t"); const out = []; let cur = "", q = false;
    for (let i = 0; i < l.length; i++) { const ch = l[i]; if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; }
    out.push(cur); return out; };
  const head = split(lines[0]).map((h) => h.trim().toLowerCase());
  const col = (names) => head.findIndex((h) => names.includes(h));
  const ix = { name: col(["name", "product", "title"]), category: col(["category", "type"]), price: col(["price", "sell price", "sellprice"]), cost: col(["cost", "cost price"]),
    stock: col(["stock", "qty", "quantity"]), fits: col(["fits", "compatible", "compatible with", "models"]), photo: col(["photo", "image", "image url", "photo url"]),
    description: col(["description", "desc"]), compare: col(["compare_at", "compare at", "was", "rrp"]) };
  if (ix.name < 0) return { rows: [], errors: ['Header row needs a "name" column.'] };
  const rows = [], errors = [];
  lines.slice(1).forEach((l, n) => {
    const c = split(l).map((x) => (x || "").trim()); const get = (k) => (ix[k] >= 0 ? c[ix[k]] || "" : "");
    const name = get("name"); if (!name) return;
    let category = CATEGORIES.find((k) => k.toLowerCase() === get("category").toLowerCase()) || (get("category") ? get("category") : "Other");
    const cost = parseFloat(get("cost").replace(/[$,]/g, "")) || 0;
    let price = parseFloat(get("price").replace(/[$,]/g, "")) || parseFloat(autoPrice(cost, category)) || 0;
    if (!price) { errors.push(`Row ${n + 2} (${name}): needs a price or a cost.`); return; }
    const fits = get("fits") ? get("fits").split(/[;|]/).map((s) => s.trim()).filter(Boolean) : [];
    rows.push({ id: genId(), name: capFirst(name), category, sellPrice: price, cost, qtyOnHand: parseInt(get("stock"), 10) || 0, compatibleWith: fits.join(", "),
      imageUrl: get("photo"), description: get("description") || autoDescription(category, fits), compareAtPrice: parseFloat(get("compare").replace(/[$,]/g, "")) || undefined,
      showOnline: true, createdAt: new Date().toISOString() });
  });
  return { rows, errors };
}
const TEMPLATE = "name,category,price,cost,stock,fits,photo,description,compare_at\nClear MagSafe case,Cases & covers,29.95,7,20,iPhone 16;iPhone 16 Pro,,,39.95\nTempered glass,Screen protectors,,2.5,50,Galaxy S25 Ultra,,,\n";

// Shrink a photo in the browser before upload (fast pages, small storage).
// Upload a photo (resized first). Returns a public URL, or a data URL in preview mode.
async function uploadPhoto(file) {
  const dataUrl = await resizeToDataUrl(file);
  if (!window.SHOP_API_BASE_URL || !window.shopAuth) return dataUrl;
  const res = await fetch(`${window.SHOP_API_BASE_URL}/product-images`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${window.shopAuth.authToken()}` }, body: JSON.stringify({ dataUrl }) });
  const body = await res.json(); if (!res.ok) throw new Error(body.error || "Upload failed");
  return body.url;
}
async function resizeToDataUrl(file, max = 900) {
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = URL.createObjectURL(file); });
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL("image/jpeg", 0.82);
}

export default function Products() {
  const [items, setItems] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState({ text: "", ok: true });
  const [tab, setTab] = useState("add");
  const flash = (text, ok = true) => setMsg({ text, ok });
  useEffect(() => { (async () => {
    try { const r = window.storage && await window.storage.get("accessories", true); setItems(r ? JSON.parse(r.value) : []); } catch (e) { setItems([]); }
  })(); }, []);
  async function persist(next, note) {
    try { await window.storage.set("accessories", JSON.stringify(next), true); setItems(next); setDirty(false); if (note) flash(note); return true; }
    catch (e) { flash("Couldn't save — check your connection and try again.", false); return false; }
  }
  if (items === null) return <Shell><div style={{ color: muted }}>Loading products…</div></Shell>;
  const live = items.filter((i) => !i.archived);
  return (
    <Shell>
      <div style={{ color: muted, fontSize: 14.5, marginBottom: 14 }}>{live.length} products · {live.filter((i) => i.showOnline !== false && i.qtyOnHand > 0).length} live in the online shop</div>
      {msg.text && <div role="status" style={{ padding: "11px 14px", borderRadius: 10, marginBottom: 14, fontSize: 14.5, background: msg.ok ? "#EEF5EC" : "#FBF1EF", color: msg.ok ? green : red, border: `1px solid ${msg.ok ? green : red}` }}>{msg.text}</div>}
      <div role="tablist" style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {[["add", "➕ Quick add"], ["photos", "📸 From photos"], ["bulk", "📋 Bulk import"], ["list", `📦 All products (${live.length})`]].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} style={btn(tab === k ? brass : "transparent", tab === k ? "#fff" : paper)}>{l}</button>
        ))}
      </div>
      {tab === "add" && <QuickAdd onSave={(rows) => persist([...rows, ...items], `${rows.length} product${rows.length === 1 ? "" : "s"} added and live in the online shop.`)} />}
      {tab === "photos" && <FromPhotos onSave={(rows) => persist([...rows, ...items], `${rows.length} product${rows.length === 1 ? "" : "s"} added from photos.`)} />}
      {tab === "bulk" && <BulkImport onSave={(rows) => persist([...rows, ...items], `${rows.length} products imported.`)} />}
      {tab === "list" && <ProductList items={items} setItems={(n) => { setItems(n); setDirty(true); }} dirty={dirty} onSave={() => persist(items, "Changes saved.")} onSaveNow={(next, note) => persist(next, note)} />}
    </Shell>
  );
}

function QuickAdd({ onSave }) {
  const [photo, setPhoto] = useState(""); const [uploading, setUploading] = useState(false); const [err, setErr] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]); const [name, setName] = useState("");
  const [fits, setFits] = useState([]); const [find, setFind] = useState(""); const [perModel, setPerModel] = useState(true);
  const [cost, setCost] = useState(""); const [price, setPrice] = useState(""); const [compare, setCompare] = useState(""); const [stock, setStock] = useState("10");
  const [desc, setDesc] = useState(""); const [descEdited, setDescEdited] = useState(false);
  const [barcode, setBarcode] = useState("");
  const [lookingUp, setLookingUp] = useState(false); const [lookMsg, setLookMsg] = useState("");
  const models = useMemo(() => DEFAULT_CATALOG.slice().sort((a, b) => String(b.release).localeCompare(String(a.release))).map((d) => d.model), []);
  const series = useMemo(() => { const m = {}; models.forEach((x) => { const s = seriesOf(x); if (s) (m[s] = m[s] || []).push(x); }); return m; }, [models]);
  useEffect(() => { if (!descEdited) setDesc(autoDescription(category, perModel ? ["{model}"] : fits)); }, [category, fits, perModel, descEdited]);
  const q = find.trim().toLowerCase();
  const seriesHits = Object.keys(series).filter((s) => !q || s.toLowerCase().includes(q)).slice(0, q ? 12 : 10);
  const modelHits = q ? models.filter((m) => m.toLowerCase().includes(q)).slice(0, 16) : [];
  const toggle = (m) => setFits((f) => (f.includes(m) ? f.filter((x) => x !== m) : [...f, m]));
  const suggestions = useMemo(() => suggestCompatible(category, fits, DEFAULT_CATALOG), [category, fits]);
  const byLevel = (l) => suggestions.filter((x) => x.level === l);
  const addMany = (list) => setFits((f) => [...new Set([...f, ...list.map((x) => x.model)])]);
  const ICON = { same: "✅", likely: "🟡", check: "⚠️" };
  const addSeries = (s) => setFits((f) => [...new Set([...f, ...series[s]])]);

  // Barcode -> accessory name (first time only). Phones are IMEI-based and never looked up here.
  async function lookupBarcode(code) {
    const c = String(code || "").replace(/[^0-9]/g, "");
    setLookMsg("");
    if (c.length < 8) return;
    if (!window.SHOP_API_BASE_URL || !window.shopAuth) { setLookMsg("Lookup works once the shop is online."); return; }
    setLookingUp(true);
    try {
      const res = await fetch(`${window.SHOP_API_BASE_URL}/barcode-lookup?code=${encodeURIComponent(c)}`, { headers: { Authorization: `Bearer ${window.shopAuth.authToken()}` } });
      const b = await res.json();
      if (b && b.found) {
        if (!name.trim() && b.title) setName(b.title);
        if (b.category && CATEGORIES.includes(b.category)) setCategory(b.category);
        if (!photo && b.image) setPhoto(b.image);
        setLookMsg(`Found: ${b.title}. Check it, change anything, add the price.`);
      } else {
        setLookMsg("No match online — type the name in for this one. It'll scan instantly next time.");
      }
    } catch (x) { setLookMsg("Couldn't reach the lookup — type the name in."); } finally { setLookingUp(false); }
  }

  async function onPhoto(e) {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    setErr(""); setUploading(true);
    try {
      const dataUrl = await resizeToDataUrl(file);
      if (!window.SHOP_API_BASE_URL || !window.shopAuth) { setPhoto(dataUrl); return; } // preview mode
      const res = await fetch(`${window.SHOP_API_BASE_URL}/product-images`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${window.shopAuth.authToken()}` }, body: JSON.stringify({ dataUrl }) });
      const body = await res.json(); if (!res.ok) throw new Error(body.error || "Upload failed");
      setPhoto(body.url);
    } catch (x) { setErr(x.message || "Couldn't upload that photo."); } finally { setUploading(false); }
  }
  function save() {
    if (!name.trim()) return setErr("Give the product a name.");
    const p = parseFloat(price) || parseFloat(autoPrice(cost, category)); if (!p) return setErr("Enter a price (or a cost to auto-price).");
    if (barcode.trim() && perModel && fits.length > 1) return setErr("One barcode belongs to one product. Untick 'separate listing for each model', or leave the barcode empty.");
    const base = { category, sellPrice: p, cost: parseFloat(cost) || 0, qtyOnHand: parseInt(stock, 10) || 0, imageUrl: photo, ...(barcode.trim() ? { barcode: barcode.trim() } : {}), compareAtPrice: parseFloat(compare) || undefined, showOnline: true, createdAt: new Date().toISOString() };
    const rows = perModel && fits.length
      ? fits.map((m) => ({ ...base, id: genId(), name: `${capFirst(name)} — ${m}`, compatibleWith: m, description: desc.split("{model}").join(m) }))
      : [{ ...base, id: genId(), name: capFirst(name), compatibleWith: fits.join(", "), description: desc.split("{model}").join(fits.join(", ") || "a range of devices") }];
    onSave(rows); setName(""); setFits([]); setPhoto(""); setCompare(""); setBarcode(""); setDescEdited(false); setErr("");
  }
  const suggested = autoPrice(cost, category);
  return (
    <Card>
      <div style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: 14, alignItems: "start", marginBottom: 12 }}>
        <label style={{ width: 120, height: 120, borderRadius: 12, border: `1.5px dashed ${line}`, background: panel2, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", overflow: "hidden", textAlign: "center", fontSize: 13, color: muted }}>
          {photo ? <img src={photo} alt="Product" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : uploading ? "Uploading…" : <span>📷<br />Add photo</span>}
          <input type="file" accept="image/*" onChange={onPhoto} style={{ display: "none" }} aria-label="Product photo" />
        </label>
        <div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" style={{ ...input, marginBottom: 8 }}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Product name, e.g. Clear MagSafe case" aria-label="Product name" style={input} />
          <input value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="Barcode (optional, scan the pack)" aria-label="Barcode" style={{ ...input, marginTop: 8 }} />
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <ScanButton onScan={(c) => { setBarcode(c); lookupBarcode(c); }} title="Scan the product barcode" />
            <button type="button" onClick={() => lookupBarcode(barcode)} disabled={lookingUp || barcode.replace(/[^0-9]/g, "").length < 8}
              style={btn("transparent", brass, { padding: "9px 14px", fontSize: 13, whiteSpace: "nowrap", opacity: lookingUp || barcode.replace(/[^0-9]/g, "").length < 8 ? 0.5 : 1 })}>
              {lookingUp ? "Looking…" : "Fill name from barcode"}
            </button>
          </div>
          {lookMsg && <div style={{ fontSize: 12.5, color: muted, marginTop: 6 }}>{lookMsg}</div>}
        </div>
      </div>
      <input value={photo.startsWith("data:") ? "" : photo} onChange={(e) => setPhoto(e.target.value.trim())} placeholder="…or paste a photo link" aria-label="Photo link" style={{ ...input, marginBottom: 14, fontSize: 13.5 }} />

      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Fits ({fits.length} selected)</div>
      <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a series or model, e.g. iPhone 16, S25, Pixel" aria-label="Find models" style={{ ...input, marginBottom: 8 }} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
        {seriesHits.map((s) => <button key={s} type="button" onClick={() => addSeries(s)} style={btn("transparent", brass, { padding: "7px 11px", fontSize: 13 })}>+ {s} ({series[s].length})</button>)}
        {modelHits.map((m) => <button key={m} type="button" aria-pressed={fits.includes(m)} onClick={() => toggle(m)} style={btn(fits.includes(m) ? "rgba(33,80,200,0.10)" : "transparent", fits.includes(m) ? brass : paper, { padding: "7px 11px", fontSize: 13 })}>{fits.includes(m) ? "✓ " : ""}{m}</button>)}
      </div>
      {fits.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
        {fits.map((m) => <span key={m} style={{ background: "rgba(33,80,200,0.10)", color: brass, borderRadius: 999, padding: "5px 10px", fontSize: 13, fontWeight: 600 }}>{m} <button type="button" aria-label={`Remove ${m}`} onClick={() => toggle(m)} style={{ border: "none", background: "none", color: brass, cursor: "pointer", fontWeight: 800 }}>×</button></span>)}
        <button type="button" onClick={() => setFits([])} style={{ border: "none", background: "none", color: muted, cursor: "pointer", fontSize: 13 }}>clear all</button>
      </div>}
      {suggestions.length > 0 && (
        <div style={{ border: `1px solid ${line}`, borderRadius: 12, padding: 12, marginBottom: 12, background: "#FAFBFD" }}>
          <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 4 }}>🔎 Compatibility check — this may also fit:</div>
          <div style={{ fontSize: 12.5, color: muted, marginBottom: 8 }}>✅ same fit (widely agreed) · 🟡 likely (confirm on the packaging) · ⚠️ check first (brand-dependent — try it on the phone)</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            {byLevel("same").length > 0 && <button type="button" onClick={() => addMany(byLevel("same"))} style={btn(green, "#fff", { padding: "7px 11px", fontSize: 13 })}>+ Add {byLevel("same").length} same-fit model{byLevel("same").length === 1 ? "" : "s"}</button>}
            {byLevel("likely").length > 0 && <button type="button" onClick={() => addMany(byLevel("likely"))} style={btn("transparent", paper, { padding: "7px 11px", fontSize: 13 })}>+ Add all {byLevel("likely").length} likely</button>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 220, overflowY: "auto" }}>
            {suggestions.slice(0, 40).map((x) => (
              <button key={x.model} type="button" onClick={() => toggle(x.model)} title={x.note}
                style={{ textAlign: "left", border: "none", background: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 13.5, color: paper, padding: "3px 0" }}>
                {ICON[x.level]} <strong>+ {x.model}</strong> <span style={{ color: muted }}>— {x.note}</span>
              </button>
            ))}
            {suggestions.length > 40 && <div style={{ fontSize: 12.5, color: muted }}>…and {suggestions.length - 40} more (use the buttons above)</div>}
          </div>
        </div>
      )}
      {typeOf(category) === "part" && fits.length > 0 && (
        <div style={{ fontSize: 13, color: red, background: "#FBF1EF", borderRadius: 10, padding: "9px 11px", marginBottom: 12 }}>
          Repair parts are model-specific. Only add another model if the part number matches — a wrong-fit part means a return.
        </div>
      )}
      {fits.length > 1 && <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, marginBottom: 12 }}>
        <input type="checkbox" checked={perModel} onChange={(e) => setPerModel(e.target.checked)} /> Create a separate listing for each model ({fits.length} listings) — best for shoppers searching their exact phone
      </label>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8, marginBottom: 6 }}>
        <label style={{ fontSize: 13, color: muted }}>Cost (each)<input value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" placeholder="e.g. 6" style={input} /></label>
        <label style={{ fontSize: 13, color: muted }}>Price<input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder={suggested || "e.g. 29.95"} style={input} /></label>
        <label style={{ fontSize: 13, color: muted }}>Was (optional)<input value={compare} onChange={(e) => setCompare(e.target.value)} inputMode="decimal" placeholder="shows a sale" style={input} /></label>
        <label style={{ fontSize: 13, color: muted }}>Stock each<input value={stock} onChange={(e) => setStock(e.target.value)} inputMode="numeric" style={input} /></label>
      </div>
      {suggested && !price && <div style={{ fontSize: 13, color: muted, marginBottom: 10 }}>Auto price from cost: <strong style={{ color: paper }}>{money(suggested)}</strong> ({MARKUP[category]}× markup) — <button type="button" onClick={() => setPrice(suggested)} style={{ border: "none", background: "none", color: brass, cursor: "pointer", fontWeight: 700 }}>use it</button></div>}
      <label style={{ fontSize: 13, color: muted, display: "block", marginBottom: 12 }}>Description (auto-written — edit if you like{perModel && fits.length > 1 ? "; {model} becomes each phone's name" : ""})
        <textarea value={desc} onChange={(e) => { setDesc(e.target.value); setDescEdited(true); }} rows={2} style={{ ...input, resize: "vertical" }} />
      </label>
      {err && <div style={{ color: red, fontSize: 14, marginBottom: 10 }}>{err}</div>}
      <button onClick={save} disabled={uploading} style={btn(brass, "#fff", { width: "100%", padding: 14, fontSize: 16 })}>
        {perModel && fits.length > 1 ? `Add ${fits.length} listings` : "Add product"}
      </button>
    </Card>
  );
}

// ---- From photos: pick many photos, each becomes a draft listing ----
// The photo is centred on a white square (same look for every product). With
// "Clean background", the plain light surface around the item (paper, table)
// is turned white too: a flood fill from the edges, so the item itself is kept.
// AI reads the pack and drafts name, category and models; staff check, price, add.
function loadImage(file) {
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("Not a photo we can read")); i.src = URL.createObjectURL(file); });
}
export function whitenEdges(data, w, h, tol = 60, transparent = false) {
  // data: RGBA Uint8ClampedArray. Background colour = average of the border pixels.
  let r = 0, g = 0, b = 0, n = 0;
  const add = (i) => { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; };
  for (let x = 0; x < w; x++) { add(x * 4); add(((h - 1) * w + x) * 4); }
  for (let y = 0; y < h; y++) { add(y * w * 4); add((y * w + w - 1) * 4); }
  r /= n; g /= n; b /= n;
  if (r + g + b < 3 * 150) return 0; // dark or busy background: leave the photo alone
  const seen = new Uint8Array(w * h); const stack = [];
  const near = (p) => { const i = p * 4; return Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < tol; };
  for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
  let changed = 0;
  while (stack.length) {
    const p = stack.pop(); if (seen[p]) continue; seen[p] = 1; if (!near(p)) continue;
    const i = p * 4; data[i] = data[i + 1] = data[i + 2] = 255; if (transparent) data[i + 3] = 0; changed++;
    const x = p % w, y = (p - x) / w;
    if (x > 0) stack.push(p - 1); if (x < w - 1) stack.push(p + 1); if (y > 0) stack.push(p - w); if (y < h - 1) stack.push(p + w);
  }
  return changed;
}
// Brighter, cleaner colours: stretch each channel (ignoring the darkest/lightest 1%),
// then brightness, contrast and a little extra colour. Values: bright/contrast -50..50.
export function enhancePixels(data, { auto = true, bright = 0, contrast = 0, vivid = 0 } = {}) {
  // One stretch for all three channels (keeps true colours, no colour cast), and a
  // gentle one: the dark point moves at most to 40 and the light point to 200.
  const lo = [0, 0, 0], hi = [255, 255, 255];
  if (auto) {
    const hist = new Uint32Array(256); for (let i = 0; i < data.length; i += 4) { hist[data[i]]++; hist[data[i + 1]]++; hist[data[i + 2]]++; }
    const total = (data.length / 4) * 3;
    let acc = 0, a = 0; while (a < 255 && (acc += hist[a]) < total * 0.01) a++;
    acc = 0; let z = 255; while (z > 0 && (acc += hist[z]) < total * 0.01) z--;
    a = Math.min(a, 40); z = Math.max(z, 200);
    lo.fill(a); hi.fill(z);
  }
  const k = (259 * (contrast * 2.55 + 255)) / (255 * (259 - contrast * 2.55)), add = bright * 2.55, sat = 1 + vivid / 100;
  const lut = [0, 1, 2].map((c) => { const t = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) { const s = ((v - lo[c]) * 255) / (hi[c] - lo[c]); t[v] = k * (s - 128) + 128 + add; } return t; });
  for (let i = 0; i < data.length; i += 4) {
    let r = lut[0][data[i]], g = lut[1][data[i + 1]], b = lut[2][data[i + 2]];
    if (sat !== 1) { const l = 0.299 * r + 0.587 * g + 0.114 * b; r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; }
    data[i] = r; data[i + 1] = g; data[i + 2] = b;
  }
}
// Light sharpen (unsharp 3x3) so pack text reads better after resizing.
function sharpen(ctx, w, h, amount = 0.35) {
  const src = ctx.getImageData(0, 0, w, h), d = src.data, o = new Uint8ClampedArray(d);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4; if (d[i + 3] === 0) continue;
    for (let c = 0; c < 3; c++) {
      const blur = (d[i - 4 + c] + d[i + 4 + c] + d[i - w * 4 + c] + d[i + w * 4 + c]) / 4;
      o[i + c] = d[i + c] + (d[i + c] - blur) * amount * 2;
    }
  }
  src.data.set(o); ctx.putImageData(src, 0, 0);
}
// Bounding box of the non-transparent pixels (the product), for auto-crop.
function contentBox(data, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
export const PHOTO_DEFAULTS = { clean: true, enhance: true, bright: 0, contrast: 0, vivid: 10, shadow: true, crop: true };
async function studioShot(file, opts = {}) {
  const o = { ...PHOTO_DEFAULTS, ...opts }, size = 1000, rot = ((o.rotate || 0) % 360 + 360) % 360;
  const img = await loadImage(file);
  // 1. rotate + scale down into a working canvas
  const s0 = Math.min(1, 1400 / Math.max(img.width, img.height));
  const iw = Math.round(img.width * s0), ih = Math.round(img.height * s0), side = rot % 180 !== 0;
  const t = document.createElement("canvas"); t.width = side ? ih : iw; t.height = side ? iw : ih;
  const tc = t.getContext("2d", { willReadFrequently: true });
  tc.translate(t.width / 2, t.height / 2); tc.rotate((rot * Math.PI) / 180); tc.drawImage(img, -iw / 2, -ih / 2, iw, ih); tc.setTransform(1, 0, 0, 1, 0, 0);
  // 2. colours, 3. background, 4. sharpen
  const px = tc.getImageData(0, 0, t.width, t.height);
  if (o.enhance || o.bright || o.contrast || o.vivid) enhancePixels(px.data, { auto: o.enhance, bright: +o.bright || 0, contrast: +o.contrast || 0, vivid: +o.vivid || 0 });
  const cleaned = o.clean ? whitenEdges(px.data, t.width, t.height, 60, true) > 0 : false;
  tc.putImageData(px, 0, 0);
  if (o.enhance) sharpen(tc, t.width, t.height);
  // 5. crop to the product (only when the background was found)
  let box = { x: 0, y: 0, w: t.width, h: t.height };
  if (cleaned && o.crop) { const b = contentBox(px.data, t.width, t.height); if (b && b.w > 20 && b.h > 20) box = b; }
  // 6. compose on white, centred, with an optional soft shadow under the product
  const cv = document.createElement("canvas"); cv.width = cv.height = size; const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, size, size);
  const pad = size * (cleaned && o.crop ? 0.08 : 0.04), sc = Math.min((size - 2 * pad) / box.w, (size - 2 * pad) / box.h);
  const w = Math.round(box.w * sc), h = Math.round(box.h * sc), x = Math.round((size - w) / 2), y = Math.round((size - h) / 2);
  if (cleaned && o.shadow) { ctx.shadowColor = "rgba(0,0,0,0.18)"; ctx.shadowBlur = 28; ctx.shadowOffsetY = 14; }
  ctx.drawImage(t, box.x, box.y, box.w, box.h, x, y, w, h);
  ctx.shadowColor = "transparent";
  const small = document.createElement("canvas"); small.width = small.height = 640; small.getContext("2d").drawImage(cv, 0, 0, 640, 640);
  return { full: cv.toDataURL("image/jpeg", 0.88), small: small.toDataURL("image/jpeg", 0.8) };
}
async function uploadDataUrl(dataUrl) {
  if (!window.SHOP_API_BASE_URL || !window.shopAuth) return dataUrl;
  const res = await fetch(`${window.SHOP_API_BASE_URL}/product-images`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${window.shopAuth.authToken()}` }, body: JSON.stringify({ dataUrl }) });
  const body = await res.json(); if (!res.ok) throw new Error(body.error || "Upload failed"); return body.url;
}
async function aiDraft(small) {
  if (!window.SHOP_API_BASE_URL || !window.shopAuth) return null;
  const res = await fetch(`${window.SHOP_API_BASE_URL}/ai/product-from-photo`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${window.shopAuth.authToken()}` }, body: JSON.stringify({ image: small }) });
  const body = await res.json().catch(() => ({})); if (!res.ok) throw new Error(body.error || "AI couldn't read this one"); return body.draft;
}

function FromPhotos({ onSave }) {
  const [rows, setRows] = useState([]);
  const [useAi, setUseAi] = useState(true);
  const [fx, setFxState] = useState(() => { try { return { ...PHOTO_DEFAULTS, ...JSON.parse(localStorage.getItem("mr-photo-fx") || "{}") }; } catch (e) { return PHOTO_DEFAULTS; } });
  const setFx = (patch) => setFxState((f) => { const n = { ...f, ...patch }; try { localStorage.setItem("mr-photo-fx", JSON.stringify(n)); } catch (e) {} return n; });
  const [def, setDef] = useState({ price: "", compare: "", cost: "", stock: "1" });
  const upd = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  async function work(r, { ai = useAi, rotate = r.rotate || 0, settings = fx } = {}) {
    try {
      const shot = await studioShot(r.file, { ...settings, rotate });
      upd(r.key, { preview: shot.full, status: "uploading", rotate });
      const [url, draft] = await Promise.all([uploadDataUrl(shot.full), ai ? aiDraft(shot.small).catch((e) => ({ error: e.message })) : null]);
      const d = draft && !draft.error ? draft : null;
      upd(r.key, { imageUrl: url, status: "ready", ...(ai ? { aiError: draft && draft.error ? draft.error : "" } : {}),
        ...(d ? { name: d.colour && !d.name.toLowerCase().includes(d.colour.toLowerCase()) ? `${d.name} (${d.colour})` : d.name, category: d.category, fits: (d.fits || []).join(", "), description: d.description, unsure: d.unsure || "" } : {}) });
    } catch (e) { upd(r.key, { status: "error", aiError: e.message || "Couldn't process this photo" }); }
  }
  async function pick(files) {
    const list = [...files].filter((f) => /^image\//.test(f.type)).slice(0, 200);
    const fresh = list.map((f, i) => ({ key: `${Date.now()}-${i}-${f.name}`, file: f, fileName: f.name, status: "waiting", name: f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/^IMG\s?\d+$/i, ""), category: "Cases & covers", fits: "", description: "", unsure: "", price: "", compare: "", cost: "", stock: "" }));
    setRows((rs) => [...rs, ...fresh]);
    let next = 0; const run = async () => { while (next < fresh.length) { const r = fresh[next++]; upd(r.key, { status: "working" }); await work(r); } };
    await Promise.all([run(), run(), run()]);
  }
  // New look for photos already picked (details you typed are kept; AI isn't asked again).
  async function redoAll() {
    const list = rows.filter((r) => r.status === "ready" || r.status === "error"); let next = 0;
    list.forEach((r) => upd(r.key, { status: "working" }));
    const run = async () => { while (next < list.length) { const r = list[next++]; await work(r, { ai: false }); } };
    await Promise.all([run(), run(), run()]);
  }
  const val = (r, k) => (r[k] !== "" && r[k] != null ? r[k] : def[k]);
  const ready = rows.filter((r) => r.status === "ready" && r.name.trim() && parseFloat(val(r, "price")) > 0);
  const busy = rows.filter((r) => ["waiting", "working", "uploading"].includes(r.status)).length;
  function add() {
    const now = new Date().toISOString();
    const out = ready.map((r) => {
      const fits = r.fits.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
      const price = parseFloat(val(r, "price")), compare = parseFloat(val(r, "compare"));
      return { id: genId(), name: capFirst(r.name), category: r.category, sellPrice: price, cost: parseFloat(val(r, "cost")) || 0, qtyOnHand: parseInt(val(r, "stock"), 10) || 0,
        imageUrl: r.imageUrl, compatibleWith: fits.join(", "), description: r.description.trim() || autoDescription(r.category, fits),
        compareAtPrice: compare > price ? compare : undefined, showOnline: true, createdAt: now };
    });
    onSave(out); const done = new Set(ready.map((r) => r.key)); setRows((rs) => rs.filter((r) => !done.has(r.key)));
  }
  const small = { ...input, padding: "8px 9px", fontSize: 14 };
  return (
    <Card>
      <div style={{ fontSize: 14.5, lineHeight: 1.6, marginBottom: 10 }}>
        Pick up to 200 photos at once, one product per photo. Each photo is put on a white square; AI reads the pack and fills in the name, type and phone models. <strong>Check each one</strong>, set the price, then add.
      </div>
      <div style={{ background: panel2, borderRadius: 12, padding: 12, marginBottom: 12 }}>
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>Photo look</div>
        <div style={{ display: "flex", gap: "8px 16px", flexWrap: "wrap", fontSize: 14, marginBottom: 10 }}>
          {[["clean", "White background (shot on plain light paper or table)"], ["crop", "Auto-crop to the product"], ["shadow", "Soft shadow"], ["enhance", "Auto-enhance (brighter, sharper)"]].map(([k, l]) => (
            <label key={k} style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={!!fx[k]} onChange={(e) => setFx({ [k]: e.target.checked })} /> {l}</label>
          ))}
          <label style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} /> Fill in details with AI</label>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
          {[["bright", "Brightness"], ["contrast", "Contrast"], ["vivid", "Colour"]].map(([k, l]) => (
            <label key={k} style={{ fontSize: 12.5, color: muted }}>{l} {fx[k] > 0 ? "+" : ""}{fx[k]}
              <input type="range" min={-40} max={40} step={5} value={fx[k]} onChange={(e) => setFx({ [k]: +e.target.value })} aria-label={l} style={{ width: "100%" }} /></label>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          <button onClick={() => setFx(PHOTO_DEFAULTS)} style={btn("transparent", paper, { padding: "7px 12px", fontSize: 13 })}>Reset look</button>
          {rows.some((r) => r.status === "ready") && <button onClick={redoAll} style={btn("transparent", brass, { padding: "7px 12px", fontSize: 13 })}>Apply this look to all photos below</button>}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, marginBottom: 12 }}>
        {[["price", "Price for all ($)"], ["compare", "Was price (optional)"], ["cost", "Cost each (optional)"], ["stock", "Stock each"]].map(([k, l]) => (
          <label key={k} style={{ fontSize: 12.5, color: muted }}>{l}<input value={def[k]} onChange={(e) => setDef({ ...def, [k]: e.target.value })} inputMode="decimal" aria-label={l} style={{ ...small, marginTop: 3 }} /></label>
        ))}
      </div>
      <label style={{ ...btn(brass), display: "block", textAlign: "center", marginBottom: 12 }}>
        📸 Choose photos
        <input type="file" accept="image/*" multiple onChange={(e) => { pick(e.target.files); e.target.value = ""; }} style={{ display: "none" }} aria-label="Choose product photos" />
      </label>
      {rows.length > 0 && <div style={{ fontSize: 14, color: muted, marginBottom: 8 }}>{rows.length} photos · {busy ? `${busy} still working…` : "all done"} · {ready.length} ready to add</div>}
      {rows.map((r) => (
        <div key={r.key} data-testid="photo-row" style={{ display: "flex", gap: 10, padding: "10px 0", borderTop: `1px solid ${line}`, flexWrap: "wrap" }}>
          <div style={{ width: 84, height: 84, borderRadius: 10, background: "#fff", border: `1px solid ${line}`, overflow: "hidden", flexShrink: 0, display: "grid", placeItems: "center", fontSize: 12, color: "#667" }}>
            {r.preview ? <img src={r.preview} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : r.status === "error" ? "✕" : "…"}
          </div>
          <div style={{ flex: 1, minWidth: 220, display: "grid", gap: 6 }}>
            <input value={r.name} onChange={(e) => upd(r.key, { name: e.target.value })} placeholder={r.status === "ready" ? "Product name" : "Reading photo…"} aria-label="Product name" style={small} />
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <select value={r.category} onChange={(e) => upd(r.key, { category: e.target.value })} aria-label="Category" style={{ ...small, flex: 1, minWidth: 130 }}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
              <input value={r.fits} onChange={(e) => upd(r.key, { fits: e.target.value })} placeholder="Fits (e.g. iPhone 13, iPhone 13 Pro)" aria-label="Fits models" style={{ ...small, flex: 2, minWidth: 160 }} />
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <input value={r.price} onChange={(e) => upd(r.key, { price: e.target.value })} placeholder={def.price ? `$${def.price}` : "Price $"} inputMode="decimal" aria-label="Price" style={{ ...small, width: 90 }} />
              <input value={r.compare} onChange={(e) => upd(r.key, { compare: e.target.value })} placeholder={def.compare ? `Was $${def.compare}` : "Was $"} inputMode="decimal" aria-label="Was price" style={{ ...small, width: 90 }} />
              <input value={r.stock} onChange={(e) => upd(r.key, { stock: e.target.value })} placeholder={`Qty ${def.stock || 0}`} inputMode="numeric" aria-label="Stock" style={{ ...small, width: 80 }} />
              <button title="Rotate the photo" disabled={r.status !== "ready"} onClick={() => { upd(r.key, { status: "working" }); work(r, { ai: false, rotate: ((r.rotate || 0) + 90) % 360 }); }} style={btn("transparent", paper, { padding: "8px 10px" })}>↻</button>
              {r.preview && <a href={r.preview} download={`${(r.name || "product").replace(/[^\w-]+/g, "-").slice(0, 60)}.jpg`} title="Save this image (for eBay or Marketplace)" style={{ ...btn("transparent", paper, { padding: "8px 10px" }), textDecoration: "none" }}>⬇</a>}
              <button onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} style={btn("transparent", red, { padding: "8px 10px" })}>Remove</button>
            </div>
            {r.unsure && <div style={{ fontSize: 12.5, color: "#B45309" }}>⚠ Check: {r.unsure}</div>}
            {r.aiError && <div style={{ fontSize: 12.5, color: red }}>{r.aiError}. Type the details by hand.</div>}
          </div>
        </div>
      ))}
      {rows.length > 0 && <button disabled={!ready.length || busy > 0} onClick={add} style={btn(ready.length && !busy ? brass : "#C9CED6", "#fff", { width: "100%", padding: 14, fontSize: 16, marginTop: 10 })}>
        {busy ? "Wait for photos to finish…" : `Add ${ready.length} product${ready.length === 1 ? "" : "s"} to the shop`}
      </button>}
      {rows.length > ready.length && !busy && <div style={{ fontSize: 13, color: muted, marginTop: 6 }}>Rows without a name or price aren't added yet.</div>}
    </Card>
  );
}

function BulkImport({ onSave }) {
  const [text, setText] = useState("");
  const parsed = useMemo(() => (text.trim() ? parseRows(text) : null), [text]);
  const templateHref = "data:text/csv;charset=utf-8," + encodeURIComponent(TEMPLATE);
  return (
    <Card>
      <div style={{ fontSize: 14.5, lineHeight: 1.6, marginBottom: 10 }}>
        In Excel or Google Sheets, select your product rows <strong>including the header row</strong>, copy, and paste below. Columns: <code>name, category, price, cost, stock, fits, photo, description, compare_at</code>. Only <strong>name</strong> and a <strong>price or cost</strong> are required. Separate several models in <code>fits</code> with <code>;</code>. No description? We write one.
      </div>
      <a href={templateHref} download="recellr-products-template.csv" style={{ ...btn("transparent", brass), display: "inline-block", textDecoration: "none", marginBottom: 12 }}>⬇ Download template</a>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder="Paste rows here…" aria-label="Paste product rows" style={{ ...input, fontFamily: "ui-monospace, monospace", fontSize: 13, resize: "vertical" }} />
      {parsed && <div style={{ margin: "10px 0", fontSize: 14.5 }}>
        <strong style={{ color: parsed.rows.length ? green : red }}>{parsed.rows.length} products ready</strong>{parsed.errors.length ? <span style={{ color: red }}> · {parsed.errors.length} rows need fixing</span> : null}
        {parsed.errors.slice(0, 5).map((e) => <div key={e} style={{ color: red, fontSize: 13 }}>{e}</div>)}
        {parsed.rows.slice(0, 3).map((r) => <div key={r.id} style={{ color: muted, fontSize: 13 }}>• {r.name} — {money(r.sellPrice)}{r.compatibleWith ? ` — fits ${r.compatibleWith}` : ""}</div>)}
      </div>}
      <button disabled={!parsed || !parsed.rows.length} onClick={() => { onSave(parsed.rows); setText(""); }} style={btn(parsed && parsed.rows.length ? brass : "#C9CED6", "#fff", { width: "100%", padding: 14, fontSize: 16 })}>
        Import {parsed ? parsed.rows.length : 0} products
      </button>
    </Card>
  );
}

function ProductList({ items, setItems, dirty, onSave, onSaveNow }) {
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState(""); const [cat, setCat] = useState("All"); const [page, setPage] = useState(0); const [sel, setSel] = useState([]); const [pct, setPct] = useState("");
  const live = items.filter((i) => !i.archived);
  const shown = live.filter((i) => (cat === "All" || i.category === cat) && (!q.trim() || `${i.name} ${i.compatibleWith || ""} ${i.barcode || ""}`.toLowerCase().includes(q.trim().toLowerCase())));
  const PAGE = 50; const pageItems = shown.slice(page * PAGE, page * PAGE + PAGE);
  const upd = (id, patch) => setItems(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const bulk = (fn) => { setItems(items.map((i) => (sel.includes(i.id) ? fn(i) : i))); setSel([]); };
  return (
    <Card>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search name, model or barcode" aria-label="Search products" style={{ ...input, flex: 2, minWidth: 180 }} />
        <ScanButton onScan={(c) => { setQ(c); setPage(0); }} title="Scan to find a product" label="Find" />
        <select value={cat} onChange={(e) => { setCat(e.target.value); setPage(0); }} aria-label="Filter category" style={{ ...input, flex: 1, minWidth: 150 }}><option>All</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      {sel.length > 0 && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", background: panel2, borderRadius: 10, padding: 10, marginBottom: 10 }}>
        <strong style={{ fontSize: 14 }}>{sel.length} selected</strong>
        <input value={pct} onChange={(e) => setPct(e.target.value)} placeholder="±%" inputMode="decimal" aria-label="Price change percent" style={{ ...input, width: 80 }} />
        <button onClick={() => { const p = parseFloat(pct); if (p) bulk((i) => ({ ...i, sellPrice: Math.max(0.95, Math.round(i.sellPrice * (1 + p / 100)) - 0.05) })); }} style={btn(brass)}>Change price</button>
        {/* Clearance: the current price becomes the "Was" price, so the shop shows the sale badge and crossed-out price. */}
        <button title="Type a % (e.g. 40), then put the selected products on sale" onClick={() => { const p = Math.abs(parseFloat(pct)); if (!(p > 0 && p < 95)) { window.alert("Type how much off, e.g. 40 for 40% off."); return; }
          bulk((i) => { const was = Number(i.compareAtPrice) > Number(i.sellPrice) ? Number(i.compareAtPrice) : Number(i.sellPrice); return { ...i, compareAtPrice: was, sellPrice: Math.max(0.95, Math.round(was * (1 - p / 100)) - 0.05) }; }); }} style={btn("#B42318")}>Put on sale −{Math.abs(parseFloat(pct)) || "…"}%</button>
        <button onClick={() => bulk((i) => (Number(i.compareAtPrice) > Number(i.sellPrice) ? { ...i, sellPrice: Number(i.compareAtPrice), compareAtPrice: undefined } : i))} style={btn("transparent", paper)}>End sale</button>
        <button onClick={() => bulk((i) => ({ ...i, showOnline: false }))} style={btn("transparent", paper)}>Hide online</button>
        <button onClick={() => bulk((i) => ({ ...i, showOnline: true }))} style={btn("transparent", paper)}>Show online</button>
        <button onClick={() => { if (window.confirm(`Remove ${sel.length} products?`)) bulk((i) => ({ ...i, archived: true })); }} style={btn("transparent", red)}>Remove</button>
      </div>}
      {editing && (() => {
        const it = items.find((x) => x.id === editing);
        return it ? <ProductEditor key={it.id} item={it} onCancel={() => setEditing(null)}
          onSave={(patch) => { onSaveNow(items.map((x) => (x.id === it.id ? { ...x, ...patch, updatedAt: new Date().toISOString() } : x)), `"${patch.name}" saved.`); setEditing(null); }} /> : null;
      })()}
      <label style={{ fontSize: 13, color: muted, display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
        <input type="checkbox" checked={pageItems.length > 0 && pageItems.every((i) => sel.includes(i.id))} onChange={(e) => setSel(e.target.checked ? [...new Set([...sel, ...pageItems.map((i) => i.id)])] : sel.filter((id) => !pageItems.some((i) => i.id === id)))} /> Select all on this page · {shown.length} shown
      </label>
      {shown.length > pageItems.length && <button type="button" onClick={() => setSel(shown.map((x) => x.id))} style={{ ...btn("transparent", paper), padding: "6px 12px", fontSize: 13, marginBottom: 8 }}>Select all {shown.length} shown</button>}
      {pageItems.map((i) => (
        <div key={i.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "9px 0", borderTop: `1px solid ${line}`, flexWrap: "wrap" }}>
          <input type="checkbox" checked={sel.includes(i.id)} onChange={() => setSel(sel.includes(i.id) ? sel.filter((x) => x !== i.id) : [...sel, i.id])} aria-label={`Select ${i.name}`} />
          <div style={{ width: 44, height: 44, borderRadius: 8, background: panel2, overflow: "hidden", flexShrink: 0 }}>{i.imageUrl ? <img src={i.imageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}</div>
          <div style={{ flex: 1, minWidth: 150 }}>
            <div style={{ fontSize: 14.5, fontWeight: 600 }}>{i.name}{i.showOnline === false ? <span style={{ color: muted, fontWeight: 400 }}> · hidden</span> : null}</div>
            <div style={{ fontSize: 12.5, color: muted }}>{i.category}{i.compatibleWith ? ` · ${i.compatibleWith}` : ""}</div>
          </div>
          <label style={{ fontSize: 12, color: muted }}>$<input value={i.sellPrice} onChange={(e) => upd(i.id, { sellPrice: parseFloat(e.target.value) || 0 })} inputMode="decimal" aria-label={`Price of ${i.name}`} style={{ ...input, width: 80, padding: "7px 8px", fontSize: 14 }} /></label>
          <label style={{ fontSize: 12, color: muted }}>Stock<input value={i.qtyOnHand} onChange={(e) => upd(i.id, { qtyOnHand: parseInt(e.target.value, 10) || 0 })} inputMode="numeric" aria-label={`Stock of ${i.name}`} style={{ ...input, width: 64, padding: "7px 8px", fontSize: 14 }} /></label>
          <button onClick={() => setEditing(i.id)} style={btn("transparent", brass, { padding: "7px 12px", fontSize: 13 })}>Edit</button>
        </div>
      ))}
      {shown.length > PAGE && <div style={{ display: "flex", gap: 8, justifyContent: "center", margin: "12px 0" }}>
        <button disabled={page === 0} onClick={() => setPage(page - 1)} style={btn("transparent", paper)}>← Prev</button>
        <span style={{ alignSelf: "center", fontSize: 14 }}>Page {page + 1} of {Math.ceil(shown.length / PAGE)}</span>
        <button disabled={(page + 1) * PAGE >= shown.length} onClick={() => setPage(page + 1)} style={btn("transparent", paper)}>Next →</button>
      </div>}
      <button disabled={!dirty} onClick={onSave} style={btn(dirty ? brass : "#C9CED6", "#fff", { width: "100%", padding: 14, fontSize: 16, marginTop: 10, position: "sticky", bottom: 10 })}>{dirty ? "Save changes" : "All changes saved"}</button>
    </Card>
  );
}

// Edit everything about an existing product after it's been added.
function ProductEditor({ item, onCancel, onSave }) {
  const [p, setP] = useState({ ...item });
  const [fits, setFits] = useState((item.compatibleWith || "").split(",").map((x) => x.trim()).filter(Boolean));
  const [find, setFind] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const models = useMemo(() => DEFAULT_CATALOG.map((d) => d.model), []);
  const suggestions = useMemo(() => suggestCompatible(p.category, fits, DEFAULT_CATALOG), [p.category, fits]);
  const hits = find.trim() ? models.filter((m) => m.toLowerCase().includes(find.trim().toLowerCase()) && !fits.includes(m)).slice(0, 10) : [];
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const ICON = { same: "✅", likely: "🟡", check: "⚠️" };
  async function onPhoto(e) {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    setBusy(true); setErr("");
    try { set("imageUrl", await uploadPhoto(f)); } catch (x) { setErr(x.message || "Couldn't upload that photo."); } finally { setBusy(false); }
  }
  function save() {
    if (!String(p.name || "").trim()) return setErr("Name can't be empty.");
    const price = parseFloat(p.sellPrice); if (!price) return setErr("Enter a price.");
    onSave({ ...p, name: capFirst(p.name), sellPrice: price, cost: parseFloat(p.cost) || 0, qtyOnHand: parseInt(p.qtyOnHand, 10) || 0,
      compareAtPrice: parseFloat(p.compareAtPrice) || undefined, compatibleWith: fits.join(", ") });
  }
  return (
    <div style={{ border: `2px solid ${brass}`, borderRadius: 14, padding: 14, margin: "6px 0 14px", background: "#FAFBFF" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <strong style={{ fontSize: 16 }}>Edit product</strong>
        <button onClick={onCancel} aria-label="Close editor" style={{ border: "none", background: "none", fontSize: 20, cursor: "pointer", color: muted }}>×</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "100px 1fr", gap: 12, marginBottom: 10 }}>
        <label style={{ width: 100, height: 100, borderRadius: 12, border: `1.5px dashed ${line}`, background: panel2, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", cursor: "pointer", fontSize: 12.5, color: muted, textAlign: "center" }}>
          {p.imageUrl ? <img src={p.imageUrl} alt="Product" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : busy ? "Uploading…" : <span>📷<br />Add photo</span>}
          <input type="file" accept="image/*" onChange={onPhoto} style={{ display: "none" }} aria-label="Change photo" />
        </label>
        <div>
          <input value={p.name} onChange={(e) => set("name", e.target.value)} aria-label="Edit name" style={{ ...input, marginBottom: 8 }} />
          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            <input value={p.barcode || ""} onChange={(e) => set("barcode", e.target.value.trim())} placeholder="Barcode (optional)" aria-label="Edit barcode" style={{ ...input, minWidth: 0 }} />
            <ScanButton onScan={(c) => set("barcode", c)} title="Scan the product barcode" />
          </div>
          <select value={p.category} onChange={(e) => set("category", e.target.value)} aria-label="Edit category" style={input}>
            {[...new Set([...CATEGORIES, p.category])].map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      </div>
      {p.imageUrl && <button onClick={() => set("imageUrl", "")} style={{ border: "none", background: "none", color: red, cursor: "pointer", fontSize: 13, marginBottom: 8 }}>Remove photo</button>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8, marginBottom: 10 }}>
        <label style={{ fontSize: 12.5, color: muted }}>Price<input value={p.sellPrice} onChange={(e) => set("sellPrice", e.target.value)} inputMode="decimal" aria-label="Edit price" style={input} /></label>
        <label style={{ fontSize: 12.5, color: muted }}>Was<input value={p.compareAtPrice || ""} onChange={(e) => set("compareAtPrice", e.target.value)} inputMode="decimal" aria-label="Edit was price" style={input} /></label>
        <label style={{ fontSize: 12.5, color: muted }}>Cost<input value={p.cost || ""} onChange={(e) => set("cost", e.target.value)} inputMode="decimal" aria-label="Edit cost" style={input} /></label>
        <label style={{ fontSize: 12.5, color: muted }}>Stock<input value={p.qtyOnHand} onChange={(e) => set("qtyOnHand", e.target.value)} inputMode="numeric" aria-label="Edit stock" style={input} /></label>
      </div>
      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>Fits ({fits.length})</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
        {fits.map((m) => <span key={m} style={{ background: "rgba(33,80,200,0.10)", color: brass, borderRadius: 999, padding: "5px 10px", fontSize: 13, fontWeight: 600 }}>{m} <button type="button" aria-label={`Remove ${m}`} onClick={() => setFits(fits.filter((x) => x !== m))} style={{ border: "none", background: "none", color: brass, cursor: "pointer", fontWeight: 800 }}>×</button></span>)}
      </div>
      <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Add a model…" aria-label="Add model to fits" style={{ ...input, marginBottom: 6 }} />
      {hits.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>{hits.map((m) => <button key={m} type="button" onClick={() => { setFits([...fits, m]); setFind(""); }} style={btn("transparent", paper, { padding: "6px 10px", fontSize: 13 })}>+ {m}</button>)}</div>}
      {suggestions.length > 0 && <div style={{ fontSize: 13, marginBottom: 10 }}>
        <div style={{ color: muted, marginBottom: 4 }}>🔎 May also fit:</div>
        {suggestions.slice(0, 12).map((x) => <button key={x.model} type="button" title={x.note} onClick={() => setFits([...fits, x.model])} style={{ border: "none", background: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 13, color: paper, display: "block", padding: "2px 0", textAlign: "left" }}>{ICON[x.level]} <strong>+ {x.model}</strong> <span style={{ color: muted }}>— {x.note}</span></button>)}
      </div>}
      <label style={{ fontSize: 12.5, color: muted, display: "block", marginBottom: 8 }}>Description
        <textarea value={p.description || ""} onChange={(e) => set("description", e.target.value)} rows={3} aria-label="Edit description" style={{ ...input, resize: "vertical" }} />
      </label>
      <button type="button" onClick={() => set("description", autoDescription(p.category, fits))} style={{ border: "none", background: "none", color: brass, cursor: "pointer", fontSize: 13, marginBottom: 8, padding: 0 }}>↻ Rewrite description from category &amp; fits</button>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, marginBottom: 10 }}>
        <input type="checkbox" checked={p.showOnline !== false} onChange={(e) => set("showOnline", e.target.checked)} /> Show in the online shop
      </label>
      {err && <div style={{ color: red, fontSize: 13.5, marginBottom: 8 }}>{err}</div>}
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={save} disabled={busy} style={btn(brass, "#fff", { flex: 1, padding: 13 })}>Save product</button>
        <button onClick={onCancel} style={btn("transparent", paper, { padding: 13 })}>Cancel</button>
      </div>
    </div>
  );
}

function Shell({ children }) {
  return (
    <div style={{ background: ink, color: paper, minHeight: "100%", fontFamily: "'Archivo', system-ui, sans-serif" }}>
      <div style={{ maxWidth: 820, margin: "0 auto", padding: "26px 16px 60px" }}>
        <div style={{ fontFamily: "'Archivo Black', sans-serif", fontSize: 28, marginBottom: 4 }}>Products</div>
        {children}
      </div>
    </div>
  );
}
function Card({ children }) { return <div style={{ background: panel, border: `1px solid ${line}`, borderRadius: 14, padding: 16, marginBottom: 16 }}>{children}</div>; }
