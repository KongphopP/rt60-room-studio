// Orthographic 3D view of the room, drawn as SVG polygons.
// Each surface: outward normal, and a point for (u, v) in [0,1]² at half-sizes a, b, c.
const FACES = {
  floor:   { n: [0, 0, -1], at: (u, v, a, b, c) => [a * (2 * u - 1), b * (2 * v - 1), -c] },
  ceiling: { n: [0, 0, 1],  at: (u, v, a, b, c) => [a * (2 * u - 1), b * (2 * v - 1), c] },
  back:    { n: [0, 1, 0],  at: (u, v, a, b, c) => [a * (2 * u - 1), b, c * (2 * v - 1)] },
  front:   { n: [0, -1, 0], at: (u, v, a, b, c) => [a * (1 - 2 * u), -b, c * (2 * v - 1)] },
  right:   { n: [1, 0, 0],  at: (u, v, a, b, c) => [a, b * (1 - 2 * u), c * (2 * v - 1)] },
  left:    { n: [-1, 0, 0], at: (u, v, a, b, c) => [-a, b * (2 * u - 1), c * (2 * v - 1)] },
};

const rad = (d) => (d * Math.PI) / 180;

// How directly the camera sees the inside of a surface (> 0 means visible).
function facing(key, view) {
  const [nx, ny, nz] = FACES[key].n;
  const depth = nx * Math.sin(rad(view.turn)) + ny * Math.cos(rad(view.turn));
  return depth * Math.cos(rad(view.tilt)) - nz * Math.sin(rad(view.tilt));
}

// Turn the camera so that the requested surface is clearly visible.
function viewFor(key, view) {
  if (key === "floor") return { ...view, tilt: 30 };
  if (key === "ceiling") return { ...view, tilt: -30 };
  if (facing(key, view) > 0.35) return view;
  return { ...view, turn: { back: 35, front: 215, right: 55, left: -55 }[key] };
}

// Where each door sits on its wall, as fractions of the wall. Placed towards the back, away from the screen,
// with further doors on the same wall beside the first. A door where the riser is stands on top of it.
function doorPlaces(room, doors, riser) {
  const list = doorList(doors), next = {};
  return list.map((door) => {
    const size = doorSize(room, door);
    const width = size.width / size.wallLength;
    // The space at the wall's end and between doors shrinks on a nearly full wall.
    const same = list.filter((d) => d.wall === door.wall);
    const free = Math.max(0, 1 - same.reduce((sum, d) => sum + doorSize(room, d).width / size.wallLength, 0));
    const margin = Math.min(0.06, free), gap = Math.min(0.03, (free - margin) / Math.max(1, same.length - 1));
    const offset = next[door.wall] ?? margin;
    next[door.wall] = offset + width + gap;
    const start = door.wall === "left" ? Math.max(0, 1 - offset - width) : Math.min(offset, 1 - width);
    // Distances from the back wall that the door covers; it stands on the highest step under it.
    const [from, to] = door.wall === "left" ? [(1 - start - width) * room.length, (1 - start) * room.length]
      : door.wall === "right" ? [start * room.length, (start + width) * room.length]
      : door.wall === "back" ? [0, 0.01] : [room.length, room.length];
    const base = Math.max(0, ...riserSize(room, riser).steps.filter((s) => s.near < to && s.far > from).map((s) => s.top)) / room.height;
    const height = Math.min(size.height / room.height, 1 - base);
    return { wall: door.wall, material: door.material, start, end: start + width, width, height, base };
  });
}

// Boxes are [centre u, centre v, width, height] in metres on the surface.
const overlaps = (a, b) => Math.abs(a[0] - b[0]) < (a[2] + b[2]) / 2 - 0.001 && Math.abs(a[1] - b[1]) < (a[3] + b[3]) / 2 - 0.001;

// The free spot nearest to the wanted one, or null. Only edges of other items need to be tried.
function freeSpot([u, v, w, h], taken, lu, lv) {
  if (!taken.some((t) => overlaps([u, v, w, h], t))) return [u, v, w, h];
  for (const gap of [0.1, 0]) {
    const spots = (size, length, at, i) => [at, size / 2, length - size / 2,
      ...taken.flatMap((t) => [t[i] - (t[i + 2] + size) / 2 - gap, t[i] + (t[i + 2] + size) / 2 + gap])]
      .filter((c) => c >= size / 2 - 0.001 && c <= length - size / 2 + 0.001);
    let best = null, cost = Infinity;
    const ys = spots(h, lv, v, 1);
    for (const x of spots(w, lu, u, 0)) {
      for (const y of ys) {
        const c = Math.abs(x - u) + 3 * Math.abs(y - v); // prefer sliding sideways to changing height
        if (c < cost && !taken.some((t) => overlaps([x, y, w, h], t))) [best, cost] = [[x, y, w, h], c];
      }
    }
    if (best) return best;
  }
  return null;
}

// Positions of the attached items on one surface, kept clear of each other, the door and the screen.
// "crowded" means something had to be drawn overlapping because there is no free space left.
function layoutSurface(room, finish, key, doors, use, riser) {
  const lu = key === "left" || key === "right" ? room.length : room.width;
  const flat = key === "floor" || key === "ceiling";
  const lv = flat ? room.length : room.height;
  const within = (c, size, length) => Math.max(size / 2, Math.min(c, length - size / 2));
  const taken = [];
  // Keep clear of the riser: the floor under it and the bottom of the walls beside it.
  const { steps, depth, height } = riserSize(room, riser);
  if (depth) {
    if (key === "floor") taken.push([lu / 2, lv - depth / 2, lu, depth]);
    if (key === "back") taken.push([lu / 2, height / 2, lu, height]);
    for (const s of steps) {
      if (key === "left") taken.push([lu - (s.near + s.far) / 2, s.top / 2, s.depth, s.top]);
      if (key === "right") taken.push([(s.near + s.far) / 2, s.top / 2, s.depth, s.top]);
    }
  }
  const stepBoxes = taken.length; // everything listed so far is the riser
  for (const d of doorPlaces(room, doors, riser)) {
    if (d.wall === key) taken.push([((d.start + d.end) / 2) * lu, (d.base + d.height / 2) * lv, d.width * lu, d.height * lv]);
  }
  if (key === "front") {
    const [sw, sh, sv] = screenSize(room, use);
    taken.push([lu / 2, sv, sw, sh]);
  }
  // Fixed positions were set for the demo room: move them in proportion. Heights on a wall stay in real metres.
  const fit = ([cu, cv, bw, bh]) => {
    const ru = key === "left" || key === "right" ? DEMO_ROOM.length : DEMO_ROOM.width;
    const w = Math.min(bw, lu), h = Math.min(bh, lv);
    return [within((cu * lu) / ru, w, lu), within(flat ? (cv * lv) / DEMO_ROOM.length : cv, h, lv), w, h];
  };
  const pieces = [];
  let crowded = false;
  const place = (material, wanted, behind, curtain) => {
    // A curtain on a wall stays where its window is; the riser is drawn in front of its lower part.
    const obstacles = !flat && isCurtain(material) ? taken.slice(stepBoxes) : taken;
    let spot = freeSpot(wanted, obstacles, lu, lv);
    // A floor or ceiling item that does not fit is turned, or made shorter and wider with the same area.
    if (!spot && flat) {
      const [u, v, w, h] = wanted, clear = lv - (key === "floor" ? depth : 0);
      for (const [bw, bh] of [[h, w], [(w * h) / clear, clear]]) {
        if (bw > lu + 0.001 || bh > lv + 0.001) continue;
        spot = freeSpot([within(u, bw, lu), within(v, bh, lv), bw, bh], taken, lu, lv);
        if (spot) break;
      }
    }
    if (!spot) crowded = true;
    const box = spot || wanted;
    taken.push(box);
    pieces.push({ material, box, behind, curtain });
  };
  const { patches } = finish[key];
  for (const patch of patches.filter((p) => p.boxes)) {
    const behind = isCurtain(patch.material) && patch.behind?.boxes
      ? { material: patch.behind.material, boxes: patch.behind.boxes.map(fit) } : null;
    for (const box of patch.boxes.map(fit)) if (box[2] > 0 && box[3] > 0) place(patch.material, box, behind, patch.curtain);
  }
  // Items without a fixed position start side by side, then move if something is already there.
  const loose = patches.filter((p) => !p.boxes).flatMap((p) => Array.from({ length: Math.min(p.n, 20) }, () => p));
  const gap = (lu - loose.reduce((sum, p) => sum + p.w, 0)) / (loose.length + 1);
  let u = Math.max(0, gap);
  for (const p of loose) {
    const w = Math.min(p.w, lu), h = Math.min(p.h, lv);
    const centre = flat ? lv / 2 : within(1.5, h, lv);
    if (w > 0 && h > 0) place(p.material, [within(u + w / 2, w, lu), centre, w, h], null, p.curtain);
    u += w + Math.max(0, gap);
  }
  return { pieces, crowded };
}

function drawRoom(svg, { room, finish, view, selected, doors, k: use, open, ghostCeiling, riser }) {
  const a = room.width / 2, b = room.length / 2, c = room.height / 2;
  const t = rad(view.turn), p = rad(view.tilt);
  const flat = ([x, y, z]) => [
    x * Math.cos(t) - y * Math.sin(t),
    -(z * Math.cos(p) + (x * Math.sin(t) + y * Math.cos(t)) * Math.sin(p)),
  ];
  const corners = [-a, a].flatMap((x) => [-b, b].flatMap((y) => [-c, c].map((z) => flat([x, y, z]))));
  // Scale depends only on room size and tilt, so the room does not pulse while rotating.
  const floorRadius = Math.hypot(a, b), tilt = Math.abs(p);
  const k = Math.min(285 / floorRadius, 172 / (floorRadius * Math.sin(tilt) + c * Math.cos(tilt)));
  const project = (pt) => { const [x, y] = flat(pt); return [300 + x * k, 200 + y * k]; };
  const quad = (key, u0, u1, v0 = 0, v1 = 1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
    .map(([u, v]) => project(FACES[key].at(u, v, a, b, c)).join(",")).join(" ");
  // One pattern per surface and material, mapped onto the surface plane so it follows the perspective.
  let defs = "";
  const made = new Set();
  const fill = (key, material) => {
    const family = familyOf(material), id = `tx-${key}-${family}`;
    if (!made.has(id)) {
      made.add(id);
      const origin = project(FACES[key].at(0, 0, a, b, c));
      const flatFace = key === "floor" || key === "ceiling";
      const lengthU = key === "left" || key === "right" ? room.length : room.width;
      const lengthV = flatFace ? room.length : room.height;
      const u = project(FACES[key].at(1, 0, a, b, c)).map((n, i) => (n - origin[i]) / lengthU);
      const v = project(FACES[key].at(0, 1, a, b, c)).map((n, i) => (n - origin[i]) / lengthV);
      defs += texturePattern(id, family, `matrix(${u[0]} ${u[1]} ${v[0]} ${v[1]} ${origin[0]} ${origin[1]})`);
    }
    return `url(#${id})`;
  };

  const areas = surfaceAreas(room);
  // A material between u0..u1, v0..v1. Curtains are drawn as two halves that slide apart.
  const piece = (key, material, u0, u1, v0, v1) => {
    const one = (from, to) => `<polygon points="${quad(key, from, to, v0, v1)}" fill="${fill(key, material)}" stroke="#1d1d1f" stroke-width="2"/>`;
    if (!isCurtain(material) || !open) return one(u0, u1);
    const half = ((u1 - u0) * curtainCover(open)) / 2;
    return one(u0, u0 + half) + one(u1 - half, u1);
  };
  const extent = (key) => [
    key === "left" || key === "right" ? room.length : room.width,
    key === "floor" || key === "ceiling" ? room.length : room.height,
  ];
  const boxQuad = (key, [cu, cv, bw, bh]) => {
    const [lu, lv] = extent(key), clamp = (n) => Math.max(0, Math.min(1, n));
    return quad(key, clamp((cu - bw / 2) / lu), clamp((cu + bw / 2) / lu), clamp((cv - bh / 2) / lv), clamp((cv + bh / 2) / lv));
  };
  const places = doorPlaces(room, doors, riser);
  const drawDoor = ({ wall, material, start, end, width, height, base }) => {
    const glazed = MATERIALS[material][3] === "glass";
    const [kx, ky] = project(FACES[wall].at(end - width * 0.15, base + height * 0.48, a, b, c));
    return `<polygon points="${quad(wall, start, end, base, base + height)}" fill="${glazed ? "#a9d3e6" : "#8a5a36"}" stroke="${glazed ? "#4d6b7a" : "#3f2715"}" stroke-width="3"/>` +
      `<polygon points="${quad(wall, start + width * 0.15, end - width * 0.28, base + height * 0.1, base + height * 0.9)}" fill="none" stroke="${glazed ? "#ffffff" : "#b98a62"}" stroke-width="2"/>` +
      `<circle cx="${kx}" cy="${ky}" r="4" fill="#f1d27a" stroke="#3f2715"/>`;
  };
  const visible = Object.keys(FACES).filter((key) => facing(key, view) > 0.02);
  // Seen from above the ceiling is hidden; on request its attached items float there, see-through.
  const ghost = ghostCeiling && !visible.includes("ceiling");
  let out = "", floating = "";
  for (const key of ghost ? [...visible, "ceiling"] : visible) {
    const { base, patches } = finish[key];
    const hidden = ghost && key === "ceiling", start = out.length;
    if (!hidden) {
      out += `<g data-surface="${key}"><polygon points="${quad(key, 0, 1)}" fill="${fill(key, isCurtain(base) ? "concrete" : base)}" stroke="var(--edge)" stroke-width="1.5"/>`;
      if (isCurtain(base)) out += piece(key, base, 0, 1, 0, 1);
      if (finish[key].curtain) out += piece(key, finish[key].curtain, 0, 1, 0, 1);
      const shade = key === "floor" || key === "ceiling" ? 0 : key === "back" || key === "front" ? 0.05 : 0.12;
      out += `<polygon points="${quad(key, 0, 1)}" fill="var(--text)" opacity="${shade}"/>`;
    }
    // Each extra material is drawn as separate panels whose total size matches its share of the surface.
    const [lu, lv] = extent(key);
    for (const { material, box: [cu, cv, bw, bh], behind, curtain } of layoutSurface(room, finish, key, doors, use, riser).pieces) {
      if (behind) {
        for (const box of behind.boxes) out += `<polygon points="${boxQuad(key, box)}" fill="${fill(key, behind.material)}" stroke="#1d1d1f" stroke-width="2"/>`;
      }
      const sides = [(cu - bw / 2) / lu, (cu + bw / 2) / lu, (cv - bh / 2) / lv, (cv + bh / 2) / lv];
      out += piece(key, material, ...sides);
      if (curtain) out += piece(key, curtain, ...sides);
    }
    if (key === "front") {
      const [sw, sh, sv] = screenSize(room, use);
      out += `<polygon points="${boxQuad(key, [room.width / 2, sv, sw, sh])}" fill="${use === 6 ? "#fbfbfd" : "#16161a"}" stroke="#8e8e93" stroke-width="${use === 6 ? 5 : 3}"/>`;
    }
    for (const place of places) if (place.wall === key) out += drawDoor(place);
    if (hidden) {
      floating = out.slice(start);
      out = out.slice(0, start);
    } else out += "</g>";
  }
  if (view.tilt > 0) {
    const sin = Math.sin(t), cos = Math.cos(t);
    const depth = ([x, y, z]) => -Math.cos(p) * (x * sin + y * cos) + z * Math.sin(p);
    const faces = [];
    // The riser: top, front and both ends of each step, farthest step first, under the furniture.
    const raised = riserSize(room, riser);
    const cover = raised.depth && fill("floor", riserMaterial(riser, finish));
    const middle = (s) => depth([0, b - (s.near + s.far) / 2, 0]);
    for (const s of [...raised.steps].sort((m, n) => middle(m) - middle(n))) {
      const y0 = b - s.far, y1 = b - s.near, z1 = -c + s.top;
      for (const [normal, corner, shade] of [
        [[0, -1, 0], [[-a, y0, -c], [a, y0, -c], [a, y0, z1], [-a, y0, z1]], 0.22],
        [[-1, 0, 0], [[-a, y0, -c], [-a, y1, -c], [-a, y1, z1], [-a, y0, z1]], 0.32],
        [[1, 0, 0], [[a, y0, -c], [a, y1, -c], [a, y1, z1], [a, y0, z1]], 0.32],
        [[0, 0, 1], [[-a, y0, z1], [a, y0, z1], [a, y1, z1], [-a, y1, z1]], 0],
      ]) {
        if (depth(normal) <= 0) continue;
        const points = corner.map((pt) => project(pt).join(",")).join(" ");
        out += `<g pointer-events="none"><polygon points="${points}" fill="${cover}" stroke="#1d1d1f" stroke-width="1.5"/>` +
          `<polygon points="${points}" fill="#000" opacity="${shade}"/></g>`;
      }
    }
    const boxes = furniture(room, use, raised.steps);
    const centreOf = ([x0, x1, y0, y1, z0, z1]) => depth([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]);
    boxes.forEach((box, index) => {
      const [x0, x1, y0, y1, z0, z1, colour] = box;
      const at = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
      // A leg is drawn just before the top resting on it, or its near end would show through that top.
      const top = boxes.find((o) => o[4] === z1 && o[0] <= x0 && o[1] >= x1 && o[2] <= y0 && o[3] >= y1);
      const centre = top ? centreOf(top) - 1e-6 : centreOf(box);
      for (const [normal, ids, light] of [
        [[0, 0, 1], [4, 5, 7, 6], 0.18], [[1, 0, 0], [1, 3, 7, 5], 0], [[-1, 0, 0], [0, 4, 6, 2], 0],
        [[0, 1, 0], [2, 6, 7, 3], -0.12], [[0, -1, 0], [0, 1, 5, 4], -0.12],
      ]) {
        if (depth(normal) <= 0) continue;
        const points = ids.map((i) => project(at(i)).join(",")).join(" ");
        const shade = light ? `<polygon points="${points}" fill="${light > 0 ? "#fff" : "#000"}" opacity="${Math.abs(light)}"/>` : "";
        faces.push({ centre, index, svg: `<polygon points="${points}" fill="${colour}"/>${shade}` });
      }
    });
    faces.sort((m, n) => m.centre - n.centre || m.index - n.index);
    out += `<g pointer-events="none">${faces.map((f) => f.svg).join("")}</g>`;
  }
  if (floating) out += `<g opacity="0.55" pointer-events="none">${floating}</g>`;
  for (const key of visible.filter((k) => facing(k, view) > 0.2)) {
    const [x, y] = project(FACES[key].at(0.5, key === "floor" ? 0.93 : key === "ceiling" ? 0.5 : 0.88, a, b, c));
    const name = SURFACES.find(([k]) => k === key)[1];
    out += `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" pointer-events="none">${name}</text>`;
  }
  // A door on a wall facing the camera is hidden, so show its outline.
  for (const { wall, start, end, height, base } of places) {
    if (!visible.includes(wall)) out += `<polygon points="${quad(wall, start, end, base, base + height)}" fill="#8a5a36" fill-opacity="0.18" stroke="#8a5a36" stroke-width="2.5" pointer-events="none"/>`;
  }
  // Edges of the whole box, so the near (hidden) walls are still readable.
  for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) {
    if (i & bit) continue;
    const [p1, p2] = [corners[i], corners[i | bit]];
    out += `<line x1="${300 + p1[0] * k}" y1="${200 + p1[1] * k}" x2="${300 + p2[0] * k}" y2="${200 + p2[1] * k}" stroke="var(--edge)" stroke-dasharray="3 5" pointer-events="none"/>`;
  }
  if (visible.includes(selected)) out += `<polygon points="${quad(selected, 0, 1)}" fill="none" stroke="var(--text)" stroke-width="3" stroke-linejoin="round" pointer-events="none"/>`;
  svg.innerHTML = `<defs>${defs}</defs>${out}`;
}
