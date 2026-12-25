# RT60 Room Studio

**Live demo:** https://kongphopp.github.io/rt60-room-studio/

An interactive tool that shows how long sound lingers in a room, before and after acoustic treatment. Change what is on the floor, walls and ceiling, and the reverberation time (RT60) updates next to a rotatable 3D view of the room. I built it so that people who do not work in acoustics can see what treatment does.

![Screenshot](docs/screenshot.png)

## The problem

Too little treatment leaves a room echoey. Too much makes it sound lifeless. The difference is hard to judge from a drawing or a material list, and a table of absorption figures means little to a designer or a client.

## The solution

This tool puts the room and the number side by side. You see which surfaces are treated, what that does to RT60 at each frequency, and whether the result is inside the recommended range for that kind of room.

## What it does

- **Before and after comparison** from 250 Hz to 4 kHz, as a chart and a table
- **3D room view:** rotate it and tap a surface to change its material
- **Example rooms:** meeting room, home theatre and classroom, or reset to an empty room
- **Before and After:** changes to Before carry into After until After is treated differently; After results appear once something is changed
- **Material picker** with categories and search, plus your own materials (saved in the browser only); hover or touch and hold a material for a larger sample of its drawn pattern
- **Riser** of up to three steps for home theatres and classrooms
- **Empty room compared with a full one**
- **Printable report** (save as PDF) with room, materials, results and method
- **How to use** tour that highlights each part of the page in turn (opens by itself on the first visit)
- Light and dark appearance

## How it works

Total absorption is the sum of each area times its absorption coefficient, for each octave band.

| Quantity | Formula |
|---|---|
| Absorption | `A = Σ(area × α)` |
| Sabine | `RT = 0.16 V / A` |
| Eyring | `RT = 0.16 V / (−S ln(1 − A/S))` |
| Recommended, 500 Hz–4 kHz | `K (0.0118 V^(1/3) + 0.107)` |
| Recommended, 250 Hz | 1.15 × the value above |

`V` is the room volume, `S` the total surface area, and `K` depends on room use (4 = speech, 5 = home entertainment). Results within ±20% of the recommended value count as in range.

Eyring is chosen automatically when the average absorption is above 20%, and Sabine otherwise. You can change this under Advanced.

## Files

Plain HTML, CSS and JavaScript, with no install and no build step.

| Path | Description |
|---|---|
| `index.html` | The page. Open it in a browser. |
| `js/core/` | Room geometry and RT60 formulas |
| `js/data/` | Materials, the user's own materials and the example rooms |
| `js/view/` | 3D view |
| `js/ui/` | Controls, material picker, report, theme and tour |
| `css/` | Styles |
| `check.html` | Checks the formulas, door placement, the material preview and the tour. Open it to see PASS or what differs; the tour check needs the folder served (below). |
| `python/` | The same formulas in Python, with tests |

To serve the folder locally:

```bash
python3 -m http.server 8765
```

## Python version

`python/rt60.py` calculates the same results as the web app, using only the standard library. It reads the material data from `js/data/`, so there is one copy of it. Run this from the `python` folder:

```python
import rt60

room = {"width": 5, "length": 4, "height": 3}
finish = {side: {"base": "concrete", "patches": []} for side in rt60.SURFACES}
finish["ceiling"]["patches"].append({"material": "wool50", "area": 10})
print(rt60.analyse(room, finish, "eyring")["rt"])  # seconds at 125 Hz to 4 kHz
```

To run the tests from the project folder:

```bash
python3 -m unittest discover -s python
```

One test compares Python with `js/core/calc.js` on 512 rooms. It needs a JavaScript shell (built into macOS) and is skipped without one.

## Limitations

- **Estimates, not measurements.**
- **Rectangular rooms only;** air absorption is ignored.
- **Material data is not verified.** Absorption coefficients were collected from lecturers, books and websites, and individual sources are not recorded. Check manufacturer data before design work. The exception is the 9, 12 and 15 mm gypsum boards, which all use the plasterboard ceiling values from the [pyroomacoustics materials database](https://pyroomacoustics.readthedocs.io/en/stable/pyroomacoustics.materials.database.html).
- **Furniture and screen** in the 3D view are for scale only; their absorption is not counted.
- **The glass door is an estimate.** It uses the values of 6 mm glass.
- **A curtain added to glass is the same size as the glass.** Gathered open, it still covers a quarter of it.
- **One to four doors per room.** An open curtain is assumed to gather to 25% of its closed area.

## Background

I worked as a home cinema calibration engineer. This is a companion to my [Room Reflection Visualizer](https://github.com/KongphopP/room-reflection-visualizer), which shows where absorbers should go. Developed with AI assistance (Claude).

## License

MIT
