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

// An open curtain is gathered to a quarter of its closed area.
const GATHERED = 0.25;
const curtainCover = (open) => 1 - (1 - GATHERED) * open;

// The finish as it is with curtains opened by `open` (0 = closed, 1 = fully open).
// Uncovered area shows the window behind the curtain, if any, otherwise the surface material.
function openCurtains(areas, finish, open, door) {
  return Object.fromEntries(SURFACES.map(([key]) => {
    let { base, patches } = finish[key];
    const cloth = base;
    if (isCurtain(base)) { // a whole-surface curtain hangs in front of concrete
      const used = patches.reduce((sum, p) => sum + p.area, 0) + (door && door.wall === key ? door.area : 0);
      patches = [...patches, { material: cloth, area: Math.max(0, areas[key] - used) }];
      base = "concrete";
    }
    patches = patches.flatMap((p) => {
      if (!isCurtain(p.material)) return [p];
      const gathered = { ...p, area: p.area * curtainCover(open) };
      return p.behind ? [gathered, { material: p.behind.material, area: p.behind.area * open }] : [gathered];
    });
    return [key, { base, patches }];
  }));
}

const hasCurtain = (finish) => Object.values(finish).some((s) => isCurtain(s.base) || s.patches.some((p) => isCurtain(p.material)));

// Total absorption A (m² sabins) per band. Patches replace part of the base material.
function absorption(areas, finish, door, extra = []) {
  const totals = BANDS.map(() => 0);
  const overflow = [];
  for (const [key] of SURFACES) {
    const { base, patches } = finish[key];
    const patched = patches.reduce((sum, p) => sum + p.area, 0);
    const doorArea = door && door.wall === key ? door.area : 0;
    if (patched + doorArea > areas[key] + 1e-9) overflow.push(key);
    const parts = [...patches, { material: base, area: Math.max(0, areas[key] - patched - doorArea) }, { material: door ? door.material : "plywood", area: doorArea }];
    for (const part of parts) {
      MATERIALS[part.material][2].forEach((alpha, i) => (totals[i] += part.area * alpha));
    }
  }
  for (const part of extra) MATERIALS[part.material][2].forEach((alpha, i) => (totals[i] += part.area * alpha));
  return { totals, overflow };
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

function analyse(room, finish, method, door, open = 0, riser, people = 0) {
  const { areas, riserArea, surface, volume } = roomShape(room, riser);
  const size = door && doorSize(room, door);
  const opening = size && { wall: door.wall, area: size.width * size.height, material: door.material };
  const { totals, overflow } = absorption(areas, openCurtains(areas, finish, open, opening), opening,
    riserArea ? [{ material: riserMaterial(riser, finish), area: riserArea }] : []);
  PERSON.forEach((each, i) => (totals[i] += people * each));
  const rt = totals.map((A) => (method === "eyring" ? eyring(volume, surface, A) : sabine(volume, A)));
  return { areas, surface, volume, absorption: totals, rt, overflow };
}
