const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

class Element {
  constructor() {
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.listeners = {};
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(key, value) { this.attributes[key] = value; }
  removeAttribute(key) { delete this.attributes[key]; }
  addEventListener(type, callback) { this.listeners[type] = callback; }
  getBoundingClientRect() { return { left: 270, top: 400, width: 260, height: 200 }; }
  querySelectorAll() {
    return this.children.flatMap(child => [
      ...(child.attributes["aria-describedby"] ? [child] : []),
      ...child.querySelectorAll()
    ]);
  }
}

function setup(saved) {
  const elements = Object.fromEntries(["zonePickerList", "timezoneTooltip", "addZoneButton", "worldClocks"].map(key => [key, new Element()]));
  const store = new Map(saved ? [["night-display-settings", JSON.stringify(saved)]] : []);
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : ["2026-01-15T00:00:00Z"])); }
  }
  const document = { activeElement: null, createElement: () => new Element() };
  const context = vm.createContext({
    Intl, Date: FixedDate, elements, document,
    window: { innerWidth: 390, innerHeight: 800 },
    Option: class extends Element {
      constructor(text, value) { super(); this.textContent = text; this.value = value; }
    },
    localStorage: { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) },
    refreshWeather() {}, applySettings() {}, getLocalTimeZone: () => "Asia/Kuala_Lumpur",
    lastWorldClockKey: "", weatherRotationIndex: 0
  });
  const constants = script.slice(0, script.indexOf("    const state = loadSettings();"));
  const normalization = script.slice(script.indexOf("    function loadSettings()"), script.indexOf("    function normalizeBackgroundChoice()"));
  const controls = script.slice(script.indexOf("    function makeTimezoneOption("), script.indexOf("    function getWeatherMeta("));
  const weather = script.slice(script.indexOf("    function getWeatherOption("), script.indexOf("    function getWeatherUrl("));
  const render = script.slice(script.indexOf("    function renderWorldClocks("), script.indexOf("    function resizeCanvas("));
  vm.runInContext(constants + normalization + controls + weather + render + "\nglobalThis.state = loadSettings();", context);
  return { elements, document, context, run: code => vm.runInContext(code, context), store };
}

test("inline script compiles", () => {
  assert.doesNotThrow(() => new Function(script));
});

test("offsets are sorted, unique, and include positive/negative fractional offsets", () => {
  const app = setup();
  const offsets = Array.from(app.run("gmtOffsets"));
  assert.equal(offsets[0], -720);
  assert.equal(offsets.at(-1), 840);
  assert.deepEqual(offsets, [...new Set(offsets)].sort((a, b) => a - b));
  for (const offset of [-570, -210, -150, 0, 330, 345, 525, 765, 825]) assert.ok(offsets.includes(offset));
  assert.equal(app.run("formatOffsetMinutes(480)"), "GMT+8");
  assert.equal(app.run("formatOffsetMinutes(-210)"), "GMT-3:30");
  assert.equal(app.run("formatOffsetMinutes(345)"), "GMT+5:45");
  assert.equal(app.run("formatOffsetMinutes(0)"), "GMT+0");
});

test("country examples include Malaysia and Singapore, and respect seasonal offsets", () => {
  const app = setup();
  assert.match(app.run("getOffsetDescription(480)"), /Malaysia/);
  assert.match(app.run("getOffsetDescription(480)"), /Singapore/);
  assert.match(app.run("getOffsetDescription(345)"), /Nepal/);
  assert.equal(app.run('getZoneOffsetMinutes("Europe/London", new Date("2026-01-15T00:00Z"))'), 0);
  assert.equal(app.run('getZoneOffsetMinutes("Europe/London", new Date("2026-07-15T00:00Z"))'), 60);
  assert.match(app.run('getOffsetDescription(60, new Date("2026-07-15T00:00Z"))'), /United Kingdom/);
  assert.doesNotMatch(app.run('getOffsetDescription(0, new Date("2026-07-15T00:00Z"))'), /United Kingdom/);
  assert.match(app.run('getOffsetDescription(765, new Date("2026-01-15T00:00Z"))'), /Seasonal examples:[\s\S]*Chatham/);
});

test("every offered offset has a current or seasonal example", () => {
  const app = setup();
  for (const offset of app.run("gmtOffsets")) {
    assert.doesNotMatch(app.run(`getOffsetDescription(${offset})`), /No example locations/, String(offset));
  }
});

test("legacy city clocks convert at their current offsets and retain weather cities", () => {
  const app = setup({ worldClocks: [{ label: "Sydney", zone: "Australia/Sydney" }, { label: "London", zone: "Europe/London" }] });
  assert.equal(app.run("state.worldClocks[0].offsetMinutes"), 660);
  assert.equal(app.run("state.worldClocks[1].offsetMinutes"), 0);
  assert.equal(app.run("state.worldClocks[0].zone"), "Australia/Sydney");
  assert.equal(app.run("getWeatherClocks()[1].weatherLabel"), "Sydney");
  assert.equal(JSON.parse(app.store.get("night-display-settings")).worldClocks[0].offsetMinutes, 660);
});

test("saved fixed offsets and zero survive normalization", () => {
  const app = setup({ worldClocks: [{ zone: "Australia/Sydney", offsetMinutes: 600 }, { zone: "Asia/Tokyo", offsetMinutes: 0 }] });
  assert.equal(app.run("state.worldClocks[0].offsetMinutes"), 600);
  assert.equal(app.run("state.worldClocks[1].offsetMinutes"), 0);
  app.run("saveSettings()");
  assert.equal(JSON.parse(app.store.get("night-display-settings")).worldClocks[0].offsetMinutes, 600);
  app.run("state = loadSettings()");
  assert.equal(app.run("state.worldClocks[0].offsetMinutes"), 600);
});

test("malformed saved entries fall back safely and preserve the six-clock limit", () => {
  const app = setup({ worldClocks: [null, {}, { zone: "not-a-zone" }] });
  assert.equal(app.run("state.worldClocks.length"), 3);
  assert.equal(app.run('normalizeWorldClocks(Array(9).fill({ zone: "UTC" })).length'), 6);
});

test("GMT selection saves the fixed value, prefers Kuala Lumpur, and ignores invalid choices", () => {
  const app = setup({ worldClocks: [{ zone: "Europe/London" }] });
  app.run('setWorldClock(0, "480")');
  assert.equal(app.run("state.worldClocks[0].label"), "GMT+8");
  assert.equal(app.run("state.worldClocks[0].zone"), "Asia/Kuala_Lumpur");
  assert.equal(JSON.parse(app.store.get("night-display-settings")).worldClocks[0].offsetMinutes, 480);
  app.run('setWorldClock(0, "bogus")');
  assert.equal(app.run("state.worldClocks[0].offsetMinutes"), 480);
});

test("picker shows GMT labels with a focusable info button and selectable current value", () => {
  const app = setup({ worldClocks: [{ zone: "Asia/Kuala_Lumpur" }] });
  app.run("renderZoneControls()");
  const [select, info, remove] = app.elements.zonePickerList.children[0].children;
  assert.ok(select.children.every(option => /^GMT[+-]/.test(option.textContent)));
  assert.equal(select.children.find(option => option.selected).textContent, "GMT+8");
  assert.match(info.attributes["aria-label"], /Countries and cities using GMT\+8/);
  assert.equal(info.type, "button");
  info.listeners.pointerenter();
  assert.equal(app.elements.timezoneTooltip.hidden, false);
  assert.match(app.elements.timezoneTooltip.textContent, /Singapore/);
  assert.equal(info.attributes["aria-describedby"], "timezoneTooltip");
  assert.equal(app.elements.timezoneTooltip.style.left, "114px");
  app.document.activeElement = info;
  info.listeners.pointerleave();
  assert.equal(app.elements.timezoneTooltip.hidden, false);
  info.listeners.blur();
  assert.equal(app.elements.timezoneTooltip.hidden, true);
  info.listeners.click();
  assert.equal(app.elements.timezoneTooltip.hidden, false);
  assert.equal(remove.disabled, true);
});

test("quarter-hour offsets roll the date forward and negative offsets roll it back", () => {
  const app = setup({ worldClocks: [{ zone: "Asia/Kathmandu", offsetMinutes: 345 }, { zone: "America/St_Johns", offsetMinutes: -210 }] });
  app.run('renderWorldClocks(new Date("2026-01-01T23:30:00Z"), { force: true })');
  assert.match(app.elements.worldClocks.children[0].children[1].textContent, /5:15/);
  assert.match(app.elements.worldClocks.children[0].children[2].textContent, /Jan 2/);
  app.run('renderWorldClocks(new Date("2026-01-01T00:30:00Z"), { force: true })');
  assert.match(app.elements.worldClocks.children[1].children[1].textContent, /9:00/);
  assert.match(app.elements.worldClocks.children[1].children[2].textContent, /Dec 31/);
});

test("fixed clock does not jump with its representative city's daylight saving", () => {
  const app = setup({ worldClocks: [{ zone: "Europe/London", offsetMinutes: 0 }] });
  app.run('renderWorldClocks(new Date("2026-07-15T12:00:00Z"), { force: true })');
  assert.match(app.elements.worldClocks.children[0].children[1].textContent, /12:00/);
  assert.match(app.elements.worldClocks.children[0].children[0].textContent, /GMT\+0/);
});

test("add/remove respects limits and new clocks use unused offsets", () => {
  const app = setup({ worldClocks: [{ zone: "Australia/Sydney" }] });
  app.run("addWorldClock()");
  assert.equal(app.run("state.worldClocks.length"), 2);
  assert.notEqual(app.run("state.worldClocks[0].offsetMinutes"), app.run("state.worldClocks[1].offsetMinutes"));
  for (let i = 0; i < 8; i++) app.run("addWorldClock()");
  assert.equal(app.run("state.worldClocks.length"), 6);
  for (let i = 0; i < 8; i++) app.run("removeWorldClock(0)");
  assert.equal(app.run("state.worldClocks.length"), 1);
});

test("offset without a current weather city does not fetch unrelated Greenwich weather", () => {
  const app = setup({ worldClocks: [{ zone: "Europe/London" }] });
  app.run('setWorldClock(0, "765")');
  assert.equal(app.run("state.worldClocks[0].offsetMinutes"), 765);
  assert.equal(app.run("getWeatherOption(state.worldClocks[0])"), null);
  app.run('setWorldClock(0, "-720")');
  assert.equal(app.run("getWeatherOption(state.worldClocks[0])"), null);
});

test("local weather deduplication keeps fixed clocks with a different offset", () => {
  const app = setup({ worldClocks: [{ zone: "Asia/Kuala_Lumpur", offsetMinutes: 540 }] });
  assert.equal(app.run("getWeatherClocks().length"), 2);
  app.run("state.worldClocks[0].offsetMinutes = 480");
  assert.equal(app.run("getWeatherClocks().length"), 1);
});
