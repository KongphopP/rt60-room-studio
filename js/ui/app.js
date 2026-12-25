function newDoor(wall) {
  return { wall, width: 0.9, height: 2.1, material: findByName(DOORS[0]) };
}

const state = {
  choice: "auto",
  room: { ...DEMO_ROOM },
  ...demo(),
  editing: "after",
  k: 4,
  open: 0, // how far curtains are open, 0..1
  people: 8, // used only for the "full room" comparison
  riser: { steps: [], material: "" }, // raised floor at the back; no steps = flat floor
  edited: false, // true once the user changes the room, so it is not replaced without asking
  selected: "left",
  doors: [newDoor("left")],
  view: { turn: 215, tilt: 32 },
};

let latest = null; // last results, used by the report
let seenBefore = {}; // the "Before" room as last drawn, to pass its changes on to "After"

function syncAfter() {
  if (seenBefore.source === state.before) followBefore(seenBefore.copy, state.before, state.after);
  seenBefore = { source: state.before, copy: structuredClone(state.before) };
}
const $ = (id) => document.getElementById(id);
const fmt = (v, d = 2) => (v === null ? "—" : v.toFixed(d));
const PLOT = [1, 2, 3, 4, 5]; // 250 Hz – 4 kHz, as in the spreadsheet chart
const bandName = (hz) => (hz >= 1000 ? `${hz / 1000}k` : `${hz}`);

const label = (key) => SURFACES.find(([k]) => k === key)[1];

// Small bar chart of one material's absorption coefficient per band.
function alphaBars(key) {
  return `<div class="alpha">${MATERIALS[key][2].map((v, i) =>
    `<div><span style="height:${Math.min(1, v) * 36 + 1}px"></span><b>${v.toFixed(2)}</b><small>${bandName(BANDS[i])}</small></div>`).join("")}</div>`;
}

// Badge for an extra material in the "After" room, compared with the "Before" room.
const badge = (key, patch) => {
  const same = state.before[key].patches.filter((p) => p.material === patch.material && Math.abs(p.area - patch.area) < 0.01);
  return !same.length ? "Added" : same.some((p) => p.curtain === patch.curtain) ? "Already there" : "Curtain changed";
};

const materialButton = (role, material, what) => `
  <button type="button" class="pick" data-role="${role}" aria-label="${what}: ${escapeHtml(MATERIALS[material][0])}. Change">
    ${swatch(material)}<span>${escapeHtml(MATERIALS[material][0])}</span><small>Change</small>
  </button>`;

// Glass on a wall can have a curtain in front of it.
const curtainSelect = (key, item, material) => (key === "floor" || key === "ceiling" || !isGlass(material) ? "" : `
  <label class="over">Curtain over this glass<select data-role="curtain">
    <option value="">No curtain</option>
    ${Object.keys(MATERIALS).filter(isCurtain).map((c) => `<option value="${c}"${item.curtain === c ? " selected" : ""}>${escapeHtml(MATERIALS[c][0])}</option>`).join("")}
  </select></label>`);

function renderInspector() {
  const key = state.selected;
  const surface = state[state.editing][key];
  const after = state.editing === "after";
  const noun = key === "floor" ? "floor" : key === "ceiling" ? "ceiling" : "wall";
  const changed = after && surface.base !== state.before[key].base;
  $("inspector").innerHTML = `
    <h2>${label(key)} <span class="tag">${state.editing}</span></h2>
    <p class="muted" id="areaNote"></p>

    <h3>The ${noun} itself</h3>
    ${materialButton("base", surface.base, `${label(key)} main material`)}
    ${changed ? `<p class="muted">Before it was: ${escapeHtml(MATERIALS[state.before[key].base][0])}</p>` : ""}
    ${alphaBars(surface.base)}
    <p class="muted">Absorption coefficient α by frequency (Hz)</p>
    ${curtainSelect(key, surface, surface.base)}

    <h3>On top of this ${noun}</h3>
    ${surface.patches.length ? "" : `<p class="muted">Nothing is attached. The whole ${noun} is bare.</p>`}
    ${surface.patches.map((p, i) => `
      <div class="patch" data-index="${i}">
        ${after ? `<span class="badge ${badge(key, p) === "Already there" ? "" : "new"}">${badge(key, p)}</span>` : ""}
        ${materialButton("material", p.material, "Extra material")}
        <div class="size">
          ${[["w", "Width (m)"], ["h", noun === "wall" ? "Height (m)" : "Length (m)"], ["n", "Pieces"]].map(([role, text]) =>
            `<label>${text}<input data-role="${role}" type="number" min="0" step="${role === "n" ? 1 : 0.05}" inputmode="decimal" value="${p[role]}"></label>`).join("")}
        </div>
        ${curtainSelect(key, p, p.material)}
        <span class="total">= ${fmt(p.area)} m²</span>
        <button type="button" data-role="remove" aria-label="Remove ${escapeHtml(MATERIALS[p.material][0])}">Remove</button>
      </div>`).join("")}
    <button class="add" data-role="add">+ Add material to this ${noun}</button>
    <button class="link" id="copy">Reset “After” to match “Before”</button>
    <details class="own">
      <summary>Not in the list? Add your own material</summary>
      <label>Name<input id="ownName" maxlength="80"></label>
      <p class="muted">Absorption coefficient α (0 to 1.5) from the product data sheet</p>
      <div class="bands">${BANDS.map((hz) => `<label>${bandName(hz)}<input class="ownAlpha" type="number" min="0" max="1.5" step="0.01" inputmode="decimal"></label>`).join("")}</div>
      <button data-role="save">Add and use on this ${noun}</button>
      <p class="error" id="ownError" role="alert"></p>
    </details>
    ${surface.base.startsWith("c_") ? `<button class="link" data-role="delete">Delete this material of mine</button>` : ""}`;
}

// Legend of the materials present in the room being shown.
function renderSwatches() {
  const used = new Set(Object.values(state[state.editing]).flatMap((s) => [s.base, s.curtain, ...s.patches.flatMap((p) => [p.material, p.curtain])]).filter(Boolean));
  $("swatches").innerHTML = [...used].map((material) => swatch(material) + `<span>${escapeHtml(MATERIALS[material][0])}</span>`)
    .map((html) => `<div>${html}</div>`).join("");
}

// A 1 m × 1 m sample of a material's texture.
function swatch(material) {
  const family = familyOf(material);
  const zoom = ["fabric", "foam", "carpet", "perforated"].includes(family) ? 0.4 : 1;
  return `<svg viewBox="0 0 ${zoom} ${zoom}" width="22" height="22" data-material="${material}" aria-hidden="true">${texturePattern(`sw-${material}`, family, "")}<rect width="${zoom}" height="${zoom}" fill="url(#sw-${material})"/></svg>`;
}

function renderRoom() {
  if (!latest) return; // a room or door size is missing
  renderSwatches();
  drawRoom($("room"), { room: state.room, finish: state[state.editing], view: state.view, selected: state.selected, doors: state.doors, k: state.k, open: state.open, riser: state.riser });
}

function overflowWarning(before, after) {
  const list = (field) => [...new Set([...before[field], ...after[field]])];
  const over = list("overflow"), misfit = list("misfit").filter((key) => !over.includes(key));
  const text = [
    over.length ? `Extra material is larger than the surface (${over.map(label).join(", ")}).` : "",
    misfit.length ? `Pieces do not fit on: ${misfit.map(label).join(", ")} (pieces or doors too wide, too tall or too many).` : "",
  ].filter(Boolean).join(" ");
  return text && `${text} Results are not reliable.`;
}

function renderResults() {
  const { room } = state;
  syncAfter();
  const treated = isTreated(state.before, state.after);
  document.body.classList.toggle("untreated", !treated);
  // Rule of thumb: Sabine while the treated room absorbs little on average, Eyring above 20%.
  // The same formula is used for before and after so the two can be compared.
  const probe = analyse(room, state.after, "sabine", state.doors, state.open, state.riser);
  const mean = probe.absorption[2] / probe.surface;
  const auto = Math.round(mean * 100) > 20 ? "eyring" : "sabine";  // same rounding as the note
  const method = state.choice === "auto" ? auto : state.choice;
  for (const [id, value] of [["stateSeg", state.editing], ["methodSeg", state.choice]]) {
    for (const b of $(id).children) b.setAttribute("aria-pressed", b.dataset.value === value);
  }
  for (const b of $("chips").children) b.setAttribute("aria-pressed", b.dataset.surface === state.selected);

  const valid = Object.values(room).every((v) => v > 0) && state.doors.every((d) => d.width > 0 && d.height > 0);
  $("error").textContent = valid ? "" : "Enter room and door sizes greater than 0.";
  if (!valid) {
    latest = null;
    for (const id of ["headline", "status", "sticky", "verdictText", "fullText", "gauge", "room", "chart", "table", "roomStats"]) $(id).innerHTML = "";
    return;
  }
  const before = analyse(room, state.before, method, state.doors, state.open, state.riser);
  const after = analyse(room, state.after, method, state.doors, state.open, state.riser);
  const target = BANDS.map((hz) => recommended(before.volume, hz, targetK(state.k)));
  const low = target[2] * 0.8, high = target[2] * 1.2;

  const count = state.people;
  const full = count && Object.fromEntries(["before", "after"].map((key) =>
    [key, analyse(room, state[key], method, state.doors, state.open, state.riser, count)]));
  const clash = [...new Set([...curtainClash(state.before), ...curtainClash(state.after)])];
  const note = clash.length ? `Items on a wall with a curtain (${clash.map(label).join(", ")}) cannot hang on the curtain. The picture and numbers treat them as in front of it.` : "";
  latest = { method, mean, before, after, full, people: count, target, treated, note, warning: overflowWarning(before, after) };

  $("roomStats").textContent = `Volume ${fmt(before.volume)} m³ · total surface ${fmt(before.surface)} m²`;

  const current = state.editing === "before" ? before : after;
  const over = current.overflow.includes(state.selected);
  const total = current.areas[state.selected];
  const doorArea = doorAreaOn(openings(room, state.doors), state.selected);
  const bare = total - doorArea - state[state.editing][state.selected].patches.reduce((sum, p) => sum + p.area, 0);
  $("areaNote").textContent = over ? `${fmt(total)} m² — attached items are larger than this`
    : `${fmt(total)} m² in total · ${fmt(bare)} m² still bare${doorArea ? ` · doors ${fmt(doorArea)} m²` : ""}`;
  const misfit = !over && current.misfit.includes(state.selected);
  if (misfit) $("areaNote").textContent += " · pieces or doors are too wide, too tall or too many to fit";
  else if (!over && layoutSurface(room, state[state.editing], state.selected, state.doors, state.k, state.riser).crowded) {
    $("areaNote").textContent += " · not enough free space, so some items are drawn overlapping";
  }
  const clashing = curtainClash(state[state.editing]).includes(state.selected);
  if (clashing) $("areaNote").textContent += " · items cannot hang on a curtain: remove them or the curtain";
  $("areaNote").classList.toggle("error", over || misfit || clashing);
  $("error").textContent = latest.warning || latest.note;

  const a = after.rt[2], b = before.rt[2];
  const old = (text) => `<span class="before">${text}</span>`, fresh = (text) => `<strong class="after">${text}</strong>`;
  const headline = treated ? `${old(fmt(b))} → ${fresh(`${fmt(a)} s`)}` : old(`${fmt(b)} s`);
  $("headline").innerHTML = headline;
  // With items that do not fit on their surface the numbers mean nothing, so they are not judged.
  const result = latest.warning ? "" : verdict(treated ? a : b, target[2]);
  const status = latest.warning ? "Not reliable: some items do not fit on their surface."
    : { high: `${treated ? "Still too" : "Too"} reverberant.`, low: "Too dry.", ok: "Within the recommended range.", "": "Cannot be calculated." }[result];
  const diff = a === null || b === null ? null : Math.round((a - b) * 100) / 100;
  const change = !treated ? "Change materials under After to see a treatment."
    : diff === null ? "" : diff === 0 ? "No meaningful change." : `Change: ${diff > 0 ? "+" : ""}${fmt(diff)} s.`;
  const tone = result === "ok" ? "ok" : "off";
  $("status").textContent = `${treated ? "After" : "Before"}: ${status}`;
  $("status").className = `status ${tone}`;
  $("sticky").innerHTML = `<span>RT60 at 500 Hz</span><b>${headline}</b><span class="status ${tone}">${status}</span>`;
  for (const button of $("examples").querySelectorAll("[data-k]")) button.setAttribute("aria-pressed", Number(button.dataset.k) === state.k);
  $("verdictText").textContent = `${change} Target ${fmt(low)}–${fmt(high)} s.`;

  const judge = (rt) => (latest.warning ? "" : { high: " (too reverberant)", low: " (too dry)", ok: " (in range)", "": "" }[verdict(rt, target[2])]);
  const row = (name, x, y) => `<tr><th scope="row">${name}</th><td class="before">${fmt(x)} s${treated ? "" : judge(x)}</td>` +
    `${treated ? `<td class="after">${fmt(y)} s${name === "Empty room" ? "" : judge(y)}</td>` : ""}</tr>`;
  $("fullText").innerHTML = `<table class="full"><thead><tr><th></th><th class="before">Before</th>${treated ? `<th class="after">After</th>` : ""}</tr></thead><tbody>` +
    row("Empty room", b, a) +
    (full ? row(`${count} ${count === 1 ? "person" : "people"}`, full.before.rt[2], full.after.rt[2]) : "") +
    `</tbody></table>`;

  const none = BANDS.map(() => null);
  drawMini(before.rt, treated ? after.rt : none, target);

  $("table").innerHTML =
    `<tr><th>Hz</th>${PLOT.map((i) => `<th>${bandName(BANDS[i])}</th>`).join("")}</tr>` +
    [["before", "Before (s)", before.rt], ["after", "After (s)", after.rt], ...(full ? [["after", "After, with people (s)", full.after.rt]] : []),
     ["", "Recommended (s)", target], ["before", "A before (m²)", before.absorption], ["after", "A after (m²)", after.absorption]]
      .filter(([side]) => treated || side !== "after")
      .map(([side, name, values]) => `<tr class="${side}"><th>${name}</th>${PLOT.map((i) => `<td>${fmt(values[i])}</td>`).join("")}</tr>`).join("");

  // Curtain control: only when the room being shown has a curtain.
  const shown = state[state.editing];
  $("curtain").hidden = !hasCurtain(shown);
  if (hasCurtain(shown)) {
    const at = (open) => fmt(analyse(room, shown, method, state.doors, open, state.riser).rt[2]);
    $("openValue").textContent = `${Math.round(state.open * 100)}% open`;
    $("curtainNote").textContent = `500 Hz (${state.editing}): closed ${at(0)} s · fully open ${at(1)} s`;
  }

  const named = (id) => (id === "eyring" ? "Eyring" : "Sabine");
  $("methodNote").textContent = `Formula: ${named(method)}, ${state.choice === "auto" ? "chosen automatically" : "chosen by you under Advanced"}. ` +
    `Sabine suits rooms with little sound-absorbing material. Eyring suits well-treated rooms. ` +
    `Here the ${treated ? "treated " : ""}room's surfaces absorb ${Math.round(mean * 100)}% of the sound on average (500 Hz), ` +
    `so Automatic ${state.choice === "auto" ? "uses" : "would use"} ${named(Math.round(mean * 100) > 20 ? "eyring" : "sabine")} (Eyring above 20%).`;

  const covering = riserMaterial(state.riser, state[state.editing]);
  $("riserPick").innerHTML = `${swatch(covering)}<span>${escapeHtml(MATERIALS[covering][0])}${state.riser.material ? "" : " (same as the floor)"}</span><small>Change</small>`;
  $("riserSame").hidden = !state.riser.material;
  document.querySelector(".riser").hidden = state.k === 4;
  const size = riserSize(room, state.riser);
  const asked = (key) => state.riser.steps.reduce((sum, step) => sum + step[key], 0);
  $("riserPick").hidden = !state.riser.steps.length;
  $("riserNote").textContent = !state.riser.steps.length ? "Flat floor. Step 1 is the one nearest the screen."
    : size.depth < asked("depth") - 0.001 || size.height < asked("height") - 0.001
      ? `Counted: ${fmt(size.depth)} m deep, ${fmt(size.height)} m high. Steps without a depth or height, or beyond the room limit, are left out.` : "";

  renderRoom();
  drawChart(before.rt, treated ? after.rt : none, target);
}

function refresh() {
  renderInspector();
  renderResults();
}

function select(key) {
  state.selected = key;
  state.view = viewFor(key, state.view);
  refresh();
}

// Small overview beside the headline: Before and After against the recommended band. 500 Hz has the larger dot.
function drawMini(before, after, target) {
  const W = $("gauge").clientWidth, H = 116, m = { l: 46, r: 10, t: 10, b: 20 };
  const max = Math.max(...PLOT.flatMap((i) => [before[i], after[i], target[i] * 1.2]).filter((v) => v !== null)) * 1.05;
  const x = (n) => m.l + (n * (W - m.l - m.r)) / (PLOT.length - 1);
  const y = (v) => m.t + (1 - v / max) * (H - m.t - m.b);
  const points = (series) => PLOT.map((i, n) => series[i] === null ? null : [x(n), y(series[i]), i]).filter(Boolean);
  const edge = (factor) => PLOT.map((i, n) => `${x(n)},${y(target[i] * factor)}`);
  let out = `<polygon points="${[...edge(1.2), ...edge(0.8).reverse()].join(" ")}" fill="var(--muted)" opacity="0.2"/>`;
  // Names sit at the start of each line, pushed apart when the lines nearly meet.
  let [top, bottom] = [before, after].map((series) => y(series[PLOT[0]] ?? 0));
  if (Math.abs(top - bottom) < 13) [top, bottom] = [(top + bottom) / 2 - 7, (top + bottom) / 2 + 7];
  for (const [series, name, color, dash, at] of [[before, "Before", "var(--before)", "5 4", top], [after, "After", "var(--after)", "", bottom]]) {
    const line = points(series);
    if (!line.length) continue;
    out += `<polyline points="${line.map(([px, py]) => `${px},${py}`).join(" ")}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="${dash}"/>`;
    out += line.map(([px, py, i]) => `<circle cx="${px}" cy="${py}" r="${i === 2 ? 5 : 2.5}" fill="${color}"/>`).join("");
    out += `<text x="${m.l - 8}" y="${at + 4}" text-anchor="end" style="fill:${color}">${name}</text>`;
  }
  out += PLOT.map((i, n) => `<text x="${x(n)}" y="${H - 4}" text-anchor="${n === PLOT.length - 1 ? "end" : "middle"}">${bandName(BANDS[i])}</text>`).join("");
  $("gauge").innerHTML = `<svg viewBox="0 0 ${W} ${H}">${out}</svg><p>Shaded: recommended range · frequency in Hz</p>`;
}

function drawChart(before, after, target) {
  const svg = $("chart");
  const W = svg.clientWidth, H = 280, m = { l: 36, r: 14, t: 14, b: 40 };
  const values = PLOT.flatMap((i) => [before[i], after[i], target[i] * 1.2]).filter((v) => v !== null);
  const step = [0.25, 0.5, 1, 2, 5, 10, 20].find((s) => Math.max(...values) / s <= 5) || 50;
  const max = Math.ceil(Math.max(...values) / step) * step;
  const x = (n) => m.l + 16 + (n * (W - m.l - m.r - 32)) / (PLOT.length - 1);
  const y = (v) => m.t + (1 - v / max) * (H - m.t - m.b);
  const path = (series) => PLOT.map((i, n) => series[i] === null ? "" : `${n === 0 || series[PLOT[n - 1]] === null ? "M" : "L"}${x(n)},${y(series[i])}`).join("");
  const band = `M${PLOT.map((i, n) => `${x(n)},${y(target[i] * 1.2)}`).join("L")}L${[...PLOT].reverse().map((i, n) => `${x(PLOT.length - 1 - n)},${y(target[i] * 0.8)}`).join("L")}Z`;

  let out = "";
  for (let v = 0; v <= max + 1e-9; v += step) {
    out += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(2)}</text>`;
  }
  out += PLOT.map((i, n) => `<text x="${x(n)}" y="${H - 22}" text-anchor="middle">${bandName(BANDS[i])}</text>`).join("");
  out += `<text x="${W / 2}" y="${H - 4}" text-anchor="middle">Frequency (Hz) · RT60 in seconds</text>`;
  out += `<path d="${band}" fill="var(--muted)" opacity="0.13"/><path d="${path(target)}" fill="none" stroke="var(--muted)" stroke-width="2" stroke-dasharray="5 4"/>`;
  for (const [series, color, r, dash] of [[after, "var(--after)", 4, ""], [before, "var(--before)", 4, "7 5"]]) {
    out += `<path d="${path(series)}" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="${dash}"/>`;
    out += PLOT.map((i, n) => series[i] === null ? "" : `<circle cx="${x(n)}" cy="${y(series[i])}" r="${r}" fill="${color}" stroke="var(--card)" stroke-width="2"/>`).join("");
  }
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = out;

  svg.onpointermove = (e) => {
    const px = e.clientX - svg.getBoundingClientRect().left;
    const n = PLOT.map((_, k) => k).reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a));
    const i = PLOT[n], tip = $("tip");
    tip.innerHTML = `<b>${bandName(BANDS[i])} Hz</b><br>Before ${fmt(before[i])} s${after[i] === null ? "" : `<br>After ${fmt(after[i])} s`}<br>Recommended ${fmt(target[i])} s`;
    tip.hidden = false;
    tip.style.left = `${Math.min(x(n) + 10, W - tip.offsetWidth)}px`;
  };
  svg.onpointerleave = () => ($("tip").hidden = true);
}

for (const key of ["width", "length", "height"]) {
  $(key).value = state.room[key];
  $(key).addEventListener("input", (e) => {
    state.room[key] = parseFloat(e.target.value) || 0;
    state.edited = true;
    renderResults();
  });
}

// Step rows are rebuilt only when one is added or removed, so typing keeps its focus.
function renderSteps() {
  $("riserSteps").innerHTML = state.riser.steps.map((step, i) => `
    <div class="step" data-index="${i}">
      <span>Step ${i + 1}</span>
      <label>Depth (m)<input data-key="depth" type="number" min="0" step="0.1" inputmode="decimal" value="${step.depth}"></label>
      <label>Rises by (m)<input data-key="height" type="number" min="0" step="0.05" inputmode="decimal" value="${step.height}"></label>
      <button type="button" data-remove aria-label="Remove step ${i + 1}">×</button>
    </div>`).join("");
  $("riserAdd").hidden = state.riser.steps.length >= MAX_STEPS;
}
$("riserAdd").addEventListener("click", () => {
  state.riser.steps.push({ depth: 1.8, height: 0.3 });
  state.edited = true;
  renderSteps();
  renderResults();
});
$("riserSteps").addEventListener("click", (e) => {
  if (!e.target.matches("[data-remove]")) return;
  state.riser.steps.splice(e.target.closest(".step").dataset.index, 1);
  state.edited = true;
  renderSteps();
  renderResults();
});
$("riserSteps").addEventListener("input", (e) => {
  const step = state.riser.steps[e.target.closest(".step").dataset.index];
  step[e.target.dataset.key] = Math.max(0, parseFloat(e.target.value) || 0);
  state.edited = true;
  renderResults();
});
renderSteps();
$("riserPick").addEventListener("click", () => openPicker("Riser: choose material",
  riserMaterial(state.riser, state[state.editing]), (material) => {
    state.riser.material = material;
    state.edited = true;
    refresh();
  }));
$("riserSame").addEventListener("click", () => {
  state.riser.material = "";
  refresh();
});

$("people").value = state.people;
$("people").addEventListener("input", (e) => {
  state.people = Math.min(1000, Math.max(0, Math.round(parseFloat(e.target.value)) || 0));
  renderResults();
});

$("chips").innerHTML = SURFACES.map(([key, name]) => `<button data-surface="${key}">${name}</button>`).join("");
$("chips").addEventListener("click", (e) => e.target.dataset.surface && select(e.target.dataset.surface));

$("inspector").addEventListener("input", (e) => {
  const role = e.target.dataset.role;
  if (!["w", "h", "n"].includes(role)) return; // the "add your own" form is read when saved
  state.edited = true;
  const row = e.target.closest(".patch");
  const patch = state[state.editing][state.selected].patches[row.dataset.index];
  const value = Math.max(0, parseFloat(e.target.value) || 0);
  patch[role] = role === "n" ? Math.floor(value) : value;
  patch.area = +(patch.w * patch.h * patch.n).toFixed(2);
  // A new size keeps each piece where it is; a new number of pieces lays them out again.
  if (role === "n") delete patch.boxes;
  else patch.boxes = patch.boxes?.map(([u, v]) => [u, v, patch.w, patch.h]);
  row.querySelector(".total").textContent = `= ${fmt(patch.area)} m²`;
  renderResults();
});

// Choose a material for the surface itself, or for one attached item.
function pickMaterial(role, index) {
  const surface = state[state.editing][state.selected];
  const patch = surface.patches[index];
  const title = role === "base" ? `${label(state.selected)}: choose material` : "Choose attached material";
  openPicker(title, role === "base" ? surface.base : patch.material, (material) => {
    const item = role === "base" ? surface : patch;
    item[role === "base" ? "base" : "material"] = material;
    if (!isGlass(material)) delete item.curtain;
    state.edited = true;
    refresh();
  });
}

$("inspector").addEventListener("change", (e) => {
  if (e.target.dataset.role !== "curtain") return;
  const surface = state[state.editing][state.selected];
  const row = e.target.closest(".patch");
  const item = row ? surface.patches[row.dataset.index] : surface;
  if (e.target.value) item.curtain = e.target.value;
  else delete item.curtain;
  state.edited = true;
  refresh();
});

$("inspector").addEventListener("click", (e) => {
  if (e.target.id === "copy") {
    state.edited = true;
    state.after = structuredClone(state.before);
    return refresh();
  }
  const role = e.target.closest("[data-role]")?.dataset.role;
  if (role === "base" || role === "material") return pickMaterial(role, e.target.closest(".patch")?.dataset.index);
  if (role === "save") return saveOwn();
  if (role === "delete") return deleteOwn(state[state.editing][state.selected].base);
  if (role !== "add" && role !== "remove") return;
  state.edited = true;
  const surface = state[state.editing][state.selected];
  if (role === "add") surface.patches.push(sized("wool50", 0.6, 1.2));
  else surface.patches.splice(e.target.closest(".patch").dataset.index, 1);
  refresh();
});

function saveOwn() {
  const name = $("ownName").value.trim();
  const values = [...$("inspector").querySelectorAll(".ownAlpha")].map((i) => (i.value === "" ? NaN : Number(i.value)));
  if (!name || !validCoefficients(values)) {
    $("ownError").textContent = "Enter a name and all six values between 0 and 1.5.";
    return;
  }
  state[state.editing][state.selected].base = addCustom(name, values);
  state.edited = true;
  refresh();
}

function deleteOwn(key) {
  for (const finish of [state.before, state.after]) {
    if (state.riser.material === key) state.riser.material = "";
    for (const s of Object.values(finish)) {
      if (s.base === key) s.base = "concrete";
      s.patches = s.patches.filter((p) => p.material !== key);
    }
  }
  delete MATERIALS[key];
  saveCustom();
  refresh();
}

$("methodSeg").addEventListener("click", (e) => {
  if (!e.target.dataset.value) return;
  state.choice = e.target.dataset.value;
  refresh();
});
$("stateSeg").addEventListener("click", (e) => {
  if (!e.target.dataset.value) return;
  state.editing = e.target.dataset.value;
  refresh();
});


// Loading another room replaces everything, so ask first if the user has changed something.
const mayReplace = () => !state.edited || window.confirm("Replace your changes? This cannot be undone.");

// Size and riser of the example room for the chosen use.
function useDemoShape() {
  state.people = demoPeople(state.k);
  $("people").value = state.people;
  state.room = { ...demoSize(state.k) };
  state.riser = { steps: demoSteps(state.k), material: "" };
  for (const key of ["width", "length", "height"]) $(key).value = state.room[key];
}

// Reset: a bare room of the current type and size, to build up from the "Before" side.
$("blank").addEventListener("click", () => {
  if (!mayReplace()) return;
  Object.assign(state, blankRoom(), { editing: "before", edited: false, open: 0 });
  $("open").value = 0;
  state.riser = { steps: [], material: "" };
  renderSteps();
  state.doors = [newDoor("left")];
  renderDoors();
  refresh();
});

// Door rows are rebuilt only when one is added or removed, so typing keeps its focus.
const MAX_DOORS = 4; // a room always keeps at least one
const options = (list, chosen) => list.map(([value, text]) => `<option value="${value}"${value === chosen ? " selected" : ""}>${text}</option>`).join("");
function renderDoors() {
  const walls = SURFACES.filter(([key]) => key !== "floor" && key !== "ceiling");
  const types = DOORS.map((name) => [findByName(name), MATERIALS[findByName(name)][0]]);
  $("doors").innerHTML = state.doors.map((door, i) => `
    <div class="door" data-index="${i}">
      <div class="door-title"><span>Door ${i + 1}</span>${state.doors.length > 1 ? `<button type="button" data-remove aria-label="Remove door ${i + 1}">×</button>` : ""}</div>
      <label>On<select data-key="wall">${options(walls, door.wall)}</select></label>
      <label>Type<select data-key="material">${options(types, door.material)}</select></label>
      <label>Width (m)<input data-key="width" type="number" min="0.1" step="0.05" inputmode="decimal" value="${door.width}"></label>
      <label>Height (m)<input data-key="height" type="number" min="0.1" step="0.05" inputmode="decimal" value="${door.height}"></label>
    </div>`).join("");
  $("doorAdd").hidden = state.doors.length >= MAX_DOORS;
}
$("doorAdd").addEventListener("click", () => {
  const wall = ["left", "back", "right", "front"].find((key) => !state.doors.some((d) => d.wall === key)) || "back";
  state.doors.push(newDoor(wall));
  state.edited = true;
  state.view = viewFor(wall, state.view);
  renderDoors();
  refresh();
});
$("doors").addEventListener("click", (e) => {
  if (!e.target.matches("[data-remove]")) return;
  state.doors.splice(e.target.closest(".door").dataset.index, 1);
  state.edited = true;
  renderDoors();
  refresh();
});
$("doors").addEventListener("input", (e) => {
  const key = e.target.dataset.key;
  if (!key) return;
  const door = state.doors[e.target.closest(".door").dataset.index];
  door[key] = key === "wall" || key === "material" ? e.target.value : parseFloat(e.target.value) || 0;
  if (key === "wall") state.view = viewFor(door.wall, state.view);
  state.edited = true;
  renderResults();
});
renderDoors();

$("open").addEventListener("input", (e) => {
  state.open = e.target.value / 100;
  renderResults();
});

const turn = (degrees) => {
  state.view.turn = (state.view.turn + degrees) % 360;
  renderRoom();
};
$("turnLeft").addEventListener("click", () => turn(-30));
$("turnRight").addEventListener("click", () => turn(30));

// Drag rotates; a press without movement selects the surface under the pointer.
let drag = null;
$("room").addEventListener("pointerdown", (e) => {
  drag = { x: e.clientX, moved: 0, surface: e.target.closest("[data-surface]")?.dataset.surface };
  $("room").setPointerCapture(e.pointerId);
});
$("room").addEventListener("pointermove", (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  drag.x = e.clientX;
  drag.moved += Math.abs(dx);
  if (drag.moved > 5) turn(dx * 0.5);
});
$("room").addEventListener("pointerup", () => {
  if (drag && drag.moved <= 5 && drag.surface) select(drag.surface);
  drag = null;
});
$("room").addEventListener("pointercancel", () => (drag = null));

// Slowly turn the room once the page has been left alone for a while; any input stops it.
const IDLE_MS = 4000, SPIN_PER_SECOND = 8, SHOW_PER_SECOND = 8; // degrees
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
let lastInput = performance.now(), lastFrame = lastInput;
for (const type of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll", "input"]) {
  addEventListener(type, () => (lastInput = performance.now()), { capture: true, passive: true });
}
// Picking an example turns the room at once, until the next click or key press.
let showing = false;
for (const type of ["pointerdown", "keydown", "input"]) {
  addEventListener(type, () => (showing = false), { capture: true, passive: true });
}
function spin(now) {
  requestAnimationFrame(spin);
  const elapsed = now - lastFrame;
  if (elapsed < 40) return; // redraw at most 25 times a second
  lastFrame = now;
  if ((!showing && now - lastInput < IDLE_MS) || calm.matches || $("picker").open) return;
  const box = $("room").getBoundingClientRect();
  if (box.bottom < 0 || box.top > innerHeight) return; // off screen: nothing to see
  turn(((showing ? SHOW_PER_SECOND : SPIN_PER_SECOND) * Math.min(elapsed, 100)) / 1000);
}
requestAnimationFrame(spin);

$("examples").addEventListener("click", (e) => {
  if (!e.target.dataset.example || !mayReplace()) return;
  state.k = Number(e.target.dataset.k);
  Object.assign(state, demo(state.k), {
    edited: false,
    editing: "after",
  });
  useDemoShape();
  renderSteps();
  refresh();
  showing = true;
});

// The compact result bar shows once the headline card has scrolled out of view.
new IntersectionObserver(([entry]) => $("sticky").classList.toggle("show", !entry.isIntersecting && entry.boundingClientRect.top < 0))
  .observe(document.querySelector(".verdict"));

window.addEventListener("resize", renderResults);
refresh();
