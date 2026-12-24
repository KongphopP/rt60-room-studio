// Furniture and screen for the 3D view (for scale only; not part of the calculation).
// A box is [x0, x1, y0, y1, z0, z1, colour], metres from the floor centre; y = -length/2 is the front wall.
function furniture(room, k, steps = []) {
  const l = room.length, w = room.width, front = -l / 2;
  const boxes = [];
  if (k === 6) {
    // Rows of student desks facing the board; rows on a step stand on top of it.
    const depth = steps.reduce((sum, s) => sum + s.depth, 0);
    const rows = [];
    for (let y = front + 2.4; y + 0.8 <= l / 2 - depth; y += 1.2) rows.push(y);
    for (const step of steps) {
      for (let y = l / 2 - step.far + 0.3; y + 0.8 <= l / 2 - step.near; y += 1.2) rows.push(y);
    }
    const columns = Math.max(1, Math.floor((w - 0.8) / 1.5));
    for (const y of rows) {
      for (let i = 0; i < columns; i++) {
        const x = (i - (columns - 1) / 2) * 1.5;
        boxes.push([x - 0.5, x + 0.5, y - 0.25, y + 0.2, 0.68, 0.74, "#c9a06a"]); // desk top
        for (const s of [-1, 1]) boxes.push([x + s * 0.44 - 0.03, x + s * 0.44 + 0.03, y - 0.05, y + 0.01, 0, 0.68, "#77797f"]);
        boxes.push([x - 0.22, x + 0.22, y + 0.32, y + 0.7, 0.4, 0.46, "#3d5a80"]); // chair seat
        boxes.push([x - 0.22, x + 0.22, y + 0.64, y + 0.7, 0.46, 0.85, "#3d5a80"]); // chair back
      }
    }
    boxes.push([-w / 2 + 0.6, -w / 2 + 2, front + 0.8, front + 1.4, 0, 0.75, "#8a6a48"]); // teacher's desk
  } else if (k === 5) {
    const sofaY = front + l * 0.6, half = Math.min(1.2, w * 0.34);
    const sofa = (y) => {
      boxes.push([-half, half, y - 0.45, y + 0.35, 0, 0.42, "#4a4f5c"]); // seat
      boxes.push([-half, half, y + 0.35, y + 0.6, 0, 0.9, "#414653"]); // back
      for (const s of [-1, 1]) boxes.push([s * half - 0.14, s * half + 0.14, y - 0.45, y + 0.6, 0, 0.62, "#3a3f4b"]); // arms
    };
    // One sofa per step, against its back edge so there is walking room in front.
    // The sofa on the lower floor stays clear of the riser, and is left out if that puts it too close to the screen.
    const depth = steps.reduce((sum, s) => sum + s.depth, 0);
    const lower = steps.length ? Math.min(sofaY, l / 2 - depth - 1) : sofaY;
    if (!steps.length || lower - 0.45 >= front + 2) sofa(lower);
    for (const step of steps) if (step.depth >= 1.2) sofa(l / 2 - step.near - 0.75);
    const side = Math.min(screenSize(room, k)[0] / 2 + 0.25, w / 2 - 0.3);
    for (const s of [-1, 1]) boxes.push([s * side - 0.14, s * side + 0.14, front + 0.15, front + 0.45, 0, 1.05, "#232325"]); // speakers
    boxes.push([-0.45, 0.45, front + 0.15, front + 0.45, 0, 0.45, "#2b2b2e"]); // cabinet and centre speaker
  } else {
    const tableL = Math.min(3, l * 0.45), tableW = Math.min(1.1, w * 0.32);
    const mid = front + l * 0.46;
    const chairs = Math.max(2, Math.floor(tableL / 0.75));
    for (let i = 0; i < chairs; i++) {
      const y = mid - tableL / 2 + ((i + 0.5) * tableL) / chairs;
      for (const s of [-1, 1]) {
        const x = s * (tableW / 2 + 0.32);
        boxes.push([x - 0.23, x + 0.23, y - 0.23, y + 0.23, 0.38, 0.46, "#33363d"]);
        boxes.push([x + s * 0.17, x + s * 0.23, y - 0.23, y + 0.23, 0.46, 0.95, "#33363d"]);
        boxes.push([x - 0.04, x + 0.04, y - 0.04, y + 0.04, 0, 0.38, "#77797f"]);
      }
    }
    for (const y of [mid - tableL * 0.35, mid + tableL * 0.35]) boxes.push([-0.07, 0.07, y - 0.07, y + 0.07, 0, 0.7, "#77797f"]);
    boxes.push([-tableW / 2, tableW / 2, mid - tableL / 2, mid + tableL / 2, 0.7, 0.76, "#b98755"]);
  }
  const fit = (z) => Math.min(z, room.height);
  // Furniture standing on a step goes up with it.
  return boxes.map(([x0, x1, y0, y1, z0, z1, colour]) => {
    const fromBack = l / 2 - (y0 + y1) / 2;
    const lift = steps.find((s) => fromBack >= s.near && fromBack <= s.far)?.top || 0;
    return [x0, x1, y0, y1, fit(z0 + lift) - room.height / 2, fit(z1 + lift) - room.height / 2, colour];
  });
}

// Screen on the front wall, as [width, height, centre height] in metres.
const screenSize = (room, k) => {
  if (k === 6) return [Math.min(room.width * 0.6, 4.2), Math.min(1.2, room.height * 0.4), Math.min(1.6, room.height * 0.55)]; // whiteboard
  const width = Math.min(room.width * (k === 5 ? 0.69 : 0.48), room.height * (k === 5 ? 1.25 : 0.9));
  return [width, width * 9 / 16, Math.min(k === 5 ? 1.6 : 1.55, room.height * 0.55)];
};
