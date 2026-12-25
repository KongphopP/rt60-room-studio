// A larger sample of a material's drawn pattern: rest the mouse on a material, or touch and hold it.
const PREVIEW_ON = ".pick, #pickerList button, .swatches div";
const HOVER_MS = 400, HOLD_MS = 500;
const preview = { box: document.createElement("div"), timer: 0, target: null, start: null, held: false };
preview.box.id = "preview";

function showPreview(target) {
  const material = target.querySelector("svg[data-material]")?.dataset.material;
  if (!material || !target.isConnected) return;
  const family = familyOf(material);
  // Metres across the sample: close up for fine textures, a whole board for gypsum.
  const size = ["fabric", "foam", "carpet", "perforated", "concrete", "steel"].includes(family) ? 0.6 : family === "gypsum" ? 2.4 : 1.5;
  preview.box.innerHTML = `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${texturePattern("preview-fill", family, "")}<rect width="${size}" height="${size}" fill="url(#preview-fill)"/></svg>
    <b>${escapeHtml(MATERIALS[material][0])}</b><small>Drawn pattern, not a photo · ${size} m across</small>`;
  (target.closest("dialog") || document.body).append(preview.box); // an open dialog covers everything outside it
  const at = target.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = preview.box;
  preview.box.style.left = `${Math.max(8, Math.min(at.left, innerWidth - w - 8))}px`;
  // Above the material, so a finger does not cover it; below when there is no room.
  preview.box.style.top = `${at.top - h - 8 >= 8 ? at.top - h - 8 : Math.min(at.bottom + 8, innerHeight - h - 8)}px`;
}

function hidePreview() {
  clearTimeout(preview.timer);
  preview.target = preview.start = null;
  preview.box.remove();
}

const wait = (target, ms, then) => {
  hidePreview();
  preview.target = target;
  preview.timer = setTimeout(() => {
    then?.();
    showPreview(target);
  }, ms);
};

document.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse") return;
  const target = e.target.closest(PREVIEW_ON);
  if (target === preview.target) return;
  if (target) wait(target, HOVER_MS);
  else hidePreview();
});
document.addEventListener("pointerdown", (e) => {
  preview.held = false;
  const target = e.target.closest(PREVIEW_ON);
  if (e.pointerType === "mouse" || !target) return hidePreview();
  wait(target, HOLD_MS, () => (preview.held = true));
  preview.start = [e.clientX, e.clientY];
});
// A finger that moves is scrolling, not holding.
document.addEventListener("pointermove", (e) => {
  if (preview.start && Math.hypot(e.clientX - preview.start[0], e.clientY - preview.start[1]) > 10) hidePreview();
});
for (const type of ["pointerup", "pointercancel"]) {
  document.addEventListener(type, (e) => e.pointerType !== "mouse" && hidePreview());
}
// Letting go after a hold only closes the sample; it does not also choose the material.
document.addEventListener("click", (e) => {
  if (preview.held) {
    e.preventDefault();
    e.stopPropagation();
    preview.held = false;
  } else hidePreview();
}, true);
document.addEventListener("contextmenu", (e) => preview.start && e.preventDefault());
document.addEventListener("scroll", hidePreview, { capture: true, passive: true });
