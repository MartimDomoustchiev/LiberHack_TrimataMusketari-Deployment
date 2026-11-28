import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const css = read("../src/app/globals.css");
const phoneTheme = read("../mobile/src/theme.ts");

function block(source: string, opening: string, closing = "}") {
  const start = source.indexOf(opening);
  expect(start, opening).toBeGreaterThanOrEqual(0);
  const content = start + opening.length;
  return source.slice(content, source.indexOf(closing, content));
}

function webTokens(selector: string) {
  return Object.fromEntries(Array.from(block(css, selector).matchAll(/--([\w-]+):\s*([^;]+);/g),
    ([, key, value]) => [key, value]));
}

const light = webTokens(":root {");
const systemDark = webTokens(':root:not([data-theme="light"]) {');
const explicitDark = webTokens(':root[data-theme="dark"] {');
const band = webTokens(".bg-ink-band {");
const phone = Object.fromEntries(Array.from(block(phoneTheme, "export const theme = {").matchAll(/(\w+):\s*'(#[\da-f]{6})'/g),
  ([, key, value]) => [key, value]));

function channels(hex: string) {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error(`Expected a six-digit hex color, got ${hex}`);
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
}

function luminance(hex: string) {
  const [red, green, blue] = channels(hex).map((byte) => {
    const value = byte / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground: string, background: string) {
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

type Pair = readonly [foreground: string, background: string, minimum?: number];

const on = (inks: string[], surfaces: string[]): Pair[] =>
  inks.flatMap((ink) => surfaces.map((surface): Pair => [ink, surface]));

function checkPairs(label: string, tokens: Record<string, string>, pairs: Pair[]) {
  const color = (key: string) => key.startsWith("#") ? key : tokens[key];
  const rows = pairs.map(([ink, surface, minimum = 4.5]) => {
    const ratio = contrast(color(ink), color(surface));
    expect(ratio, `${label}: ${ink} on ${surface}`).toBeGreaterThanOrEqual(minimum);
    return `${ink} / ${surface}\t${ratio.toFixed(2)}`;
  });
  if (process.env.PRINT_PALETTE_CONTRAST === "1") console.log(`${label}\n${rows.join("\n")}`);
}

it("keeps both dark palettes identical", () => {
  expect(explicitDark).toEqual(systemDark);
  expect(Object.keys(explicitDark).sort()).toEqual(Object.keys(light).filter((key) => !key.startsWith("font-")).sort());
});

const paper = ["background", "surface", "surface-2", "sand-soft"];
const sharedWebPairs: Pair[] = [
  ...on(["heading", "foreground", "muted"], [...paper, "brand-soft", "flame-soft", "peach-soft", "sun-soft"]),
  ...on(["brand"], [...paper, "brand-soft", "flame-soft", "peach-soft", "sun-soft"]),
  ...on(["accent-text", "flame-ink", "sun-ink", "lagoon-ink"], ["background", "surface", "surface-2"]),
  ...on(["success", "danger"], ["background", "surface"]),
  ["heading", "success-soft"], ["heading", "danger-soft"],
  ["lagoon-ink", "brand-soft"], ["lagoon-ink", "lavender"],
  ["brand-fg", "brand"], ["background", "flame"], ["on-sand", "sand"],
  ["success", "success-soft"], ["danger", "danger-soft"],
  ["surface", "success"], ["surface", "danger"],
  ...on(["#f6ece1", "#ffffff"], ["ink-band", "band-panel"]),
  ["band-button-ink", "band-button"],
  ["#2a1a12", "#ffffff"], ["#6b5444", "#ffffff"],
  ["band-button", "ink-band", 3], ["band-button", "band-panel", 3],
  ["flame", "sand-soft", 3], ["accent-2", "sand-soft", 3],
];

it.each([["web light", light], ["web system dark", systemDark], ["web explicit dark", explicitDark]] as const)(
  "%s meets WCAG AA for palette text",
  (label, colors) => {
    const tones = Object.keys(colors).filter((key) => key.endsWith("-ink"));
    expect(tones).toHaveLength(5);
    checkPairs(label, {
      ...colors,
      "band-button": band.brand,
      "band-button-ink": band["brand-fg"],
      // Conservative bound for the dashboard's tinted inset over both decorative glows.
      "band-panel": "#875f4c",
    }, [
      ...sharedWebPairs,
      ...tones.map((tone): Pair => [tone, tone.replace(/-ink$/, "-soft")]),
      ...(label === "web light" ? on(["heading", "foreground", "muted", "brand"], ["sand"]) : []),
    ]);
  },
);

it("uses sand controls on brown bands", () => {
  expect(band.brand).toBe("#dfbfa0");
  expect(band["brand-fg"]).toBe("#2a1a12");
  expect(light["ink-band"]).toBe("#5a2c1a");
  expect(explicitDark["ink-band"]).toBe(light["ink-band"]);
});

it("keeps initials, shared images and account emails readable", () => {
  const avatars = block(read("../src/components/ui.tsx"), "const AVATAR_GRADIENTS = [", "];");
  const stops = [...avatars.matchAll(/(?:from|to)-\[(#[\da-f]{6})\]/g)].map(([, color]) => color);
  expect(stops).toHaveLength(10);
  checkPairs("web images and email", {}, [
    ...on(["#ffffff"], stops),
    ...on(["#2a1a12", "#6b5444", "#0c45b0"], ["#f6ece1", "#fffaf4"]),
    ["#3a2a20", "#fffaf4"],
  ]);
});

it("keeps phone type and map states readable", () => {
  expect([phone.background, phone.orange, phone.brand, phone.softOrange]).toEqual(
    ["#f6ece1", "#7a3e26", "#0c45b0", "#dfbfa0"],
  );
  checkPairs("phone", phone, [
    ...on(["ink", "text", "muted"], ["background", "card", "cream", "softOrange", "lavender", "silverSoft"]),
    ...on(["brand", "violet"], ["background", "card", "cream", "softOrange", "lavender"]),
    ...on(["#ffffff"], ["brand", "orange", "success", "danger"]),
    ...on(["card"], ["orange", "ember", "brand", "violet"]),
    ["ember", "softOrange"], ["onDark", "orange"],
    ["onDark", "ink"], ["onDark", "text"],
    ["success", "successBg"], ["danger", "dangerBg"], ["danger", "#f8cfca"],
    ["ink", "successBg"], ["ink", "dangerBg"],
    ["goldInk", "goldSoft"], ["goldInk", "card"], ["goldInk", "cream"],
    ["#7a5200", "#fff3d1"],
    ["orange", "softOrange", 3], ["softOrange", "ember", 3],
    ["trail", "softOrange", 3], ["#ffffff", "trail", 3],
    ["gold", "orange", 3], ["#b84e00", "cream", 3],
  ]);
});
