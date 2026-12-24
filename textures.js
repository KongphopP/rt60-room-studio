// Drawn textures for each family of materials. All sizes are in metres.
const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const line = (d, stroke, width) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;

// family: [tile width, tile height, drawing]
const TEXTURES = {
  concrete: [0.6, 0.6, rect(0, 0, 0.6, 0.6, "#c9c8c4") + [[.08,.1],[.31,.05],[.5,.19],[.19,.31],[.41,.38],[.06,.47],[.27,.52],[.53,.5]].map(([x, y]) => dot(x, y, .014, "#908f8a")).join("")],
  gypsum: [1.2, 2.4, rect(0, 0, 1.2, 2.4, "#eeece6") + line("M0 0V2.4M0 0H1.2", "#c4c1b8", .025)],
  glass: [1, 1.5, rect(0, 0, 1, 1.5, "#bfe0f5") + line("M.15 1.1L.55 .35M.32 1.2L.62 .65", "#ffffff", .07) + line("M0 0V1.5M0 0H1", "#4d6b80", .07)],
  tile: [0.6, 0.6, rect(0, 0, 0.6, 0.6, "#e4ddd0") + line("M0 0V.6M0 0H.6", "#9d937f", .03)],
  wood: [1.8, 0.45, rect(0, 0, 1.8, 0.45, "#c89a66") + rect(0, .15, 1.8, .15, "#b98755") + rect(0, .3, 1.8, .15, "#d0a473") + line("M0 0H1.8M0 .15H1.8M0 .3H1.8M.5 0V.15M1.3 .15V.3M.9 .3V.45", "#7e5730", .018)],
  brick: [0.5, 0.25, rect(0, 0, 0.5, 0.25, "#b4553c") + line("M0 0H.5M0 .125H.5M0 0V.125M.25 .125V.25", "#ead9cc", .022)],
  steel: [0.3, 0.3, rect(0, 0, 0.3, 0.3, "#aeb6bd") + line("M0 .3L.3 0", "#d9dfe4", .05)],
  carpet: [0.16, 0.16, rect(0, 0, 0.16, 0.16, "#7b6a86") + dot(.04, .04, .022, "#a393ad") + dot(.12, .11, .022, "#55475f")],
  curtain: [0.3, 1, rect(0, 0, 0.3, 1, "#a8414f") + rect(0, 0, .1, 1, "#7f2a37") + rect(.18, 0, .06, 1, "#c86470")],
  fabric: [0.14, 0.14, rect(0, 0, 0.14, 0.14, "#1f6f62") + line("M0 .035H.07M.07 .105H.14M.035 .07V.14M.105 0V.07", "#57a896", .016)],
  foam: [0.2, 0.2, rect(0, 0, 0.2, 0.2, "#3d4148") + line("M0 .2L.1 0L.2 .2", "#7a8089", .025)],
  perforated: [0.15, 0.15, rect(0, 0, 0.15, 0.15, "#e9e6df") + dot(.075, .075, .034, "#4a4a46")],
  custom: [0.25, 0.25, rect(0, 0, 0.25, 0.25, "#7c6bd6") + line("M0 .25L.25 0M0 0L.25 .25", "#b7adec", .02)],
  people: [0.7, 0.9, rect(0, 0, 0.7, 0.9, "#d8c9b4") + rect(.17, .42, .36, .36, "#5b4636") + rect(.12, .14, .46, .22, "#3f6b8f")],
};

const FAMILY = {
  concrete: "concrete", glass: "glass", tile: "tile", brick: "brick", steel: "steel", carpet: "carpet", curtain: "curtain",
  gyp9: "gypsum", gyp12: "gypsum", gyp15: "gypsum", gypceil: "gypsum",
  parquet: "wood", laminate: "wood", woodjoists: "wood", plywood: "wood",
  wool25: "fabric", wool50: "fabric", poly10: "fabric", poly12: "fabric",
};

const familyOf = (material) => FAMILY[material] || MATERIALS[material][3] || "gypsum";

function texturePattern(id, family, transform) {
  const [w, h, art] = TEXTURES[family];
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${h}" patternTransform="${transform}">${art}</pattern>`;
}
