// "How to use": opens on the first visit, then from its button. Highlights one part of the page at a time, with a fixed card that explains it.
const TOUR = [
  ["#examples", "Start with an example room", "For your own room, pick a type, then press “Reset to empty room”."],
  [".dims", "Room size", "Enter the width, length and height in metres."],
  ["#chips", "Choose a surface", "Pick the floor, ceiling or a wall to edit."],
  ["#inspector .pick", "Surface material", "This is the surface itself. Press it to change its material."],
  ["#inspector .add", "Add to the list", "Press “+ Add material” to put something on this surface, such as a panel or a rug. Then set its material, size and number of pieces."],
  ["#inspector .own", "Not in the list?", "Open this to add your own material, using the values from its product data sheet."],
  ["#doorAdd", "Doors and more", "Press “+ Add door” to add a door. People and risers are just above."],
  ["#stateSeg", "Before and After", "“Before” is the room as it is. Switch to “After” to try changes and compare."],
  [".verdict", "Result", "RT60 is how long sound lingers. Check whether it is within the recommended range."],
  ["#reportOpen", "Save a report", "Press “Print report”, then choose “Save as PDF”."],
];

{
  const card = document.createElement("div");
  card.id = "tour";
  card.hidden = true;
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-labelledby", "tourTitle");
  card.innerHTML = `<div aria-live="polite"><small id="tourCount" class="muted"></small><h2 id="tourTitle"></h2><p id="tourText"></p></div>
    <div class="tour-bar"><button type="button" data-go="close">Close</button><span><button type="button" data-go="-1">Back</button> <button type="button" data-go="1" class="tour-next"></button></span></div>`;
  document.body.append(card);
  const open = document.getElementById("tourOpen");
  const [back, next] = [card.querySelector('[data-go="-1"]'), card.querySelector(".tour-next")];
  let at = 0, target = null;

  const close = () => { target?.classList.remove("tour-target"); card.hidden = true; open.focus(); };
  const show = (i) => {
    target?.classList.remove("tour-target");
    at = i;
    const [selector, title, text] = TOUR[i];
    target = document.querySelector(selector);
    target.classList.add("tour-target");
    document.getElementById("tourCount").textContent = `${i + 1} of ${TOUR.length}`;
    document.getElementById("tourTitle").textContent = title;
    document.getElementById("tourText").textContent = text;
    back.disabled = i === 0;
    next.textContent = i === TOUR.length - 1 ? "Done" : "Next";
    card.hidden = false;
    // Keep the highlighted part clear of the card at the bottom of the screen.
    const box = target.getBoundingClientRect();
    scrollBy(0, box.top - Math.max(70, (innerHeight - card.offsetHeight - box.height) / 2));
    next.focus({ preventScroll: true });
  };

  open.addEventListener("click", () => show(0));
  card.addEventListener("click", (e) => {
    const go = e.target.dataset.go;
    if (!go) return;
    const to = at + Number(go);
    if (go === "close" || to >= TOUR.length) close(); else show(to);
  });
  addEventListener("keydown", (e) => e.key === "Escape" && !card.hidden && close());

  // Opens by itself on the first visit only.
  try {
    if (!localStorage.getItem("rt60-tour-seen")) {
      localStorage.setItem("rt60-tour-seen", "1");
      show(0);
    }
  } catch { /* storage blocked: the button still works */ }
}
