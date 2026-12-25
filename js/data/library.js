// Material helpers, and materials added by the user (kept in this browser).
const STORE = "rt60.custom";
const DOORS = ["Door, hollow wood", "Door, solid timber", "Door, acoustic steel", "Door, glass"];
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const findByName = (start) => Object.keys(MATERIALS).find((key) => MATERIALS[key][0].startsWith(start));
const isCurtain = (key) => key === "curtain" || MATERIALS[key][3] === "curtain";
const isGlass = (key) => key === "glass" || MATERIALS[key][3] === "glass";
const validCoefficients = (values) => Array.isArray(values) && values.length === BANDS.length &&
  values.every((v) => Number.isFinite(v) && v >= 0 && v <= 1.5);

function saveCustom() {
  const own = Object.entries(MATERIALS).filter(([key]) => key.startsWith("c_"));
  localStorage.setItem(STORE, JSON.stringify(own));
}

function addCustom(name, values) {
  const key = `c_${Date.now()}`;
  MATERIALS[key] = [name, name, values, "custom", "My materials"];
  saveCustom();
  return key;
}

try {
  for (const [key, m] of JSON.parse(localStorage.getItem(STORE) || "[]")) {
    if (key.startsWith("c_") && typeof m[0] === "string" && validCoefficients(m[2])) {
      MATERIALS[key] = [m[0], m[0], m[2], "custom", "My materials"];
    }
  }
} catch { /* ignore unreadable saved data */ }
