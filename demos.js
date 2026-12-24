// Demo rooms. Panels have real positions: [centre along surface, centre height or depth, width, height] in metres.
// On side walls "along" is the distance from the front wall (the screen end).
const DEMO_ROOM = { width: 3.75, length: 7.6, height: 3.3 };
const plain = (base, patches = []) => ({ base, patches });
const sized = (material, w, h, n = 1) => ({ material, w, h, n, area: +(w * h * n).toFixed(2) });
const placed = (material, boxes) => ({ ...sized(material, boxes[0][2], boxes[0][3], boxes.length), boxes });
const fromFront = (boxes) => boxes.map(([d, v, w, h]) => [DEMO_ROOM.length - d, v, w, h]); // right wall runs back-to-front

const WINDOW = [4.6, 1.8, 2.0, 1.5];
const bare = () => ({
  ceiling: plain("gyp9"),
  floor: plain("tile"),
  front: plain("concrete"),
  back: plain("concrete"),
  left: plain("concrete", [placed("glass", [WINDOW])]),
  right: plain("concrete"),
});

const TREATMENTS = {
  // Meeting room: rug under the table, a ceiling panel above it, absorption on the back wall and at ear height on both sides.
  4: (room) => {
    room.floor.patches.push(placed("carpet", [[1.875, 3.5, 2.2, 3.4]]));
    room.ceiling.patches.push(placed("wool50", [[1.875, 3.5, 3.0, 3.4]]));
    room.back.patches.push(placed("wool50", [[0.9, 1.5, 0.9, 1.2], [2.85, 1.5, 0.9, 1.2]]));
    room.left.patches.push(placed("wool50", [[1.3, 1.5, 0.9, 1.2], [2.6, 1.5, 0.9, 1.2]]));
    room.right.patches.push(placed("wool50", fromFront([[1.9, 1.5, 0.9, 1.2], [3.6, 1.5, 0.9, 1.2]])));
  },
  // Home theatre (laminate floor, plain gypsum ceiling): rug, curtain over the window, panels on the ceiling, both sides and the back.
  5: (room) => {
    const sides = [[1.8, 1.3, 0.9, 1.2], [2.85, 1.3, 0.9, 1.2]];
    room.floor.patches.push(placed("carpet", [[1.875, 3.2, 2.0, 2.4]]));
    room.ceiling.patches.push(placed("wool50", [[1.875, 3.0, 2.4, 2.4]]));
    room.left.patches = [
      { ...placed("curtain", [[4.6, 1.55, 2.4, 2.3]]), behind: placed("glass", [WINDOW]) },
      placed("wool50", sides),
    ];
    room.right.patches.push(placed("wool50", fromFront(sides)));
    room.back.patches.push(placed("wool50", [[0.9, 1.4, 0.9, 1.2], [2.85, 1.4, 0.9, 1.2]]));
  },
};

// Room use: 4 meeting room, 5 home theatre, 6 classroom. A classroom is for speech, so it shares the meeting room's target.
const targetK = (use) => (use === 5 ? 5 : 4);

const CLASSROOM = { width: 7, length: 8, height: 3.2 };
const demoSize = (use) => (use === 6 ? CLASSROOM : DEMO_ROOM);
// An untreated room with bare concrete everywhere, for starting from scratch.
const blankRoom = () => {
  const finish = () => Object.fromEntries(SURFACES.map(([key]) => [key, plain("concrete")]));
  return { before: finish(), after: finish() };
};

const demoPeople = (use) => ({ 5: 3, 6: 16 })[use] || 8; // seats in the example pictures
const demoSteps = (use) => (use === 6 ? [{ depth: 2, height: 0.2 }, { depth: 1.6, height: 0.2 }] : []);

// Classroom positions are written in its own metres, then converted to the scale the layout expects.
const onClass = (key, boxes) => boxes.map(([u, v, w, h]) => {
  const side = key === "left" || key === "right", flat = key === "floor" || key === "ceiling";
  const scale = side ? DEMO_ROOM.length / CLASSROOM.length : DEMO_ROOM.width / CLASSROOM.width;
  return [u * scale, flat ? (v * DEMO_ROOM.length) / CLASSROOM.length : v, w, h];
});

const classroom = () => {
  const finish = () => ({
    ceiling: plain("gyp9"),
    floor: plain("tile"),
    front: plain("concrete"),
    back: plain("concrete"),
    left: plain("concrete", [placed("glass", onClass("left", [[2.4, 1.8, 1.8, 1.4], [4.5, 1.8, 1.8, 1.4]]))]),
    right: plain("concrete"),
  });
  const before = finish(), after = finish();
  const panels = (key, boxes) => after[key].patches.push(placed("wool50", onClass(key, boxes)));
  panels("ceiling", [[3.5, 2.2, 5, 1.9], [3.5, 4.4, 5, 1.9], [3.5, 6.6, 5, 1.9]]);
  panels("back", [1.1, 2.7, 4.3, 5.9].map((u) => [u, 1.8, 0.9, 1.2]));
  return { before, after };
};

const demo = (k = 4) => {
  if (k === 6) return classroom();
  const before = bare(), after = bare();
  if (k === 5) {
    for (const room of [before, after]) {
      room.floor.base = "laminate";
      room.ceiling.base = "gypceil";
    }
  }
  TREATMENTS[k](after);
  return { before, after };
};
