# RT60 Room Studio

Browser calculator for the reverberation time (RT60) of a rectangular room, comparing
the room before and after acoustic treatment, with a rotatable, textured 3D view for picking surfaces. Plain HTML, CSS and JavaScript, no build step.

## Run

Open `index.html`, or serve the folder:

    python3 -m http.server 8765

## Features

- Before and after comparison at 250 Hz to 4 kHz, as a chart and a table.
- Meeting room, home theatre and classroom examples, plus "Start blank" for a bare room of the chosen type.
- Material picker with categories and search.
- Sabine or Eyring chosen automatically (Eyring above 20% average absorption; can be changed under Advanced), adjustable door, and a curtain slider when the room has a curtain.
- Home theatre and classroom: optional riser (raised floor at the back, up to three steps) with its own surface material.
- Empty room compared with a room full of seated people.
- Printable report (save as PDF) with room, materials, results and method.
- Light and dark appearance; Auto follows the device setting.

## Method

| Quantity | Formula |
|---|---|
| Absorption | `A = Σ(area × α)` per octave band |
| Sabine | `RT = 0.16 V / A` |
| Eyring | `RT = 0.16 V / (−S ln(1 − A/S))` |
| Recommended, 500 Hz–4 kHz | `K (0.0118 V^(1/3) + 0.107)`, K set by room use (4 = speech, 5 = home entertainment) |
| Recommended, 250 Hz | 1.15 × the value above |

The acceptable range is ±20% of the recommended value.

## Materials

`materials.js` and `catalog.js` hold the built-in list. Users can add their own materials; these are saved in the browser only.

## Limitations

- An open curtain is assumed to gather to 25% of its closed area.
- Every room has one door (size adjustable), counted with the coefficients of the chosen door type.
- Furniture and screen in the 3D view are for scale only; their absorption is not counted.
- Results are calculated estimates, not measurements.
- Rectangular rooms only; air absorption is ignored.
- Absorption coefficients were collected from lecturers, books and websites. Individual sources are
  not recorded, and the values are not verified. Check manufacturer data before design work.
- Exception: the 9, 12 and 15 mm gypsum board values are the plasterboard ceiling values from the
  [pyroomacoustics materials database](https://pyroomacoustics.readthedocs.io/en/stable/pyroomacoustics.materials.database.html),
  so all three are the same.

## Checking the formulas

Open `check.html` in a browser. It shows PASS or lists what differs.
