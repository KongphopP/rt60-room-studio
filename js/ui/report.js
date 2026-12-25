// Printable report. The browser's print window saves it as a PDF; nothing is sent anywhere.
const FIELDS = [
  ["project", "Project name"], ["roomName", "Room name"], ["client", "Prepared for"],
  ["author", "Prepared by"], ["date", "Date"], ["notes", "Notes"],
];
const field = (id) => $(`r_${id}`).value.trim();
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const row = (cells, tag = "td") => `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join("")}</tr>`;

// Still pictures of the 3D view. The second angle is from the opposite side, so all four walls appear.
// Pattern ids are renamed so the pictures do not clash with each other or with the live view.
function roomPicture(finish, turn, prefix, caption) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const view = { ...state.view, turn };
  drawRoom(svg, { room: state.room, finish, view, selected: null, door: state.door, k: state.k, open: state.open, riser: state.riser, ghostCeiling: true });
  return `<figure><svg viewBox="0 20 600 360">${svg.innerHTML.replace(/\btx-/g, `${prefix}-tx-`)}</svg><figcaption>${caption}</figcaption></figure>`;
}

function roomPictures() {
  return [state.view.turn, state.view.turn + 180].map((turn, i) =>
    roomPicture(state.before, turn, `b${i}`, `Before · view ${i + 1}`) +
    (latest.treated ? roomPicture(state.after, turn, `a${i}`, `After · view ${i + 1}`) : "")).join("");
}

// Every part of every surface, with the same areas the calculation uses (open curtains, door).
function materialTable(finish) {
  const { areas, riserArea } = roomShape(state.room, state.riser);
  const size = doorSize(state.room, state.door);
  const door = { wall: state.door.wall, area: size.width * size.height, material: state.door.material };
  const actual = openCurtains(areas, finish, state.open, door);
  const rows = SURFACES.flatMap(([key, name]) => {
    const { base, patches } = actual[key];
    const doorArea = door.wall === key ? door.area : 0;
    const bare = Math.max(0, areas[key] - doorArea - patches.reduce((sum, p) => sum + p.area, 0));
    return [{ material: base, area: bare }, ...patches, { material: door.material, area: doorArea }]
      .filter((p) => p.area > 0.005)
      .map((p) => row([name, escapeHtml(MATERIALS[p.material][0] + (p.over ? ` (over ${MATERIALS[p.over][0]})` : "")), fmt(p.area), ...MATERIALS[p.material][2].map((v) => v.toFixed(2))]));
  });
  if (riserArea) {
    const material = riserMaterial(state.riser, finish);
    rows.push(row(["Riser", escapeHtml(MATERIALS[material][0]), fmt(riserArea), ...MATERIALS[material][2].map((v) => v.toFixed(2))]));
  }
  return `<table class="mat"><thead>${row(["Surface", "Material", "Area (m²)", ...BANDS.map(bandName)], "th")}</thead><tbody>${rows.join("")}</tbody></table>`;
}

// What the treatment consists of, for the summary.
function treatmentTable() {
  const { areas } = roomShape(state.room, state.riser);
  const size = doorSize(state.room, state.door);
  const rows = treatmentList(areas, state.before, state.after, { wall: state.door.wall, area: size.width * size.height });
  if (!rows.length) return "<p>No material was added. See the material tables for what changed.</p>";
  const name = (key) => MATERIALS[key][0];
  return `<p>Treated with:</p><table class="mat"><thead>${row(["Surface", "Material", "Area (m²)", "Pieces"], "th")}</thead><tbody>${rows.map((r) => row([
    label(r.key),
    escapeHtml(name(r.material) + (r.over ? ` (over ${name(r.over)})` : r.replaces ? ` (replaces ${name(r.replaces)})` : "")),
    fmt(r.area), r.pieces ?? "whole surface",
  ])).join("")}</tbody></table>`;
}

function buildReport() {
  if (!latest) return ($("report").innerHTML = "<p>Enter room and door sizes greater than 0.</p>");
  const { room } = state;
  const { method, before, after, target, mean, warning, note, treated } = latest;
  const info = FIELDS.filter(([id]) => id !== "notes" && field(id))
    .map(([id, name]) => row([name, escapeHtml(field(id))])).join("");
  const low = target[2] * 0.8, high = target[2] * 1.2, a = treated ? after.rt[2] : before.rt[2];
  const status = warning ? "Not reliable" : { high: treated ? "Still too reverberant" : "Too reverberant", low: "Too dry", ok: "Within the recommended range", "": "Cannot be calculated" }[verdict(a, target[2])];
  const chart = $("chart");

  $("report").innerHTML = `
    <h1>Room acoustics report</h1>
    ${info ? `<table class="info">${info}</table>` : ""}
    <h2>Summary</h2>
    <p class="result">RT60 at 500 Hz: <span class="before">${fmt(before.rt[2])} s</span>${treated ? ` → <strong class="after">${fmt(after.rt[2])} s</strong>` : ""}</p>
    <p>${treated ? "After treatment" : "Before treatment"}: ${status}. Recommended range ${fmt(low)}–${fmt(high)} s.</p>
    ${latest.full ? `<p>With ${latest.people} people seated: ${fmt(latest.full.before.rt[2])} s${treated ? ` → ${fmt(latest.full.after.rt[2])} s` : ""} at 500 Hz.</p>` : ""}
    ${warning ? `<p class="warn">${escapeHtml(warning)}</p>` : ""}
    ${note ? `<p class="warn">${escapeHtml(note)}</p>` : ""}
    ${treated ? treatmentTable() : ""}
    <h2>Room</h2>
    <p>${{ 4: "Meeting room (speech)", 5: "Home theatre", 6: "Classroom (speech)" }[state.k]} · ${room.width} m wide × ${room.length} m long × ${room.height} m high ·
      volume ${fmt(before.volume)} m³ · total surface ${fmt(before.surface)} m²${riserSize(room, state.riser).depth ? ` · riser at the back: ${riserSize(room, state.riser).steps.length} step(s), ${fmt(riserSize(room, state.riser).depth)} m deep, ${fmt(riserSize(room, state.riser).height)} m high` : ""}${hasCurtain(state.after) || hasCurtain(state.before) ? ` · curtain ${Math.round(state.open * 100)}% open` : ""}</p>
    <div class="pictures">${roomPictures()}</div>
    <p class="small">Items attached to the ceiling are shown see-through.</p>
    <h2>Materials: before</h2>${materialTable(state.before)}
    ${treated ? `<h2>Materials: after</h2>${materialTable(state.after)}` : ""}
    <p class="small">Columns 125 to 4k are absorption coefficients α at each frequency (Hz).</p>
    <section class="keep">
      <h2>Results by frequency</h2>
      <p class="small">Blue dashed: before · ${treated ? "orange: after · " : ""}grey dashed and band: recommended (±20%)</p>
      <svg class="graph" viewBox="0 0 ${chart.clientWidth || 700} 280">${chart.innerHTML}</svg>
      <table>${$("table").innerHTML}</table>
    </section>
    <section class="keep"><h2>Notes</h2>${field("notes") ? `<p class="notes">${escapeHtml(field("notes"))}</p>` : `<div class="write-space"></div>`}</section>
    <section class="keep">
      <h2>Method and limits</h2>
      <p>Formula: ${method === "eyring" ? "Eyring" : "Sabine"} (${state.choice === "auto" ? "chosen automatically" : "chosen by the author"}).
        The ${treated ? "treated " : ""}room absorbs ${Math.round(mean * 100)}% on average at 500 Hz.</p>
      <p>These are calculated estimates, not measurements. Rectangular rooms only; air absorption, furniture and the screen are not counted. People are counted only in the “with people” figures, as an added estimate per seated adult.
        Absorption coefficients were collected from mixed sources and have not been verified. Check manufacturer data before design work.</p>
    </section>`;
}

$("reportOpen").addEventListener("click", () => {
  if (!$("r_date").value) $("r_date").value = today();
  $("reportForm").showModal();
});
$("reportClose").addEventListener("click", () => $("reportForm").close());
$("reportPrint").addEventListener("click", () => {
  $("reportForm").close();
  window.print();
});

// Also covers the browser's own Print command. The title becomes the suggested PDF file name.
const pageTitle = document.title;
window.addEventListener("beforeprint", () => {
  buildReport();
  document.title = ["RT60 report", field("project"), field("roomName")].filter(Boolean).join(" - ");
});
window.addEventListener("afterprint", () => (document.title = pageTitle));
