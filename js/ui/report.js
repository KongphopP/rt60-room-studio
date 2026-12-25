// Printable report. The browser's print window saves it as a PDF; nothing is sent anywhere.
const field = (id) => $(`r_${id}`).value.trim();
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const row = (cells, tag = "td") => `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join("")}</tr>`;

// Still pictures of the 3D view. The second angle is from the opposite side, so all four walls appear.
// Pattern ids are renamed so the pictures do not clash with each other or with the live view.
function roomPicture(finish, turn, prefix) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const view = { ...state.view, turn };
  drawRoom(svg, { room: state.room, finish, view, selected: null, doors: state.doors, k: state.k, open: state.open, riser: state.riser, ghostCeiling: true });
  const walls = SURFACES.filter(([key]) => key !== "floor" && key !== "ceiling" && facing(key, view) > 0.02);
  const names = walls.map(([, name]) => name).join(" and ");
  const caption = names.charAt(0) + names.slice(1).toLowerCase();
  return `<figure><svg viewBox="0 20 600 360">${svg.innerHTML.replace(/\btx-/g, `${prefix}-tx-`)}</svg><figcaption>${caption}</figcaption></figure>`;
}

// One string per printed row: before and after of a view, or both views when nothing is treated.
function pictureRows() {
  const views = [state.view.turn, state.view.turn + 180].map((turn, i) =>
    roomPicture(state.before, turn, `b${i}`) + (latest.treated ? roomPicture(state.after, turn, `a${i}`) : ""));
  return latest.treated ? views : [views.join("")];
}

// The graph is drawn again at page width: a copy of the on-screen one prints huge from a phone.
function printChart() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const { before, after, target, treated } = latest;
  drawChart(before.rt, treated ? after.rt : before.rt.map(() => null), target, svg, 820);
  return `<svg class="graph" viewBox="0 0 820 280">${svg.innerHTML}</svg>`;
}

// Every part of every surface, with the same areas the calculation uses (open curtains, door).
function surfaceParts(finish) {
  const { areas, riserArea } = roomShape(state.room, state.riser);
  const doors = openings(state.room, state.doors);
  const actual = openCurtains(areas, finish, state.open, doors);
  const parts = SURFACES.flatMap(([key]) => {
    const { base, patches } = actual[key];
    const bare = Math.max(0, areas[key] - doorAreaOn(doors, key) - patches.reduce((sum, p) => sum + p.area, 0));
    return [{ material: base, area: bare }, ...patches, ...doors.filter((d) => d.wall === key)]
      .filter((p) => p.area > 0.005)
      .map(({ material, over, area }) => ({ surface: key, material, over, area }));
  });
  if (riserArea) parts.push({ surface: "riser", material: riserMaterial(state.riser, finish), area: riserArea });
  return parts;
}

// Areas side by side (bold where they change), then each material's coefficients listed once.
function materialTables(treated) {
  const lines = compareAreas(...[state.before, ...(treated ? [state.after] : [])].map(surfaceParts));
  const name = (key) => escapeHtml(MATERIALS[key][0]);
  const areaRows = lines.map(({ surface, material, over, areas }) => {
    const changed = treated && Math.abs(areas[0] - areas[1]) > 0.005;
    const cells = [surface === "riser" ? "Riser" : label(surface), name(material) + (over ? ` (over ${name(over)})` : ""),
      ...areas.map((a) => (a ? fmt(a) : "–"))];
    return `<tr${changed ? ' class="changed"' : ""}>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
  });
  const materials = [...new Set(lines.map((l) => l.material))];
  return `
    <h2>Surface areas (m²)${treated ? ", changes in bold" : ""}</h2>
    <table class="mat"><thead>${row(["Surface", "Material", ...(treated ? ["Before", "After"] : ["Area"])], "th")}</thead><tbody>${areaRows.join("")}</tbody></table>
    <h2>Absorption coefficients α by frequency (Hz)</h2>
    <table class="coef"><thead>${row(["Material", ...BANDS.map(bandName)], "th")}</thead><tbody>${materials.map((m) => row([name(m), ...MATERIALS[m][2].map((v) => v.toFixed(2))])).join("")}</tbody></table>`;
}

// What the treatment consists of, for the summary.
function treatmentTable() {
  const { areas } = roomShape(state.room, state.riser);
  const rows = treatmentList(areas, state.before, state.after, openings(state.room, state.doors));
  if (!rows.length) return "<p>No material was added. See the material tables for what changed.</p>";
  const name = (key) => MATERIALS[key][0];
  return `<table class="mat"><thead>${row(["Surface", "Material", "Area (m²)", "Pieces"], "th")}</thead><tbody>${rows.map((r) => row([
    label(r.key),
    escapeHtml(name(r.material) + (r.over ? ` (over ${name(r.over)})` : r.replaces ? ` (replaces ${name(r.replaces)})` : "")),
    fmt(r.area), r.pieces ?? "whole surface",
  ])).join("")}</tbody></table>`;
}

// Page 1 answers, page 2 shows the room, page 3 holds the figures behind it.
// The last block must not be a "keep": Safari can drop an unsplittable block at the end of the report.
function buildReport() {
  if (!latest) return ($("report").innerHTML = "<p>Enter room and door sizes greater than 0.</p>");
  const { room } = state;
  const { method, before, after, target, mean, warning, note, treated } = latest;
  const by = { client: "for ", author: "by " };
  const roomName = field("roomName");
  const meta = [roomName ? "Room acoustics report" : "",
    ...["project", "client", "author", "date"].map((id) => field(id) && (by[id] || "") + field(id))]
    .filter(Boolean).map(escapeHtml).join(" · ");
  const low = target[2] * 0.8, high = target[2] * 1.2, a = treated ? after.rt[2] : before.rt[2];
  const range = `${fmt(low)}–${fmt(high)} s`, when = treated ? "After treatment" : "Before treatment";
  const verdictLine = warning ? `${when}: not reliable. Recommended range ${range}.` : {
    high: `${when} the room is ${treated ? "still " : ""}too reverberant. Recommended range ${range}.`,
    low: `${when} the room is too dry. Recommended range ${range}.`,
    ok: `${when} the room is within the recommended range, ${range}.`,
    "": `${when}: cannot be calculated.`,
  }[verdict(a, target[2])];
  const riser = riserSize(room, state.riser);
  const [firstRow, ...otherRows] = pictureRows();
  const columns = treated ? '<div class="pictures heads"><b class="before">Before</b><b class="after">After</b></div>' : "";

  $("report").innerHTML = `
    <h1>${escapeHtml(roomName || "Room acoustics report")}</h1>
    ${meta ? `<p class="meta">${meta}</p>` : ""}
    <p class="kind">Reverberation time (RT60) at 500 Hz</p>
    <p class="hero"><span class="before">${fmt(before.rt[2])}${treated ? "" : " s"}</span>${treated ? ` → <span class="after">${fmt(after.rt[2])} s</span>` : ""}</p>
    <p class="answer">${verdictLine}</p>
    ${latest.full ? `<p>With ${latest.people} people seated: ${fmt(latest.full.before.rt[2])} s${treated ? ` → ${fmt(latest.full.after.rt[2])} s` : ""}.</p>` : ""}
    ${warning ? `<p class="warn">${escapeHtml(warning)}</p>` : ""}
    ${note ? `<p class="warn">${escapeHtml(note)}</p>` : ""}
    ${treated ? `<h2>What to add</h2>${treatmentTable()}` : ""}
    <section class="keep">
      <h2>${treated ? "Before and after, by frequency" : "By frequency"}</h2>
      <p class="small">Blue dashed: before · ${treated ? "orange: after · " : ""}grey dashed and band: recommended (±20%)</p>
      ${printChart()}
    </section>
    <section class="page">
      <section class="keep">
        <h2>The room</h2>
        <p>${{ 4: "Meeting room (speech)", 5: "Home theatre", 6: "Classroom (speech)" }[state.k]} · ${room.width} m wide × ${room.length} m long × ${room.height} m high ·
          volume ${fmt(before.volume)} m³ · total surface ${fmt(before.surface)} m²${riser.depth ? ` · riser at the back: ${riser.steps.length} step(s), ${fmt(riser.depth)} m deep, ${fmt(riser.height)} m high` : ""}${hasCurtain(state.after) || hasCurtain(state.before) ? ` · curtain ${Math.round(state.open * 100)}% open` : ""}</p>
        ${columns}
        <div class="pictures">${firstRow}</div>
      </section>
      ${otherRows.map((pictures) => `<section class="keep"><div class="pictures">${pictures}</div></section>`).join("")}
      <p class="small">Items attached to the ceiling are shown see-through.</p>
      <section class="keep"><h2>Results</h2><table>${$("table").innerHTML}</table></section>
    </section>
    <section class="page">
      ${materialTables(treated)}
      <section class="keep"><h2>Notes</h2>${field("notes") ? `<p class="notes">${escapeHtml(field("notes"))}</p>` : `<div class="write-space"></div>`}</section>
      <section>
        <h2>Method and limits</h2>
        <p class="fine">Formula: ${method === "eyring" ? "Eyring" : "Sabine"} (${state.choice === "auto" ? "chosen automatically" : "chosen by the author"}).
          The ${treated ? "treated " : ""}room absorbs ${Math.round(mean * 100)}% on average at 500 Hz.
          These are calculated estimates, not measurements. Rectangular rooms only; air absorption, furniture and the screen are not counted. People are counted only in the “with people” figures, as an added estimate per seated adult.
          Absorption coefficients were collected from mixed sources and have not been verified. Check manufacturer data before design work.</p>
      </section>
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
