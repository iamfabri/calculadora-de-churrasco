// Words and can size for each language.
const TEXT = {
  pt: { locale: "pt-BR", canMl: 350, pieces: ["unidade", "unidades"], cans: "latas", list: "Lista do churrasco", people: ["pessoa", "pessoas"] },
  en: { locale: "en-AU", canMl: 375, pieces: ["piece", "pieces"], cans: "cans", list: "Barbie shopping list", people: ["person", "people"] },
  es: { locale: "es-AR", canMl: 355, pieces: ["unidad", "unidades"], cans: "latas", list: "Lista del asado", people: ["persona", "personas"] },
};
const text = TEXT[document.documentElement.lang.slice(0, 2)];
const number = new Intl.NumberFormat(text.locale, { maximumFractionDigits: 1 });
const count = (value, [one, many]) => `${number.format(value)} ${value === 1 ? one : many}`;
// A small amount of meat never shows as zero.
const kilos = (value) => number.format(value && Math.max(value, 0.1));

// Rule of thumb for up to four hours: meat in grams and drinks in liters per person,
// charcoal in kg per kg of meat, ice in kg per liter of drink to chill. Sources are listed in the README.
const STANDARD = { men: 450, women: 350, kids: 200, garlic: 1, beer: 1.5, soda: 1, water: 0.5, coal: 1, chill: 0.5 };
// Light and big crowds scale what people eat and drink.
const APPETITE = { light: 0.8, standard: 1, big: 1.25 };
// Longer barbecues eat a little more and drink a lot more (up to 4 h, 4 to 6 h, over 6 h).
const FOOD_FACTOR = [1, 1.15, 1.3];
const DRINK_FACTOR = [1, 1.35, 1.7];

const form = document.getElementById("form");
const share = document.getElementById("share");

function read(id) {
  const value = Math.floor(Number(document.getElementById(id).value));
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), 999) : 0;
}

// After a field is edited it shows the number that is counted: whole, within the limits,
// and never more beer drinkers than adults.
function tidy() {
  for (const input of form.querySelectorAll('input[type="number"]')) input.value = read(input.id);
  document.getElementById("drinkers").value = Math.min(read("drinkers"), read("men") + read("women"));
}

// Highest own number accepted, so the sums stay readable.
const OWN_MAX = 10000;

// The numbers in use: the person's own, or the rule of thumb scaled by appetite.
function perPerson() {
  const appetite = form.elements.appetite.value;
  if (appetite !== "custom") return { per: STANDARD, appetite: APPETITE[appetite] };
  const per = {};
  for (const input of document.querySelectorAll("[data-per]")) {
    const value = Number(input.value);
    per[input.dataset.per] = input.value !== "" && value >= 0 ? Math.min(value, OWN_MAX) : STANDARD[input.dataset.per];
  }
  return { per, appetite: 1 };
}

function calculate() {
  const men = read("men"), women = read("women"), kids = read("kids");
  const adults = men + women, people = adults + kids;
  const drinkers = Math.min(read("drinkers"), adults);
  const duration = Number(form.elements.duration.value);
  const { per, appetite } = perPerson();
  const food = FOOD_FACTOR[duration] * appetite, drink = DRINK_FACTOR[duration] * appetite;
  const meatKg = (men * per.men + women * per.women + kids * per.kids) * food / 1000;
  const up = (value) => Math.ceil(Number(value.toFixed(6))); // ignores floating point dust
  const beer = up(drinkers * per.beer * drink);
  // Beer drinkers and kids take less soft drink than other adults.
  const soda = up(((adults - drinkers) + drinkers * 0.4 + kids * 0.6) * per.soda * drink);
  const water = up(people * per.water * drink);
  return {
    people,
    drinkers,
    items: {
      beef: `${kilos(meatKg * 0.65)} kg`,
      chicken: `${kilos(meatKg * 0.15)} kg`,
      sausage: `${kilos(meatKg * 0.2)} kg`,
      garlic: count(up(people * per.garlic * food), text.pieces),
      beer: beer ? `${number.format(beer)} L (${number.format(up(beer * 1000 / text.canMl))} ${text.cans})` : "0 L",
      soda: `${number.format(soda)} L`,
      water: `${number.format(water)} L`,
      coal: `${number.format(up(meatKg * per.coal))} kg`,
      ice: `${number.format(up((beer + soda + water) * per.chill))} kg`,
    },
  };
}

function shareText(result) {
  const lines = [`*${text.list}* (${count(result.people, text.people)})`];
  for (const output of document.querySelectorAll("[data-item]")) {
    lines.push(`• ${output.previousElementSibling.textContent}: ${output.textContent}`);
  }
  lines.push("", location.href.split(/[?#]/)[0]);
  return lines.join("\n");
}

function update() {
  const result = calculate();
  for (const output of document.querySelectorAll("[data-item]")) output.textContent = result.items[output.dataset.item];
  if (result.people) share.href = `https://wa.me/?text=${encodeURIComponent(shareText(result))}`;
  else share.removeAttribute("href");
}

for (const button of document.querySelectorAll("[data-step]")) {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.for);
    input.value = Math.min(Math.max(read(input.id) + Number(button.dataset.step), 0), 999);
    tidy();
    update();
  });
}
function showCustom() {
  document.getElementById("custom").hidden = form.elements.appetite.value !== "custom";
}
// Own numbers are remembered on this device only.
function save() {
  const values = Object.fromEntries([...document.querySelectorAll("[data-per]")].map((input) => [input.dataset.per, input.value]));
  try { localStorage.setItem("per-person", JSON.stringify(values)); } catch {}
}
try {
  const saved = JSON.parse(localStorage.getItem("per-person")) || {};
  // Anything saved that is not a number from zero up leaves the rule of thumb in the field.
  for (const input of document.querySelectorAll("[data-per]")) {
    const kept = saved[input.dataset.per];
    if (Number(kept) >= 0) input.value = Number(kept) > OWN_MAX ? OWN_MAX : kept;
    if (input.value === "") input.value = STANDARD[input.dataset.per];
  }
} catch {}

// Goes back to the rule of thumb: restores its numbers and closes the panel.
document.getElementById("reset").addEventListener("click", () => {
  for (const input of document.querySelectorAll("[data-per]")) input.value = STANDARD[input.dataset.per];
  form.elements.appetite.value = "standard";
  save();
  showCustom();
  update();
  // The panel closed with the focus inside it.
  form.querySelector('[value="standard"]').focus();
});
document.querySelector("main").addEventListener("input", (event) => {
  if (event.target.dataset.per) save();
  showCustom();
  update();
});
form.addEventListener("change", () => {
  tidy();
  update();
});
// A blank or negative own number goes back to the rule of thumb, which is what gets counted,
// and a number over the limit shows the limit.
document.getElementById("custom").addEventListener("change", (event) => {
  const input = event.target;
  if (input.value !== "" && Number(input.value) >= 0 && Number(input.value) <= OWN_MAX) return;
  input.value = Number(input.value) > OWN_MAX ? OWN_MAX : STANDARD[input.dataset.per];
  save();
  update();
});
showCustom();
form.addEventListener("submit", (event) => event.preventDefault());

document.getElementById("theme").addEventListener("click", () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("theme", root.dataset.theme); } catch {}
});

update();
