"""Tests for rt60.py. Run from the project folder:

    python3 -m unittest discover -s python

The comparison with calc.js needs a JavaScript shell (macOS has one built in)
and is skipped where none is found.
"""

import json
import random
import shutil
import subprocess
import unittest
from pathlib import Path

import rt60

ROOT = Path(__file__).resolve().parent.parent
MAC_JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc"
JSC = shutil.which("jsc") or (MAC_JSC if Path(MAC_JSC).exists() else None)

ROOM = {"width": 5, "length": 4, "height": 3}
RISER = {"steps": [{"depth": 2, "height": 0.5}], "material": ""}


def concrete_room():
    return {key: {"base": "concrete", "patches": []} for key in rt60.SURFACES}


class HandWorkedValues(unittest.TestCase):
    """The same expected values as check.html."""

    def test_formulas(self):
        self.assertAlmostEqual(rt60.sabine(100, 16), 1, places=3)
        self.assertAlmostEqual(rt60.eyring(100, 100, 20), 0.7170, places=3)
        self.assertAlmostEqual(rt60.recommended(100, 500, 4), 0.6471, places=3)
        self.assertAlmostEqual(rt60.recommended(100, 250, 4), 0.7442, places=3)

    def test_impossible_values(self):
        self.assertIsNone(rt60.sabine(100, 0))
        self.assertIsNone(rt60.eyring(100, 100, 0))
        self.assertIsNone(rt60.eyring(100, 100, 100))

    def test_room_shape(self):
        flat, raised = rt60.room_shape(ROOM), rt60.room_shape(ROOM, RISER)
        self.assertAlmostEqual(flat["volume"], 60)
        self.assertAlmostEqual(flat["surface"], 94)
        self.assertAlmostEqual(raised["volume"], 55)
        self.assertAlmostEqual(raised["areas"]["floor"], 10)
        self.assertAlmostEqual(raised["riser_area"], 12.5)
        self.assertAlmostEqual(raised["surface"], 92)

    def test_verdict(self):
        self.assertEqual(rt60.verdict(1.19, 1), "ok")
        self.assertEqual(rt60.verdict(1.21, 1), "high")
        self.assertEqual(rt60.verdict(0.79, 1), "low")
        self.assertEqual(rt60.verdict(None, 1), "")

    def test_analyse(self):
        empty = rt60.analyse(ROOM, concrete_room())
        full = rt60.analyse(ROOM, concrete_room(), people=10)
        self.assertAlmostEqual(full["absorption"][2] - empty["absorption"][2], 4.4)
        self.assertAlmostEqual(empty["rt"][2], 0.16 * 60 / (94 * rt60.MATERIALS["concrete"][2][2]))

    def test_oversized_item_is_flagged(self):
        finish = concrete_room()
        finish["floor"]["patches"].append({"material": "carpet", "area": 21})
        self.assertIn("floor", rt60.analyse(ROOM, finish)["overflow"])


class Materials(unittest.TestCase):
    def test_every_material_has_one_coefficient_per_band(self):
        for key, material in rt60.MATERIALS.items():
            self.assertEqual(len(material[2]), len(rt60.BANDS), key)


def random_case(rng):
    """One room with patches, curtains, doors, a riser and people."""
    keys = list(rt60.MATERIALS)
    curtains = [key for key in keys if rt60.is_curtain(key)]
    pick = lambda: rng.choice(curtains if rng.random() < 0.2 else keys)

    def patch():
        item = {"material": pick(), "area": round(rng.uniform(0, 8), 2)}
        if rt60.is_curtain(item["material"]) and rng.random() < 0.5:
            item["behind"] = {"material": pick(), "area": round(rng.uniform(0, 4), 2)}
        elif not rt60.is_curtain(item["material"]) and rng.random() < 0.2:
            item["curtain"] = rng.choice(curtains)
        return item

    def surface():
        item = {"base": pick(), "patches": [patch() for _ in range(rng.randint(0, 3))]}
        if not rt60.is_curtain(item["base"]) and rng.random() < 0.2:
            item["curtain"] = rng.choice(curtains)
        return item

    def door():
        return {"wall": rng.choice(["front", "back", "left", "right"]), "material": pick(),
                "width": round(rng.uniform(0.5, 6), 2), "height": round(rng.uniform(1.5, 4), 2)}

    steps = [{"depth": round(rng.uniform(0, 4), 2), "height": round(rng.uniform(0, 1), 2)}
             for _ in range(rng.randint(0, 3))]
    return {
        "room": {"width": round(rng.uniform(2, 12), 2), "length": round(rng.uniform(2, 15), 2),
                 "height": round(rng.uniform(2, 5), 2)},
        "finish": {key: surface() for key in rt60.SURFACES},
        "method": rng.choice(["sabine", "eyring"]),
        "door": None if rng.random() < 0.3 else [door() for _ in range(rng.randint(1, 3))],
        "opened": rng.choice([0, 0.5, 1, rng.random()]),
        "riser": {"steps": steps, "material": rng.choice(["", pick()])},
        "people": rng.randint(0, 20),
    }


JS_RUNNER = """
var localStorage = { getItem: () => null, setItem: () => {} };
for (const file of ["js/data/materials.js", "js/data/catalog.js", "js/data/library.js",
                    "js/core/calc.js", "js/data/demos.js"]) load(file);
const cases = %s;
for (const k of [4, 5, 6]) {
  const rooms = demo(k);
  for (const state of ["before", "after"]) for (const method of ["sabine", "eyring"]) {
    cases.push({ room: demoSize(k), finish: rooms[state], method, door: null, opened: 0.5,
                 riser: { steps: demoSteps(k), material: "" }, people: demoPeople(k) });
  }
}
print(JSON.stringify(cases.map((c) => ({ input: c, output:
  analyse(c.room, c.finish, c.method, c.door || undefined, c.opened, c.riser, c.people) }))));
"""


@unittest.skipUnless(JSC, "no JavaScript shell found")
class MatchesJavaScript(unittest.TestCase):
    def assert_close(self, got, want, where):
        if want is None:
            self.assertIsNone(got, where)
        else:
            self.assertAlmostEqual(got, want, delta=1e-9 * max(1, abs(want)), msg=where)

    def test_random_and_example_rooms(self):
        rng = random.Random(60)
        cases = [random_case(rng) for _ in range(500)]
        run = subprocess.run([JSC, "-e", JS_RUNNER % json.dumps(cases)], cwd=ROOT,
                             capture_output=True, text=True, check=True)
        results = json.loads(run.stdout)
        self.assertEqual(len(results), 512)
        for number, result in enumerate(results):
            want = result["output"]
            got = rt60.analyse(**result["input"])
            self.assert_close(got["volume"], want["volume"], f"case {number} volume")
            self.assert_close(got["surface"], want["surface"], f"case {number} surface")
            self.assertEqual(got["overflow"], want["overflow"], f"case {number} overflow")
            for field in ("absorption", "rt"):
                for band, a, b in zip(rt60.BANDS, got[field], want[field]):
                    self.assert_close(a, b, f"case {number} {field} {band} Hz")


if __name__ == "__main__":
    unittest.main()
