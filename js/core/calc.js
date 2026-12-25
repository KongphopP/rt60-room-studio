// Pure calculation functions (same formulas as the original spreadsheet).
const SURFACES = [
  ["ceiling", "Ceiling"], ["floor", "Floor"],
  ["front", "Front wall"], ["back", "Back wall"],
  ["left", "Left wall"], ["right", "Right wall"],
];

function surfaceAreas({ width: w, length: l, height: h }) {
  return { ceiling: w * l, floor: w * l, front: w * h, back: w * h, left: l * h, right: l * h };
}

// A riser is a raised floor across the full width at the back of the room, in up to MAX_STEPS steps.
// Step 1 is nearest the screen; each step's height is how much it rises above the one before it.
const MAX_STEPS = 3;
const NO_RISER = { steps: [], material: "" };

// Steps kept within the room, as distances from the back wall (near, far) and height above the floor (top).
function riserSize(room, riser = NO_RISER) {
  let depthLeft = room.length * 0.8, top = 0;
  const kept = [];
  for (const step of riser.steps) {
    const depth = Math.max(0, Math.min(step.depth, depthLeft));
    const next = Math.min(top + Math.max(0, step.height), room.height * 0.5);
    if (!depth || !next) continue;
    [depthLeft, top] = [depthLeft - depth, next];
    kept.push({ depth, top });
  }
  const depth = kept.reduce((sum, s) => sum + s.depth, 0);
  let edge = depth; // walk from the front of the riser back to the wall
  const steps = kept.map((s) => ({ ...s, far: edge, near: (edge -= s.depth) }));
  return { steps, depth, height: top };
}

// Volume and areas with the riser taken into account. The floor is then the lower floor only;
// the tops and front faces of the steps are counted as their own surface.
function roomShape(room, riser) {
  const { steps, depth, height } = riserSize(room, riser);
  const side = steps.reduce((sum, s) => sum + s.depth * s.top, 0); // area the riser covers on each side wall
  const areas = surfaceAreas(room);
  areas.floor -= room.width * depth;
  areas.back -= room.width * height;
  areas.left -= side;
  areas.right -= side;
  const riserArea = room.width * (depth + height);
  const surface = Object.values(areas).reduce((a, b) => a + b, 0) + riserArea;
  const volume = room.width * room.length * room.height - room.width * side;
  return { areas, riserArea, surface, volume };
}

// The door has its own coefficients. It is never larger than the wall it is on.
function doorSize(room, door) {
  const wallLength = door.wall === "left" || door.wall === "right" ? room.length : room.width;
  return { wallLength, width: Math.min(door.width, wallLength * 0.8), height: Math.min(door.height, room.height) };
}

// A room can have no door, one door or a list of them.
const doorList = (doors) => [].concat(doors || []);
const openings = (room, doors) => doorList(doors).map((door) => {
  const size = doorSize(room, door);
  return { wall: door.wall, area: size.width * size.height, material: door.material };
});
const doorAreaOn = (doors, key) => doorList(doors).reduce((sum, d) => sum + (d.wall === key ? d.area : 0), 0);

// One line per surface and material for the report: its area in each room given, pieces added up.
function compareAreas(...rooms) {
  const lines = new Map();
  rooms.forEach((parts, i) => parts.forEach(({ surface, material, over, area }) => {
    const id = [surface, material, over].join();
    if (!lines.has(id)) lines.set(id, { surface, material, over, areas: rooms.map(() => 0) });
    lines.get(id).areas[i] += area;
  }));
  const order = [...SURFACES.map(([key]) => key), "riser"];
  return [...lines.values()].sort((a, b) => order.indexOf(a.surface) - order.indexOf(b.surface));
}

// An open curtain is gathered to a quarter of its closed area.
const GATHERED = 0.25;
const curtainCover = (open) => 1 - (1 - GATHERED) * open;

// The finish as it is with curtains opened by `open` (0 = closed, 1 = fully open).
// Uncovered area shows the window behind the curtain, if any, otherwise the surface material.
// A `curtain` set on glass covers exactly that glass: the glass is exposed as the curtain gathers.
function openCurtains(areas, finish, open, doors) {
  return Object.fromEntries(SURFACES.map(([key]) => {
    let { base, patches, curtain } = finish[key];
    const cloth = base;
    const used = patches.reduce((sum, p) => sum + p.area, 0) + doorAreaOn(doors, key);
    if (isCurtain(base)) { // a whole-surface curtain hangs in front of concrete
      patches = [...patches, { material: cloth, area: Math.max(0, areas[key] - used) }];
      base = "concrete";
    } else if (curtain) { // over a whole glass wall
      patches = [...patches, { material: curtain, area: Math.max(0, areas[key] - used), over: base }]; // gathered below
    }
    patches = patches.flatMap((p) => {
      if (p.curtain) {
        const area = p.area * curtainCover(open);
        return [{ material: p.curtain, area, over: p.material }, { material: p.material, area: p.area - area }];
      }
      if (!isCurtain(p.material)) return [p];
      const gathered = { ...p, area: p.area * curtainCover(open) };
      return p.behind ? [gathered, { material: p.behind.material, area: p.behind.area * open }] : [gathered];
    });
    return [key, { base, patches }];
  }));
}

const hasCurtain = (finish) => Object.values(finish).some((s) => s.curtain || isCurtain(s.base) || s.patches.some((p) => p.curtain || isCurtain(p.material)));

// Total absorption A (m² sabins) per band. Patches replace part of the base material.
function absorption(areas, finish, doors, extra = []) {
  const totals = BANDS.map(() => 0);
  const overflow = [];
  for (const [key] of SURFACES) {
    const { base, patches } = finish[key];
    const patched = patches.reduce((sum, p) => sum + p.area, 0);
    const doorArea = doorAreaOn(doors, key);
    if (patched + doorArea > areas[key] + 1e-9) overflow.push(key);
    const parts = [...patches, { material: base, area: Math.max(0, areas[key] - patched - doorArea) }, ...doorList(doors).filter((d) => d.wall === key)];
    for (const part of parts) {
      MATERIALS[part.material][2].forEach((alpha, i) => (totals[i] += part.area * alpha));
    }
  }
  for (const part of extra) MATERIALS[part.material][2].forEach((alpha, i) => (totals[i] += part.area * alpha));
  return { totals, overflow };
}

// Most w × h pieces that fit in a W × H space without overlapping.
// `turn` also tries one block of pieces rotated by 90°, for floors and ceilings.
function capacity(W, H, w, h, turn) {
  const count = (length, size) => Math.floor(length / size + 1e-9);
  let best = count(W, w) * count(H, h);
  if (!turn) return best;
  for (const [a, b] of [[w, h], [h, w]]) {
    for (let i = 0; i <= count(W, a); i++) best = Math.max(best, i * count(H, b) + count(W - i * a, b) * count(H, a));
    for (let i = 0; i <= count(H, b); i++) best = Math.max(best, i * count(W, a) + count(W, b) * count(H - i * b, a));
  }
  return best;
}

// Surfaces whose attached pieces are too wide, too tall or too many to be mounted side by side,
// and walls whose doors are wider together than the wall.
function misfits(room, finish, riser, doors) {
  const { depth, height } = riserSize(room, riser);
  return SURFACES.map(([key]) => key).filter((key) => {
    const flat = key === "floor" || key === "ceiling";
    const W = key === "left" || key === "right" ? room.length : room.width;
    const H = flat ? room.length - (key === "floor" ? depth : 0) : room.height - (key === "back" ? height : 0);
    const doorWidths = doorList(doors).reduce((sum, d) => sum + (d.wall === key ? doorSize(room, d).width : 0), 0);
    if (doorWidths > W + 1e-9) return true;
    const pieces = finish[key].patches.filter((p) => p.w > 0 && p.h > 0 && p.n > 0);
    const sizes = {};
    for (const p of pieces) {
      const size = flat ? [p.w, p.h].sort((a, b) => a - b) : [p.w, p.h];
      (sizes[size.join("x")] ||= { size, n: 0 }).n += p.n;
    }
    if (Object.values(sizes).some(({ size: [w, h], n }) => n > capacity(W, H, w, h, flat))) return true;
    if (flat) return false;
    // Mixed sizes on a wall: pieces over half the height cannot be stacked, so their widths add up (and the same across).
    const total = (list, side) => list.reduce((sum, p) => sum + p[side] * p.n, 0);
    return total(pieces.filter((p) => p.h > H / 2 + 1e-9), "w") > W + 1e-9 ||
      total(pieces.filter((p) => p.w > W / 2 + 1e-9), "h") > H + 1e-9;
  });
}

// Walls hidden by a full-width curtain that also have items fixed to them, which cannot hang on cloth.
// Glass on such a wall is a window behind the curtain, so it is not counted.
const curtainClash = (finish) => SURFACES.map(([key]) => key).filter((key) => {
  const { base, curtain, patches } = finish[key];
  return (curtain || isCurtain(base)) && patches.some((p) => !isCurtain(p.material) && !isGlass(p.material));
});

// Changes made to "Before" carry into "After" wherever "After" has not been treated differently.
function followBefore(old, next, after) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const without = (list, others) => { // items of `list` not matched one-for-one in `others`
    const left = [...others];
    return list.filter((item) => {
      const i = left.findIndex((other) => same(item, other));
      return i < 0 || !left.splice(i, 1);
    });
  };
  for (const [key] of SURFACES) {
    const was = old[key], now = next[key], surface = after[key];
    for (const field of ["base", "curtain"]) {
      if (was[field] === now[field] || surface[field] !== was[field]) continue;
      if (now[field] === undefined) delete surface[field];
      else surface[field] = now[field];
    }
    const added = without(now.patches, was.patches);
    for (const item of without(was.patches, now.patches)) {
      const i = surface.patches.findIndex((p) => same(p, item));
      const replacement = added.shift(); // an edited item is one removed and one added
      if (i >= 0) surface.patches.splice(i, 1, ...(replacement ? [structuredClone(replacement)] : []));
    }
    surface.patches.push(...structuredClone(added));
  }
}

// Has anything about the surfaces been changed in "After"?
function isTreated(before, after) {
  const plain = (finish) => JSON.stringify(SURFACES.map(([key]) => {
    const { base, curtain, patches } = finish[key];
    return [base, curtain || "", patches.map((p) => [p.material, p.w, p.h, p.n, p.area, p.curtain || ""])];
  }));
  return plain(before) !== plain(after);
}

// What "After" adds to "Before": new surface materials, extra pieces and curtains.
// `pieces` is null where a whole surface is covered. `doors` are openings: {wall, area}.
function treatmentList(areas, before, after, doors) {
  const rows = [];
  for (const [key] of SURFACES) {
    const was = before[key], now = after[key];
    const used = now.patches.reduce((sum, p) => sum + p.area, 0) + doorAreaOn(doors, key);
    const whole = Math.max(0, areas[key] - used);
    if (now.base !== was.base) rows.push({ key, material: now.base, replaces: was.base, area: whole, pieces: null });
    if (now.curtain && now.curtain !== was.curtain) rows.push({ key, material: now.curtain, over: now.base, area: whole, pieces: null });
    const count = (patches, field) => {
      const groups = new Map();
      for (const p of patches) {
        if (!p[field]) continue;
        const id = [p[field], field === "curtain" ? p.material : "", p.w, p.h].join("|");
        const group = groups.get(id) || { material: p[field], over: field === "curtain" ? p.material : undefined, size: p.area / p.n || 0, n: 0 };
        group.n += p.n;
        groups.set(id, group);
      }
      return groups;
    };
    for (const field of ["material", "curtain"]) {
      const old = count(was.patches, field);
      for (const [id, { material, over, size, n }] of count(now.patches, field)) {
        const extra = n - (old.get(id)?.n || 0);
        if (extra > 0) rows.push({ key, material, over, area: size * extra, pieces: extra });
      }
    }
  }
  return rows.filter((row) => row.area > 0.005);
}

const sabine = (volume, A) => (A > 0 ? 0.16 * volume / A : null);

function eyring(volume, surface, A) {
  const mean = A / surface;
  return mean > 0 && mean < 1 ? 0.16 * volume / (-surface * Math.log(1 - mean)) : null;
}

// Extra absorption of one seated adult (m² sabins) per band, added on top of the room's surfaces.
const PERSON = [0.33, 0.4, 0.44, 0.45, 0.45, 0.45];

// Recommended RT; k depends on how the room is used (4 = speech). 250 Hz is 15% above the mid bands.
function recommended(volume, band, k = 4) {
  const mid = k * (0.0118 * Math.cbrt(volume) + 0.107);
  return band === 250 ? 1.15 * mid : mid;
}

// Where a result sits against the recommended value (±20%): "high", "low", "ok", or "" if it cannot be calculated.
const verdict = (rt, target) => (rt === null ? "" : rt > target * 1.2 ? "high" : rt < target * 0.8 ? "low" : "ok");

// The riser is covered with its own material, or the floor's if none is chosen.
const riserMaterial = (riser, finish) => (riser?.material && MATERIALS[riser.material] ? riser.material : finish.floor.base);

function analyse(room, finish, method, doors, open = 0, riser, people = 0) {
  const { areas, riserArea, surface, volume } = roomShape(room, riser);
  const opening = openings(room, doors);
  const { totals, overflow } = absorption(areas, openCurtains(areas, finish, open, opening), opening,
    riserArea ? [{ material: riserMaterial(riser, finish), area: riserArea }] : []);
  PERSON.forEach((each, i) => (totals[i] += people * each));
  const rt = totals.map((A) => (method === "eyring" ? eyring(volume, surface, A) : sabine(volume, A)));
  return { areas, surface, volume, absorption: totals, rt, overflow, misfit: misfits(room, finish, riser, doors) };
}
