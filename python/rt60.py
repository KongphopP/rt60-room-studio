"""RT60 of a rectangular room: a Python port of js/core/calc.js.

Inputs are plain dicts with the same keys as the web app. Sizes are in metres,
areas in square metres, and every per-band list follows BANDS.

Material data is read from the JavaScript files, so there is only one copy of it.
"""

import json
import math
import re
from pathlib import Path

BANDS = [125, 250, 500, 1000, 2000, 4000]
SURFACES = ["ceiling", "floor", "front", "back", "left", "right"]

# Extra absorption of one seated adult (m2 sabins) per band.
PERSON = [0.33, 0.4, 0.44, 0.45, 0.45, 0.45]

# An open curtain is gathered to a quarter of its closed area.
GATHERED = 0.25


def load_materials(data_dir=Path(__file__).resolve().parent.parent / "js" / "data"):
    """Return {key: [name, name, coefficients, texture?, category?]}."""
    patterns = {
        "materials.js": r"^\s+(\w+):\s*(\[.*\]),$",
        "catalog.js": r"^MATERIALS\.(\w+) = (\[.*\]);$",
    }
    materials = {}
    for name, pattern in patterns.items():
        text = (data_dir / name).read_text(encoding="utf-8")
        found = re.findall(pattern, text, re.MULTILINE)
        if not found:
            raise ValueError(f"No materials found in {name}; has its layout changed?")
        materials.update((key, json.loads(value)) for key, value in found)
    return materials


MATERIALS = load_materials()


def is_curtain(key):
    material = MATERIALS[key]
    return key == "curtain" or (len(material) > 3 and material[3] == "curtain")


def surface_areas(room):
    w, l, h = room["width"], room["length"], room["height"]
    return {"ceiling": w * l, "floor": w * l, "front": w * h, "back": w * h, "left": l * h, "right": l * h}


def riser_size(room, riser=None):
    """Steps of a raised floor at the back of the room, kept within the room.

    Step 1 is nearest the screen; each height is the rise above the step before.
    In the result, near and far are distances from the back wall and top is the
    height above the floor.
    """
    depth_left, top = room["length"] * 0.8, 0
    kept = []
    for step in (riser or {}).get("steps", []):
        depth = max(0, min(step["depth"], depth_left))
        next_top = min(top + max(0, step["height"]), room["height"] * 0.5)
        if not depth or not next_top:
            continue
        depth_left, top = depth_left - depth, next_top
        kept.append({"depth": depth, "top": top})
    total = sum(s["depth"] for s in kept)
    edge = total  # walk from the front of the riser back to the wall
    steps = []
    for s in kept:
        far, edge = edge, edge - s["depth"]
        steps.append({**s, "far": far, "near": edge})
    return {"steps": steps, "depth": total, "height": top}


def room_shape(room, riser=None):
    """Volume and areas with the riser taken into account.

    The floor is then the lower floor only; the tops and front faces of the steps
    are counted as their own surface (riser_area).
    """
    size = riser_size(room, riser)
    side = sum(s["depth"] * s["top"] for s in size["steps"])  # covered on each side wall
    areas = surface_areas(room)
    areas["floor"] -= room["width"] * size["depth"]
    areas["back"] -= room["width"] * size["height"]
    areas["left"] -= side
    areas["right"] -= side
    riser_area = room["width"] * (size["depth"] + size["height"])
    surface = sum(areas.values()) + riser_area
    volume = room["width"] * room["length"] * room["height"] - room["width"] * side
    return {"areas": areas, "riser_area": riser_area, "surface": surface, "volume": volume}


def door_size(room, door):
    """The door's size, never larger than the wall it is on."""
    wall_length = room["length"] if door["wall"] in ("left", "right") else room["width"]
    return {
        "wall_length": wall_length,
        "width": min(door["width"], wall_length * 0.8),
        "height": min(door["height"], room["height"]),
    }


def door_list(doors):
    """A room can have no door, one door or a list of them."""
    if not doors:
        return []
    return doors if isinstance(doors, list) else [doors]


def door_area_on(doors, key):
    return sum(d["area"] for d in door_list(doors) if d["wall"] == key)


def open_curtains(areas, finish, opened, doors=None):
    """The finish with curtains opened by `opened` (0 = closed, 1 = fully open).

    Uncovered area shows the window behind the curtain, if any, otherwise the
    surface material. A "curtain" set on glass covers exactly that glass.
    `doors` are openings: {"wall", "area", "material"}.
    """
    cover = 1 - (1 - GATHERED) * opened
    result = {}
    for key in SURFACES:
        base, patches = finish[key]["base"], finish[key]["patches"]
        curtain = finish[key].get("curtain")
        used = sum(p["area"] for p in patches)
        used += door_area_on(doors, key)
        if is_curtain(base):  # a whole-surface curtain hangs in front of concrete
            patches = [*patches, {"material": base, "area": max(0, areas[key] - used)}]
            base = "concrete"
        elif curtain:  # over a whole glass wall
            patches = [*patches, {"material": curtain, "area": max(0, areas[key] - used)}]  # gathered below
        shown = []
        for p in patches:
            if p.get("curtain"):
                area = p["area"] * cover
                shown += [{"material": p["curtain"], "area": area},
                          {"material": p["material"], "area": p["area"] - area}]
                continue
            if not is_curtain(p["material"]):
                shown.append(p)
                continue
            shown.append({**p, "area": p["area"] * cover})
            if p.get("behind"):
                shown.append({"material": p["behind"]["material"], "area": p["behind"]["area"] * opened})
        result[key] = {"base": base, "patches": shown}
    return result


def total_absorption(areas, finish, doors=None, extra=()):
    """Total absorption A (m2 sabins) per band. Patches replace part of the base.

    Returns (totals, overflow), where overflow lists the surfaces whose patches
    and door are larger than the surface itself.
    """
    parts, overflow = [], []
    for key in SURFACES:
        base, patches = finish[key]["base"], finish[key]["patches"]
        patched = sum(p["area"] for p in patches)
        door_area = door_area_on(doors, key)
        if patched + door_area > areas[key] + 1e-9:
            overflow.append(key)
        parts += patches
        parts.append({"material": base, "area": max(0, areas[key] - patched - door_area)})
        parts += [d for d in door_list(doors) if d["wall"] == key]
    parts += extra
    totals = [0.0] * len(BANDS)
    for part in parts:
        for i, alpha in enumerate(MATERIALS[part["material"]][2]):
            totals[i] += part["area"] * alpha
    return totals, overflow


def sabine(volume, absorption):
    """RT60 in seconds, or None if it cannot be calculated."""
    return 0.16 * volume / absorption if absorption > 0 else None


def eyring(volume, surface, absorption):
    """RT60 in seconds, or None if the mean absorption is not between 0 and 1."""
    mean = absorption / surface
    return 0.16 * volume / (-surface * math.log(1 - mean)) if 0 < mean < 1 else None


def recommended(volume, band, k=4):
    """Recommended RT60; k depends on room use (4 = speech, 5 = home entertainment)."""
    mid = k * (0.0118 * volume ** (1 / 3) + 0.107)
    return 1.15 * mid if band == 250 else mid


def verdict(rt, target):
    """Compare with the recommended value (within 20%): "high", "low", "ok" or ""."""
    if rt is None:
        return ""
    if rt > target * 1.2:
        return "high"
    return "low" if rt < target * 0.8 else "ok"


def analyse(room, finish, method="sabine", door=None, opened=0, riser=None, people=0):
    shape = room_shape(room, riser)
    areas, surface, volume = shape["areas"], shape["surface"], shape["volume"]
    opening = []
    for d in door_list(door):
        size = door_size(room, d)
        opening.append({"wall": d["wall"], "area": size["width"] * size["height"], "material": d["material"]})
    extra = []
    if shape["riser_area"]:
        # The riser has its own material, or the floor's if none is chosen.
        chosen = (riser or {}).get("material")
        material = chosen if chosen in MATERIALS else finish["floor"]["base"]
        extra.append({"material": material, "area": shape["riser_area"]})
    totals, overflow = total_absorption(areas, open_curtains(areas, finish, opened, opening), opening, extra)
    totals = [total + people * each for total, each in zip(totals, PERSON)]
    rt = [eyring(volume, surface, a) if method == "eyring" else sabine(volume, a) for a in totals]
    return {
        "areas": areas,
        "surface": surface,
        "volume": volume,
        "absorption": totals,
        "rt": rt,
        "overflow": overflow,
    }


def choose_method(room, finish, door=None, opened=0, riser=None):
    """The web app's automatic choice: Eyring above 20% mean absorption at 500 Hz.

    Pass the treated room, and use the same method for before and after.
    """
    probe = analyse(room, finish, "sabine", door, opened, riser)
    mean = probe["absorption"][BANDS.index(500)] / probe["surface"]
    return "eyring" if math.floor(mean * 100 + 0.5) > 20 else "sabine"
