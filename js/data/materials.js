// Absorption coefficients at 125, 250, 500, 1k, 2k, 4k Hz.
const BANDS = [125, 250, 500, 1000, 2000, 4000];
// gyp9, gyp12 and gyp15: plain plasterboard ceiling, "ceiling_plasterboard" in the pyroomacoustics
// materials database (MIT licence). Mounting and thickness are not told apart.
const MATERIALS = {
  gyp12:   ["Gypsum board, 12 mm, under ceiling frame", "Gypsum board, 12 mm, under ceiling frame", [0.2,0.15,0.1,0.08,0.04,0.02]],
  gyp15:   ["Gypsum board, 15 mm, on T-bar grid", "Gypsum board, 15 mm, on T-bar grid", [0.2,0.15,0.1,0.08,0.04,0.02]],
  gyp9:    ["Gypsum board, 9 mm, under ceiling frame", "Gypsum board, 9 mm, under ceiling frame", [0.2,0.15,0.1,0.08,0.04,0.02]],
  steel:      ["Steel sheet", "Steel sheet", [0.05,0.1,0.1,0.1,0.07,0.02]],
  poly10:     ["Polyester panel, 10 mm", "Polyester panel, 10 mm", [0,0.12,0.27,0.6,0.81,0.93]],
  poly12:     ["Polyester panel, 12 mm", "Polyester panel, 12 mm", [0,0.08,0.21,0.46,0.69,0.79]],
  wool25:     ["Glass wool or foam, 25 mm", "Glass wool or foam, 25 mm", [0.07,0.34,0.66,0.9,0.86,0.74]],
  wool50:     ["Glass wool or foam, 50 mm", "Glass wool or foam, 50 mm", [0.2,0.68,0.87,1,1,0.93]],
  tile:       ["Floor tile, on concrete", "Floor tile, on concrete", [0.02,0.03,0.03,0.03,0.03,0.02]],
  glass:      ["Glass, general", "Glass, general", [0.3,0.2,0.2,0.1,0.07,0.04]],
  curtain:    ["Curtain, general", "Curtain, general", [0.07,0.3,0.5,0.7,0.7,0.6]],
  carpet:     ["Carpet, general", "Carpet, general", [0.02,0.06,0.15,0.4,0.6,0.6]],
  parquet:    ["Wood floor, parquet", "Wood floor, parquet", [0.05,0.03,0.06,0.09,0.1,0.2]],
  laminate:   ["Wood floor, laminate", "Wood floor, laminate", [0.01,0.02,0.03,0.04,0.05,0.05]],
  concrete:   ["Concrete, plain", "Concrete, plain", [0.02,0.03,0.03,0.03,0.03,0.02]],
  gypceil: ["Gypsum board, ceiling, general", "Gypsum board, ceiling, general", [0.3,0.1,0.05,0.04,0.07,0.1]],
  brick:      ["Brick wall, general", "Brick wall, general", [0.03,0.03,0.03,0.04,0.05,0.07]],
  plywood:    ["Plywood, 3 mm, 57 mm air gap", "Plywood, 3 mm, 57 mm air gap", [0.28,0.2,0.1,0.1,0.08,0.08]],
  woodjoists: ["Wood boards, on joists", "Wood boards, on joists", [0.15,0.2,0.1,0.1,0.1,0.1]],
};
