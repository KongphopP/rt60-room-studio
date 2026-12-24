// Material picker window: category buttons, search, and one row per material with its texture and α.
const CATEGORY_ORDER = ["My materials", "Common"];
const categoryOf = (key) => MATERIALS[key][4] || "Common";
const picker = { category: "Common", current: null, onPick: null };

function renderPickerList() {
  const words = $("pickerSearch").value.toLowerCase().split(/\s+/).filter(Boolean);
  // Searching looks in every category.
  const keys = Object.keys(MATERIALS).filter((key) => words.length
    ? words.every((w) => `${MATERIALS[key][0]} ${MATERIALS[key][1]} ${categoryOf(key)}`.toLowerCase().includes(w))
    : categoryOf(key) === picker.category);
  const present = [...new Set(Object.keys(MATERIALS).map(categoryOf))]
    .sort((a, b) => ((CATEGORY_ORDER.indexOf(a) + 1 || 9) - (CATEGORY_ORDER.indexOf(b) + 1 || 9)) || a.localeCompare(b));
  $("pickerChips").innerHTML = present.map((name) =>
    `<button type="button" data-category="${escapeHtml(name)}" aria-pressed="${!words.length && name === picker.category}">${escapeHtml(name)}</button>`).join("");
  $("pickerList").innerHTML = keys.map((key) => {
    const [name, other, alpha] = MATERIALS[key];
    return `<button type="button" data-key="${key}" aria-pressed="${key === picker.current}">${swatch(key)}
      <span>${escapeHtml(name)}${other === name ? "" : `<small>${escapeHtml(other)}</small>`}</span>
      <em title="Absorption coefficient at 500 Hz"><i style="width:${Math.min(1, alpha[2]) * 100}%"></i><b>${alpha[2].toFixed(2)}</b></em></button>`;
  }).join("") || `<p class="muted">No material matches. Close this and add your own.</p>`;
}

function openPicker(title, current, onPick) {
  Object.assign(picker, { current, onPick, category: categoryOf(current) });
  $("pickerTitle").textContent = title;
  $("pickerSearch").value = "";
  renderPickerList();
  $("picker").showModal();
  // Only with a mouse: on a touch screen this would open the keyboard over the list.
  if (matchMedia("(pointer: fine)").matches) $("pickerSearch").focus();
  $("pickerList").querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "center" });
}

$("pickerSearch").addEventListener("input", renderPickerList);
$("pickerClose").addEventListener("click", () => $("picker").close());
$("picker").addEventListener("click", (e) => {
  if (e.target === $("picker")) return $("picker").close(); // click on the backdrop
  const button = e.target.closest("button");
  if (button?.dataset.category) {
    picker.category = button.dataset.category;
    $("pickerSearch").value = "";
    renderPickerList();
  } else if (button?.dataset.key) {
    $("picker").close();
    picker.onPick(button.dataset.key);
  }
});
