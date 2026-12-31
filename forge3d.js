// =====================================================================
// PRINT FORGE (engine): type what you want to make, and this file builds it out of
// simple shapes (balls, boxes, cylinders, cones, rods and rings), then can
// SCULPT it with a real photo, and turns the result into 3D-print triangles.
//
// How it works (different from the Mini Maker):
//   1. Every shape is a "distance shape": for any point in space it can say
//      how far that point is from its surface (negative = inside it).
//      Shapes are blended together, or CUT out of each other.
//   2. A photo can change that answer too: points outside the photo's
//      outline are carved away, the photo can be "puffed" into a shape,
//      and its light and dark parts push the front surface in and out.
//   3. Space is split into a grid of tiny cubes (like voxels). Wherever the
//      surface passes between two grid points, a small piece of skin is
//      made ("surface nets"). The skin is always closed, so it prints.
// Units are millimeters; z is up; the front faces -y.
// =====================================================================

// ---------------------------------------------------------------------
// 0. HELPERS: small vector math, measuring, and saving the STL file
// ---------------------------------------------------------------------
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vCross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function vLength(a) { return Math.sqrt(vDot(a, a)); }
function vNormalize(a) {
  const length = vLength(a) || 1;
  return vScale(a, 1 / length);
}

function measureModel(tris) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const t of tris) {
    for (const p of t) {
      for (let k = 0; k < 3; k++) {
        if (p[k] < min[k]) min[k] = p[k];
        if (p[k] > max[k]) max[k] = p[k];
      }
    }
  }
  return { min: min, max: max, size: vSub(max, min) };
}

function makeStl(tris, title) {
  const buffer = new ArrayBuffer(84 + tris.length * 50);
  const view = new DataView(buffer);
  const header = String(title || "Print Forge model").slice(0, 79);
  for (let i = 0; i < header.length; i++) view.setUint8(i, header.charCodeAt(i) & 0x7f);
  view.setUint32(80, tris.length, true);

  let offset = 84;
  for (const t of tris) {
    const n = vNormalize(vCross(vSub(t[1], t[0]), vSub(t[2], t[0])));
    for (const value of [n, t[0], t[1], t[2]]) {
      view.setFloat32(offset, value[0], true);
      view.setFloat32(offset + 4, value[1], true);
      view.setFloat32(offset + 8, value[2], true);
      offset += 12;
    }
    view.setUint16(offset, 0, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "model/stl" });
}

// ---------------------------------------------------------------------
// 1. RECIPES: the shapes for each kind of thing
// ---------------------------------------------------------------------
function forgeShape(kind, at, size, extra) {
  return Object.assign({ kind: kind, op: "add", at: at, size: size }, extra || {});
}
const fBall = function (x, y, z, w, d, h, o) { return forgeShape("ball", [x, y, z], [w, d, h], o); };
const fBox = function (x, y, z, w, d, h, o) { return forgeShape("box", [x, y, z], [w, d, h], o); };
const fCan = function (x, y, z, w, d, h, o) { return forgeShape("cylinder", [x, y, z], [w, d, h], o); };
const fCone = function (x, y, z, w, d, h, o) { return forgeShape("cone", [x, y, z], [w, d, h], o); };
const fRod = function (a, b, d0, d1, o) {
  return forgeShape("rod", a, [d0, d1 == null ? d0 : d1, 0], Object.assign({ to: b }, o || {}));
};
const fRing = function (x, y, z, outer, thick, o) { return forgeShape("ring", [x, y, z], [outer, outer, thick], o); };
const fCut = function (shape) { shape.op = "cut"; return shape; };

// Makes a left/right copy of a list of shapes (x becomes -x).
function forgeMirror(shapes) {
  return shapes.map(function (s) {
    const copy = JSON.parse(JSON.stringify(s));
    copy.at[0] = -copy.at[0];
    if (copy.to) copy.to[0] = -copy.to[0];
    if (copy.turn) copy.turn = -copy.turn;
    if (copy.roll) copy.roll = -copy.roll;
    return copy;
  });
}
function forgeBoth(shapes) { return shapes.concat(forgeMirror(shapes)); }

// ----- people -----
function forgePerson(look, has) {
  const s = [];
  const short = look.short ? 0.8 : 1;
  const z = function (v) { return v * short; };
  const headSize = look.bigHead ? 14 : 11;
  const headZ = z(41) + (look.bigHead ? 2 : 0);
  if (look.robe) {
    s.push(fCone(0, 0, z(13), 20, 16, z(26), { top: 0.55 }));
  } else {
    s.push.apply(s, forgeBoth([
      fRod([3.5, 0, 0], [3, 0, z(21)], 5.5, 5),
      fBall(3.6, -2, 1.5, 6, 10, 4)
    ]));
  }
  s.push(fBall(0, 0, z(21), 14, 9, 7));                                   // hips
  s.push(fCone(0, 0, z(28), 13, 9, z(15), { top: 1.3 }));                  // chest, wider at the shoulders
  s.push.apply(s, forgeBoth([
    fRod([8.5, 0, z(34)], [10.5, -1, z(21)], 4.4, 3.8),                    // arms
    fBall(10.6, -1.2, z(20), 4.6, 4.6, 4.6)                                // hands
  ]));
  s.push(fRod([0, 0, z(35)], [0, 0, headZ - 3], 4.5));                     // neck
  s.push(fBall(0, 0, headZ, headSize, headSize, headSize + 1));            // head
  s.push(fBall(0, -headSize / 2 + 0.4, headZ - 0.5, 2.4, 2.4, 3));         // nose
  if (look.ears) {
    s.push.apply(s, forgeBoth([fRod([headSize / 2 - 1, 0, headZ], [headSize / 2 + 6, 1, headZ + 4], 3.5, 0.8)]));
  }
  if (look.hat || has.hat) {
    s.push(fCan(0, 0, headZ + headSize / 2 - 1, headSize + 9, headSize + 9, 1.6));
    s.push(fCone(0, 0, headZ + headSize / 2 + 6, headSize + 3, headSize + 3, 14, { top: 0.1 }));
  }
  if (look.helmet) {
    s.push(fBall(0, 0, headZ + 0.8, headSize + 1.6, headSize + 1.6, headSize + 2));
    s.push(fCut(fBox(0, -headSize / 2 - 0.5, headZ - 0.5, headSize * 0.7, 3, 2.2)));  // eye slit
    s.push(fCan(0, 0, headZ + headSize / 2 + 2.5, 2.2, 7, 5));                         // crest
  }
  if (look.crown || has.crown) {
    s.push(fRing(0, 0, headZ + headSize / 2 - 0.5, headSize + 2, 2.4));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      s.push(fCone(Math.cos(a) * headSize / 2, Math.sin(a) * headSize / 2, headZ + headSize / 2 + 2, 2.6, 2.6, 4));
    }
  }
  if (look.staff || has.staff) s.push(fRod([12, -2, 0], [12.5, -2, z(52)], 2.6), fBall(12.5, -2, z(53), 5, 5, 5));
  if (look.sword || has.sword) {
    s.push(fBox(-12, -3, z(12), 2.4, 1.2, z(24)), fBox(-12, -3, z(24.5), 2, 7, 1.6), fRod([-12, -3, z(25)], [-12, -3, z(29)], 1.8));
  }
  if (look.shield || has.shield) s.push(fCan(-11, -6, z(20), 16, 20, 2.5, { tip: 90 }), fBall(-11, -7.5, z(20), 4, 2, 4));
  if (has.wings) {
    s.push.apply(s, forgeBoth([fBox(10, 7, z(36), 20, 1.6, 12, { turn: -25, roll: -30 })]));
  }
  if (has.horns) s.push.apply(s, forgeBoth([fRod([3, 0, headZ + 4], [6, 2, headZ + 11], 3, 0.6)]));
  if (has.cape) s.push(fBox(0, 5, z(17), 16, 1.6, z(34), { tip: -6 }));
  if (has.tail) s.push(fRod([0, 4, z(20)], [0, 14, 1.5], 3.5, 1.5));
  return s;
}

// ----- four-legged animals (and dragons) -----
function forgeAnimal(a, has) {
  const s = [];
  const legH = a.legH || 14, len = a.len || 34, wide = a.wide || 14, tall = a.tall || 14;
  const bodyZ = legH + tall / 2 - 2;
  s.push(fBall(0, 0, bodyZ, wide, len, tall));
  const legX = wide / 2 - 2.5, legY = len / 2 - 5, legD = a.legD || 4.5;
  for (const lx of [-legX, legX]) {
    for (const ly of [-legY, legY]) {
      s.push(fRod([lx, ly, bodyZ - 2], [lx * 1.05, ly, 1], legD + 1, legD));
      s.push(fBall(lx * 1.05, ly - 1, 1.2, legD + 1.5, legD + 3, 3.2));
    }
  }
  const neck = a.neck == null ? 8 : a.neck;
  const head = a.head || 11;
  const headY = -len / 2 - neck * 0.55, headZ = bodyZ + tall / 2 + neck * 0.6;
  s.push(fRod([0, -len / 2 + 5, bodyZ + 2], [0, headY, headZ], a.neckD || 7, (a.neckD || 7) * 0.8));
  s.push(fBall(0, headY, headZ, head, head, head * 0.95));
  if (a.snout) s.push(fRod([0, headY, headZ - 1], [0, headY - head / 2 - a.snout, headZ - 2], head * 0.6, head * 0.45));
  const ear = a.ears;
  if (ear === "pointy") s.push.apply(s, forgeBoth([fCone(head * 0.32, headY + 1, headZ + head / 2 + 1.5, 4.5, 2.5, 6)]));
  if (ear === "round") s.push.apply(s, forgeBoth([fCan(head * 0.42, headY + 1, headZ + head / 2, 6, 6, 1.8, { tip: 80 })]));
  if (ear === "long") s.push.apply(s, forgeBoth([fRod([2, headY + 1, headZ + 3], [3.5, headY + 2.5, headZ + 17], 3.6, 2.6)]));
  if (ear === "big") s.push.apply(s, forgeBoth([fBall(head * 0.55 + 2, headY + 2, headZ, 9, 2.2, 12, { turn: 25 })]));
  if (ear === "floppy") s.push.apply(s, forgeBoth([fBall(head / 2, headY + 0.5, headZ - 2, 2.6, 5, 10)]));
  if (a.trunk) s.push(fRod([0, headY - head / 2, headZ - 1], [0, headY - head / 2 - 4, 1.5], 5, 3.2));
  if (a.tusks) s.push.apply(s, forgeBoth([fRod([2.5, headY - head / 2 + 1, headZ - 3], [3, headY - head / 2 - 4, headZ - 1], 2, 0.6)]));
  if (a.horns || has.horns) s.push.apply(s, forgeBoth([fRod([2.5, headY + 1, headZ + head / 2 - 1], [4.5, headY + 5, headZ + head / 2 + 7], 2.8, 0.6)]));
  if (a.horn) s.push(fRod([0, headY - 2, headZ + head / 2 - 1], [0, headY - 5, headZ + head / 2 + 10], 3, 0.5));
  if (a.mane) s.push(fBall(0, headY + 2, headZ, head + 6, head + 2, head + 6));
  if (a.fluffy) {
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2;
      s.push(fBall(Math.cos(t) * wide * 0.3, Math.sin(t) * len * 0.33, bodyZ + 2, 10, 10, 10));
    }
  }
  const tail = a.tail || "short";
  if (tail === "short") s.push(fRod([0, len / 2 - 1, bodyZ + 2], [0, len / 2 + 4, bodyZ + 3], 3.5, 2));
  if (tail === "long") s.push(fRod([0, len / 2 - 2, bodyZ], [0, len / 2 + 8, bodyZ - 4], 3.5, 2.6), fRod([0, len / 2 + 8, bodyZ - 4], [2, len / 2 + 16, 1.4], 2.6, 1.6));
  if (tail === "thin") s.push(fRod([0, len / 2 - 2, bodyZ], [0, len / 2 + 6, bodyZ - 5], 2, 1.6), fRod([0, len / 2 + 6, bodyZ - 5], [3, len / 2 + 14, 1], 1.6, 1.2));
  if (tail === "fluffy") s.push(fRod([0, len / 2 - 2, bodyZ], [0, len / 2 + 9, 3], 6, 4));
  if (tail === "dragon") {
    s.push(fRod([0, len / 2 - 3, bodyZ], [0, len / 2 + 9, bodyZ - 6], 7, 5), fRod([0, len / 2 + 9, bodyZ - 6], [5, len / 2 + 20, 2], 5, 2.5));
    s.push(fCone(5.5, len / 2 + 22, 2, 6, 6, 3, { tip: -90 }));
  }
  if (a.spikes) {
    for (let i = 0; i < 4; i++) s.push(fCone(0, -len / 4 + i * len / 6, bodyZ + tall / 2 - 0.5, 3, 4, 5));
  }
  if (a.wings || has.wings) {
    s.push.apply(s, forgeBoth([
      fRod([wide / 2 - 2, -3, bodyZ + 3], [wide / 2 + 14, 0, bodyZ + 18], 3, 1.6),
      fBox(wide / 2 + 6, 3, bodyZ + 11, 18, 12, 1.4, { roll: -42 })
    ]));
  }
  if (a.shell) s.push(fBall(0, 0, bodyZ + 1, wide + 8, len + 4, tall + 8));
  if (has.crown) s.push(fRing(0, headY, headZ + head / 2, head * 0.7, 2));
  return s;
}

const FORGE_PEOPLE = {
  person: {}, human: {}, man: {}, woman: {}, boy: {}, girl: {}, kid: {}, hero: {}, adventurer: {}, statue: {},
  me: {}, friend: {}, villager: {}, farmer: {}, warrior: { sword: true, shield: true },
  wizard: { robe: true, hat: true, staff: true, beard: true }, witch: { robe: true, hat: true, staff: true },
  mage: { robe: true, hat: true, staff: true }, sorcerer: { robe: true, staff: true }, priest: { robe: true },
  cleric: { robe: true, shield: true }, monk: { robe: true }, druid: { robe: true, staff: true },
  knight: { helmet: true, sword: true, shield: true }, paladin: { helmet: true, sword: true, shield: true },
  fighter: { sword: true, shield: true }, soldier: { helmet: true, sword: true }, guard: { helmet: true, sword: true },
  king: { crown: true, robe: true, sword: true }, queen: { crown: true, robe: true }, prince: { crown: true },
  princess: { crown: true, robe: true }, elf: { ears: true }, ranger: { ears: true, sword: true },
  goblin: { ears: true, short: true, bigHead: true }, kobold: { short: true, bigHead: true },
  gnome: { short: true, bigHead: true, hat: true }, dwarf: { short: true, helmet: true, sword: true },
  halfling: { short: true, bigHead: true }, orc: { ears: true, sword: true }, zombie: {}, vampire: { robe: true },
  pirate: { sword: true }, ninja: { sword: true }, astronaut: { helmet: true }, angel: { robe: true }
};

const FORGE_ANIMALS = {
  cat: { len: 30, wide: 12, tall: 12, legH: 11, legD: 4, neck: 5, head: 11, snout: 1, ears: "pointy", tail: "long" },
  kitten: { len: 24, wide: 11, tall: 11, legH: 8, legD: 4, neck: 4, head: 12, snout: 1, ears: "pointy", tail: "long" },
  dog: { len: 34, wide: 13, tall: 13, legH: 14, legD: 4.5, neck: 7, head: 11, snout: 5, ears: "floppy", tail: "short" },
  puppy: { len: 26, wide: 12, tall: 12, legH: 9, legD: 4.5, neck: 4, head: 13, snout: 3, ears: "floppy", tail: "short" },
  wolf: { len: 36, wide: 12, tall: 13, legH: 16, legD: 4.5, neck: 7, head: 11, snout: 6, ears: "pointy", tail: "fluffy" },
  fox: { len: 30, wide: 11, tall: 11, legH: 11, legD: 3.5, neck: 6, head: 10, snout: 5, ears: "pointy", tail: "fluffy" },
  horse: { len: 40, wide: 13, tall: 15, legH: 24, legD: 4.5, neck: 15, neckD: 8, head: 9, snout: 8, ears: "pointy", tail: "long" },
  pony: { len: 34, wide: 13, tall: 14, legH: 17, legD: 4.5, neck: 11, head: 10, snout: 6, ears: "pointy", tail: "long" },
  unicorn: { len: 40, wide: 13, tall: 15, legH: 24, legD: 4.5, neck: 15, neckD: 8, head: 9, snout: 8, ears: "pointy", tail: "long", horn: true },
  cow: { len: 40, wide: 18, tall: 17, legH: 15, legD: 5, neck: 5, head: 11, snout: 4, ears: "floppy", tail: "thin", horns: true },
  bull: { len: 40, wide: 19, tall: 18, legH: 15, legD: 5.5, neck: 4, head: 12, snout: 4, ears: "floppy", tail: "thin", horns: true },
  pig: { len: 32, wide: 18, tall: 16, legH: 8, legD: 5, neck: 2, head: 12, snout: 3, ears: "floppy", tail: "short" },
  bear: { len: 36, wide: 20, tall: 19, legH: 12, legD: 7, neck: 4, head: 14, snout: 4, ears: "round", tail: "short" },
  lion: { len: 38, wide: 15, tall: 15, legH: 15, legD: 5, neck: 5, head: 12, snout: 3, ears: "round", tail: "thin", mane: true },
  tiger: { len: 40, wide: 15, tall: 14, legH: 14, legD: 5, neck: 5, head: 12, snout: 3, ears: "round", tail: "long" },
  mouse: { len: 22, wide: 13, tall: 12, legH: 4, legD: 3, neck: 2, head: 11, snout: 4, ears: "round", tail: "thin" },
  rat: { len: 26, wide: 12, tall: 11, legH: 4, legD: 3, neck: 2, head: 10, snout: 5, ears: "round", tail: "thin" },
  rabbit: { len: 24, wide: 16, tall: 16, legH: 5, legD: 5, neck: 3, head: 13, snout: 1, ears: "long", tail: "short" },
  bunny: { len: 24, wide: 16, tall: 16, legH: 5, legD: 5, neck: 3, head: 13, snout: 1, ears: "long", tail: "short" },
  elephant: { len: 40, wide: 22, tall: 22, legH: 16, legD: 9, neck: 2, head: 17, ears: "big", tail: "thin", trunk: true, tusks: true },
  deer: { len: 34, wide: 12, tall: 13, legH: 22, legD: 3.5, neck: 12, head: 9, snout: 5, ears: "pointy", tail: "short", horns: true },
  sheep: { len: 30, wide: 18, tall: 16, legH: 12, legD: 3.5, neck: 3, head: 9, snout: 3, ears: "floppy", tail: "short", fluffy: true },
  goat: { len: 30, wide: 13, tall: 14, legH: 15, legD: 3.5, neck: 7, head: 9, snout: 4, ears: "floppy", tail: "short", horns: true },
  turtle: { len: 30, wide: 22, tall: 10, legH: 4, legD: 6, neck: 6, neckD: 5, head: 8, snout: 1, tail: "short", shell: true },
  tortoise: { len: 30, wide: 22, tall: 10, legH: 4, legD: 6, neck: 6, neckD: 5, head: 8, snout: 1, tail: "short", shell: true },
  dragon: { len: 36, wide: 16, tall: 15, legH: 14, legD: 5.5, neck: 18, neckD: 7, head: 11, snout: 7, tail: "dragon", horns: true, wings: true, spikes: true },
  dinosaur: { len: 40, wide: 16, tall: 15, legH: 14, legD: 6, neck: 20, neckD: 7, head: 10, snout: 5, tail: "dragon", spikes: true },
  lizard: { len: 30, wide: 12, tall: 8, legH: 4, legD: 4, neck: 4, head: 9, snout: 5, tail: "dragon" },
  griffon: { len: 36, wide: 15, tall: 15, legH: 16, legD: 5, neck: 8, head: 11, snout: 4, ears: "pointy", tail: "thin", wings: true },
  owlbear: { len: 34, wide: 20, tall: 20, legH: 12, legD: 7, neck: 3, head: 15, snout: 2, ears: "pointy", tail: "short" }
};

// Things that aren't people or animals. Each returns a list of shapes.
const FORGE_THINGS = {
  tower: function () {
    const s = [fCan(0, 0, 20, 24, 24, 40), fCan(0, 0, 41, 28, 28, 4)];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      s.push(fBox(Math.cos(a) * 12, Math.sin(a) * 12, 45, 4.5, 4.5, 5, { turn: a * 180 / Math.PI }));
    }
    s.push(fCut(fBox(0, -12, 6, 7, 6, 12)), fCut(fBall(0, -12, 12, 7, 6, 7)), fCut(fBox(0, -12, 27, 3, 6, 6)));
    return s;
  },
  castle: function () {
    const s = [fBox(0, 0, 9, 40, 40, 18, { blend: 0.3 })];
    s.push(fCut(fBox(0, 0, 14, 34, 34, 20)));                          // the open yard inside the walls
    for (const x of [-20, 20]) for (const y of [-20, 20]) {
      s.push(fCan(x, y, 13, 12, 12, 26), fCan(x, y, 27, 14, 14, 3), fCone(x, y, 34, 14, 14, 12));
    }
    s.push(fCut(fBox(0, -20, 6, 9, 8, 12)), fCut(fBall(0, -20, 12, 9, 8, 9)));
    s.push(fCan(0, 6, 16, 14, 14, 32), fCone(0, 6, 38, 16, 16, 14));   // the keep
    return s;
  },
  house: function () {
    return [
      fBox(0, 0, 11, 34, 26, 22, { blend: 0.3 }),
      fBox(0, -7.5, 27.5, 38, 18, 2.6, { tip: 38, blend: 0.3 }),
      fBox(0, 7.5, 27.5, 38, 18, 2.6, { tip: -38, blend: 0.3 }),
      fBox(10, 4, 33, 5, 5, 12),
      fCut(fBox(0, -13, 6, 7, 4, 13)),
      fCut(fBox(-10, -13, 13, 6, 3, 6)), fCut(fBox(10, -13, 13, 6, 3, 6))
    ];
  },
  tree: function () {
    return [fCone(0, 0, 11, 8, 8, 22, { top: 0.7 }), fBall(0, 0, 30, 26, 26, 22), fBall(-8, 2, 26, 16, 16, 14), fBall(8, -2, 27, 16, 16, 14), fBall(2, 4, 38, 16, 16, 14)];
  },
  pine: function () {
    return [fCan(0, 0, 4, 6, 6, 8), fCone(0, 0, 14, 30, 30, 14), fCone(0, 0, 24, 24, 24, 13), fCone(0, 0, 33, 17, 17, 12), fCone(0, 0, 41, 10, 10, 9)];
  },
  mushroom: function () {
    return [fBall(0, 0, 24, 36, 36, 22), fCut(fBox(0, 0, 13, 50, 50, 20)), fCone(0, 0, 12, 12, 12, 24, { top: 0.8 }), fBall(-8, -10, 31, 5, 5, 3), fBall(7, -9, 33, 4, 4, 3), fBall(0, -15, 27, 4, 4, 3)];
  },
  flower: function () {
    const s = [fCone(0, 0, 6, 20, 20, 12, { top: 1.35 }), fRod([0, 0, 10], [0, 0, 36], 3)];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      s.push(fBall(Math.cos(a) * 6, -1, 40 + Math.sin(a) * 6, 7, 3, 7));
    }
    s.push(fBall(0, -2, 40, 7, 4, 7), fBall(-5, 0, 22, 9, 2, 4, { roll: 30 }));
    return s;
  },
  cactus: function () {
    return [fRod([0, 0, 0], [0, 0, 40], 11, 10), fRod([0, 0, 18], [11, 0, 18], 6), fRod([11, 0, 18], [11, 0, 30], 6), fRod([0, 0, 24], [-10, 0, 24], 6), fRod([-10, 0, 24], [-10, 0, 33], 6)];
  },
  rock: function () {
    return [fBall(0, 0, 9, 30, 24, 18), fBall(6, 4, 15, 18, 16, 14), fBall(-7, -3, 14, 14, 14, 12)];
  },
  crystal: function () {
    return [fRod([0, 0, 0], [0, 0, 34], 10, 1.5), fRod([4, 2, 0], [12, 4, 22], 7, 1.2), fRod([-4, 0, 0], [-11, -3, 20], 7, 1.2), fRod([0, -4, 0], [3, -10, 16], 6, 1), fBall(0, 0, 1, 22, 18, 6)];
  },
  sword: function () {
    return [fBox(0, 8, 2, 7, 48, 3), fCone(0, 36, 2, 7, 3, 9, { tip: -90 }), fBox(0, -16.5, 2.5, 26, 5, 5), fRod([0, -19, 2.5], [0, -30, 2.5], 4.5), fBall(0, -32, 2.5, 7, 7, 7)];
  },
  dagger: function () {
    return [fBox(0, 4, 2, 6, 22, 3), fCone(0, 18, 2, 6, 3, 7, { tip: -90 }), fBox(0, -8, 2.5, 16, 4, 5), fRod([0, -10, 2.5], [0, -19, 2.5], 4), fBall(0, -20, 2.5, 6, 6, 6)];
  },
  axe: function () {
    return [fRod([0, -30, 2.5], [0, 22, 2.5], 5), fBall(8, 14, 2, 22, 18, 4), fCut(fBall(19, 14, 2, 10, 24, 10)), fBox(-4, 14, 2, 8, 6, 4)];
  },
  hammer: function () {
    return [fRod([0, -30, 2.5], [0, 18, 2.5], 5), fBox(0, 22, 5, 28, 12, 10, { blend: 0.4 })];
  },
  bow: function () {
    return [fRing(0, 0, 2, 50, 4), fCut(fBox(0, -16, 2, 60, 34, 10)), fRod([-23, 1, 2], [23, 1, 2], 1.2), fBox(0, 22.5, 2, 5, 3, 4)];
  },
  shield: function () {
    return [fCan(0, 0, 2.5, 36, 42, 5), fBall(0, 0, 4, 11, 11, 7), fBox(0, 0, 5, 4, 34, 2), fBox(0, 4, 5, 28, 4, 2)];
  },
  key: function () {
    return [fRing(0, -14, 2.5, 16, 5), fBox(0, 6, 2, 4.5, 30, 4), fBox(4, 17, 2, 5, 3, 4), fBox(4, 21, 2, 5, 3, 4)];
  },
  heart: function () {
    return [fBall(-7, 6, 3, 18, 18, 8), fBall(7, 6, 3, 18, 18, 8), fRod([-6, 4, 3], [0, -15, 3], 14, 3, { blend: 2 }), fRod([6, 4, 3], [0, -15, 3], 14, 3, { blend: 2 })];
  },
  star: function () {
    const s = [fCan(0, 0, 3, 14, 14, 6)];
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i / 5) * Math.PI * 2;
      s.push(fRod([0, 0, 3], [Math.cos(a) * 22, Math.sin(a) * 22, 3], 11, 2.5, { blend: 0.6 }));
    }
    return s;
  },
  moon: function () {
    return [fCan(0, 0, 2.5, 40, 40, 5), fCut(fCan(10, 4, 2.5, 34, 34, 12))];
  },
  coin: function () {
    return [fCan(0, 0, 1.5, 30, 30, 3), fRing(0, 0, 3, 28, 1.6), fBox(0, 0, 3.3, 3, 14, 1.4), fBox(0, 0, 3.3, 14, 3, 1.4)];
  },
  token: function () { return FORGE_THINGS.coin(); },
  ring: function () {
    return [fRing(0, 0, 10, 24, 4, { tip: 90 }), fBall(0, 0, 22.5, 7, 7, 6), fCone(0, 0, 20.5, 6, 6, 3)];
  },
  crown: function () {
    const s = [fCan(0, 0, 5, 30, 30, 10), fCut(fCan(0, 0, 6, 25, 25, 14))];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      s.push(fCone(Math.cos(a) * 13.5, Math.sin(a) * 13.5, 13, 5, 3, 8, { turn: a * 180 / Math.PI + 90 }));
      s.push(fBall(Math.cos(a) * 13.5, Math.sin(a) * 13.5, 17.5, 3, 3, 3));
    }
    return s;
  },
  mug: function () {
    return [fCan(0, 0, 18, 30, 30, 36), fCut(fCan(0, 0, 21, 25, 25, 36)), fRing(16, 0, 18, 18, 4.5, { tip: 90, turn: 90 })];
  },
  cup: function () { return FORGE_THINGS.mug(); },
  vase: function () {
    return [fBall(0, 0, 14, 28, 28, 26), fCone(0, 0, 32, 12, 12, 14, { top: 1.5 }), fCut(fCan(0, 0, 30, 10, 10, 50)), fCut(fBall(0, 0, 15, 22, 22, 20))];
  },
  pot: function () {
    // (the hole stops above the floor and leaves 3 mm walls, so the pot stays one piece)
    return [fCone(0, 0, 10, 26, 26, 20, { top: 1.3 }), fCan(0, 0, 20, 36, 36, 4), fCut(fCan(0, 0, 15, 22, 22, 20))];
  },
  bowl: function () {
    return [fBall(0, 0, 14, 40, 40, 28), fCut(fBall(0, 0, 15, 35, 35, 25)), fCut(fBox(0, 0, 24, 50, 50, 16))];
  },
  bottle: function () {
    return [fCan(0, 0, 12, 22, 22, 24), fBall(0, 0, 24, 22, 22, 12), fCan(0, 0, 33, 9, 9, 10), fCan(0, 0, 39, 8, 8, 5)];
  },
  potion: function () {
    return [fBall(0, 0, 13, 26, 26, 26), fCan(0, 0, 29, 8, 8, 10), fRing(0, 0, 31, 10, 2), fCan(0, 0, 35, 7, 7, 5), fCut(fBall(0, -13, 13, 10, 3, 6))];
  },
  barrel: function () {
    return [fBall(0, 0, 17, 30, 30, 50), fCut(fBox(0, 0, 41, 40, 40, 14)), fCut(fBox(0, 0, -7, 40, 40, 14)),
      fRing(0, 0, 6, 28.5, 2), fRing(0, 0, 28, 28.5, 2), fCut(fCan(0, 0, 34, 23, 23, 2))];
  },
  chest: function () {
    return [fBox(0, 0, 8, 34, 22, 16, { blend: 0.4 }), fCan(0, 0, 16, 22, 22, 34, { tip: 90, turn: 90 }),
      fBox(-9, 0, 8, 3, 23, 16, { blend: 0.2 }), fBox(9, 0, 8, 3, 23, 16, { blend: 0.2 }),
      fCan(-9, 0, 16, 23.5, 23.5, 3, { tip: 90, turn: 90, blend: 0.2 }), fCan(9, 0, 16, 23.5, 23.5, 3, { tip: 90, turn: 90, blend: 0.2 }), fBox(0, -11.5, 15, 5, 3, 6)];
  },
  dice: function () {
    const s = [fBox(0, 0, 9, 18, 18, 18, { blend: 0 })];
    s[0].round = 2.5;
    const pip = function (x, y, z) { s.push(fCut(fBall(x, y, z, 3.4, 3.4, 3.4))); };
    pip(0, 0, 18);                                                       // 1 on top
    pip(-4, -9, 13); pip(4, -9, 5);                                      // 2 on the front
    pip(9, -4, 13); pip(9, 0, 9); pip(9, 4, 5);                          // 3 on the right
    return s;
  },
  skull: function () {
    return [fBall(0, 0, 18, 26, 28, 26), fBox(0, -8, 6, 16, 12, 10, { blend: 3 }), fCut(fBall(-5.5, -13, 18, 7, 6, 7)), fCut(fBall(5.5, -13, 18, 7, 6, 7)),
      fCut(fCone(0, -14, 11, 3.5, 4, 5, { top: 0 })), fCut(fBox(0, -14.5, 4, 10, 2, 1.2))];
  },
  gravestone: function () {
    return [fBox(0, 0, 14, 26, 7, 28, { blend: 0.4 }), fCan(0, 0, 28, 26, 7, 1, { tip: 90 }), fCan(0, 0, 28, 26, 26, 7, { tip: 90 }), fBox(0, -2, 2, 34, 14, 4, { blend: 0.4 }),
      fCut(fBox(0, -3.8, 22, 3, 2, 12)), fCut(fBox(0, -3.8, 24, 10, 2, 3))];
  },
  pyramid: function () {
    const s = [];
    for (let i = 0; i < 6; i++) s.push(fBox(0, 0, 3 + i * 6, 40 - i * 7, 40 - i * 7, 6, { blend: 0 }));
    return s;
  },
  snowman: function () {
    return [fBall(0, 0, 10, 26, 26, 22), fBall(0, 0, 26, 19, 19, 17), fBall(0, 0, 39, 14, 14, 13), fCone(0, -9, 39, 3, 3, 7, { tip: 90 }),
      fCan(0, 0, 45.5, 18, 18, 1.5), fCan(0, 0, 50, 11, 11, 9), fBall(-2.5, -6.3, 41, 2, 2, 2), fBall(2.5, -6.3, 41, 2, 2, 2),
      fRod([8, 0, 29], [15, -2, 37], 2, 1.2), fRod([-8, 0, 29], [-15, -2, 37], 2, 1.2)];
  },
  ghost: function () {
    return [fCone(0, 0, 14, 28, 26, 28, { top: 0.75 }), fBall(0, 0, 30, 22, 20, 22), fCut(fBall(-4, -10, 32, 4, 4, 6)), fCut(fBall(4, -10, 32, 4, 4, 6)), fCut(fBall(0, -10, 24, 5, 4, 6)),
      fRod([10, -3, 22], [15, -6, 28], 5, 3), fRod([-10, -3, 22], [-15, -6, 28], 5, 3)];
  },
  rocket: function () {
    return [fCan(0, 0, 21, 16, 16, 30), fCone(0, 0, 44, 16, 16, 16), fBox(9, 0, 7, 4, 10, 14, { blend: 0.4 }), fBox(-9, 0, 7, 4, 10, 14, { blend: 0.4 }), fBox(0, 9, 7, 2.4, 6, 14, { blend: 0.4 }),
      fCut(fBall(0, -8, 30, 6, 4, 6)), fRing(0, 0, 36, 16.5, 1.6)];
  },
  car: function () {
    return [fBox(0, 0, 9, 22, 46, 9, { blend: 1.5 }), fBox(0, 3, 17, 19, 24, 9, { blend: 2 }), fCut(fBox(0, -9.5, 17.5, 16, 2, 6)),
      fCan(11, -14, 6, 12, 12, 4, { tip: 90, turn: 90 }), fCan(-11, -14, 6, 12, 12, 4, { tip: 90, turn: 90 }),
      fCan(11, 14, 6, 12, 12, 4, { tip: 90, turn: 90 }), fCan(-11, 14, 6, 12, 12, 4, { tip: 90, turn: 90 })];
  },
  truck: function () {
    return [fBox(0, 7.5, 13, 22, 33, 16, { blend: 0.6 }), fBox(0, -15.5, 11, 22, 15, 14, { blend: 1 }), fCut(fBox(0, -23, 14, 17, 2, 5)),
      fCan(11.5, -16, 6, 12, 12, 4, { tip: 90, turn: 90 }), fCan(-11.5, -16, 6, 12, 12, 4, { tip: 90, turn: 90 }),
      fCan(11.5, 14, 6, 12, 12, 4, { tip: 90, turn: 90 }), fCan(-11.5, 14, 6, 12, 12, 4, { tip: 90, turn: 90 })];
  },
  boat: function () {
    return [fBall(0, 0, 9, 22, 56, 26), fCut(fBox(0, 0, 24, 40, 70, 18)), fCut(fBall(0, 0, 13, 18, 50, 12)), fBox(0, 8, 12, 12, 12, 8),
      fRod([0, -4, 4], [0, -4, 44], 2.5), fBox(0, -1, 28, 1.5, 22, 24)];
  },
  ship: function () { return FORGE_THINGS.boat(); },
  robot: function () {
    // (head, arms and legs overlap the body a little, so it prints as one piece)
    return [fBox(4, 0, 7.5, 6, 8, 15, { blend: 0.3 }), fBox(-4, 0, 7.5, 6, 8, 15, { blend: 0.3 }), fBox(0, 0, 23, 20, 12, 18, { blend: 0.5 }),
      fBox(12, 0, 21, 5, 6, 16, { blend: 0.4 }), fBox(-12, 0, 21, 5, 6, 16, { blend: 0.4 }), fBox(0, 0, 37, 14, 12, 11, { blend: 0.5 }),
      fCut(fBall(-3.5, -6.5, 38, 3.5, 3, 3.5)), fCut(fBall(3.5, -6.5, 38, 3.5, 3, 3.5)), fBox(0, -6, 34, 6, 1.4, 1.4),
      fRod([0, 0, 41], [0, 0, 48], 1.4), fBall(0, 0, 49, 3.5, 3.5, 3.5), fCan(0, -6, 25, 6, 1.6, 6, { tip: 90 })];
  },
  chair: function () {
    return [fBox(0, 0, 14, 22, 22, 3, { blend: 0.3 }), fBox(8.5, 8.5, 6.5, 3, 3, 13), fBox(-8.5, 8.5, 6.5, 3, 3, 13), fBox(8.5, -8.5, 6.5, 3, 3, 13), fBox(-8.5, -8.5, 6.5, 3, 3, 13),
      fBox(0, 9.5, 27, 22, 3, 24, { blend: 0.3 })];
  },
  table: function () {
    return [fBox(0, 0, 18, 40, 26, 3, { blend: 0.3 }), fBox(17, 10, 8.5, 3, 3, 17), fBox(-17, 10, 8.5, 3, 3, 17), fBox(17, -10, 8.5, 3, 3, 17), fBox(-17, -10, 8.5, 3, 3, 17)];
  },
  bed: function () {
    return [fBox(0, 0, 6, 26, 44, 6, { blend: 0.4 }), fBox(0, 1, 11, 24, 40, 4, { blend: 1.5 }), fBox(0, 20, 15, 26, 3, 24, { blend: 0.4 }), fBall(0, 14, 14, 16, 8, 4)];
  },
  bird: function () {
    return [fBall(0, 0, 13, 18, 24, 20), fBall(0, -7, 26, 14, 14, 14), fCone(0, -15, 26, 4.5, 4.5, 7, { tip: 90 }), fBall(-9, 2, 15, 3, 16, 12), fBall(9, 2, 15, 3, 16, 12),
      fBox(0, 14, 9, 8, 10, 2, { tip: -25 }), fBall(-3, -13.5, 28, 2.2, 2.2, 2.2), fBall(3, -13.5, 28, 2.2, 2.2, 2.2)];
  },
  owl: function () {
    return [fBall(0, 0, 16, 24, 22, 30), fBall(0, -1, 32, 22, 20, 17), fCone(-7, 0, 41, 5, 4, 7), fCone(7, 0, 41, 5, 4, 7), fRing(-4.5, -10, 33, 8, 1.8, { tip: 90 }), fRing(4.5, -10, 33, 8, 1.8, { tip: 90 }),
      fBall(-4.5, -9.8, 33, 4, 2, 4), fBall(4.5, -9.8, 33, 4, 2, 4), fCone(0, -11, 29, 3, 3, 5, { tip: 150 }), fBall(-11, 1, 16, 4, 14, 20), fBall(11, 1, 16, 4, 14, 20)];
  },
  duck: function () {
    return [fBall(0, 0, 10, 22, 30, 18), fBall(0, -9, 24, 14, 14, 14), fBox(0, -17, 22.5, 7, 9, 3, { blend: 1 }), fBox(0, 14, 15, 10, 8, 3, { tip: -35, blend: 1.5 })];
  },
  penguin: function () {
    return [fBall(0, 0, 18, 22, 20, 34), fBall(0, 0, 36, 16, 16, 15), fCone(0, -9, 36, 4, 4, 6, { tip: 90 }), fBall(-11, 0, 20, 3, 8, 20, { roll: 15 }), fBall(11, 0, 20, 3, 8, 20, { roll: -15 }),
      fBall(-4, -6, 1.5, 6, 10, 3), fBall(4, -6, 1.5, 6, 10, 3)];
  },
  fish: function () {
    return [fCan(0, 4, 2, 24, 14, 4), fRod([0, 4, 3], [0, 3, 16], 4), fBall(0, 0, 22, 10, 32, 20), fCone(0, 19, 22, 2.5, 18, 10, { tip: 90 }), fCone(0, 0, 33, 2, 10, 8, { top: 0.2 }),
      fBall(-2.6, -10, 24, 3, 3, 3), fBall(2.6, -10, 24, 3, 3, 3)];
  },
  shark: function () {
    return [fCan(0, 4, 2, 24, 14, 4), fRod([0, 4, 3], [0, 3, 19], 4), fBall(0, 0, 21, 11, 44, 13), fCone(0, 24, 24, 2.5, 18, 12, { tip: 100 }), fCone(0, 2, 30, 2.2, 10, 10, { top: 0.15 }),
      fBox(7, -4, 18, 10, 6, 1.4, { roll: -25 }), fBox(-7, -4, 18, 10, 6, 1.4, { roll: 25 })];
  },
  spider: function () {
    const s = [fBall(0, 5, 9, 18, 20, 14), fBall(0, -8, 7, 11, 10, 9), fBall(-2, -12.5, 8.5, 2.2, 2.2, 2.2), fBall(2, -12.5, 8.5, 2.2, 2.2, 2.2)];
    for (let i = 0; i < 4; i++) {
      const y = -10 + i * 4;
      s.push.apply(s, forgeBoth([fRod([4, y, 7], [14, y - 2 + i, 13], 2.4, 2), fRod([14, y - 2 + i, 13], [20, y - 5 + i * 3, 1], 2, 1.6)]));
    }
    return s;
  },
  snake: function () {
    return [fRing(0, 0, 3, 32, 6), fRing(0, 0, 8.5, 24, 6), fRod([10, -3, 11], [6, -10, 20], 5.5, 5), fBall(5, -12, 22, 8, 10, 6), fRod([5, -16, 21], [5, -20, 21], 0.8)];
  },
  egg: function () { return [fBall(0, 0, 16, 26, 26, 34)]; },
  octopus: function () {
    const s = [fBall(0, 0, 22, 24, 24, 26), fBall(-4.5, -11, 20, 4, 3, 4), fBall(4.5, -11, 20, 4, 3, 4)];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      s.push(fRod([Math.cos(a) * 7, Math.sin(a) * 7, 12], [Math.cos(a) * 18, Math.sin(a) * 18, 1.5], 5, 2.5));
    }
    return s;
  },
  // Added in auto mode: party things, treats and places
  trophy: function () {
    return [fBox(0, 0, 3, 26, 26, 6, { blend: 0.5 }), fCone(0, 0, 9, 16, 16, 6, { top: 0.6 }), fRod([0, 0, 11], [0, 0, 20], 4),
      fCone(0, 0, 30, 14, 14, 20, { top: 2.1 }), fCut(fCan(0, 0, 38, 20, 20, 10)),   // (a narrower hole keeps the cup's walls)
      fRing(-14, 0, 31, 12, 3, { tip: 90, turn: 90 }), fRing(14, 0, 31, 12, 3, { tip: 90, turn: 90 })];
  },
  bell: function () {
    return [fCone(0, 0, 16, 34, 34, 26, { top: 0.55 }), fBall(0, 0, 29, 19, 19, 10), fRing(0, 0, 36, 10, 3, { tip: 90 }), fCan(0, 0, 3, 36, 36, 6)];
  },
  pumpkin: function () {
    const s = [];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.push(fBall(Math.cos(a) * 8, Math.sin(a) * 8, 14, 18, 18, 28)); }
    s.push(fBall(0, 0, 14, 22, 22, 28), fRod([0, 0, 26], [2, 1, 34], 4, 3),
      fCut(fCone(-6, -15, 18, 6, 4, 6, { tip: 90 })), fCut(fCone(6, -15, 18, 6, 4, 6, { tip: 90 })), fCut(fBox(0, -15, 9, 14, 4, 3)));
    return s;
  },
  cupcake: function () {
    return [fCone(0, 0, 9, 26, 26, 18, { top: 1.3 }), fBall(0, 0, 21, 34, 34, 14), fBall(0, 0, 28, 24, 24, 10), fBall(0, 0, 33, 13, 13, 9), fBall(0, 0, 38.5, 7, 7, 7)];
  },
  icecream: function () {
    return [fCan(0, 0, 2, 20, 20, 4), fCone(0, 0, 18, 18, 18, 30, { tip: 180 }), fBall(0, 0, 36, 22, 22, 18), fBall(0, 0, 47, 17, 17, 14), fBall(0, -5, 55, 5, 5, 5)];
  },
  igloo: function () {
    return [fBall(0, 0, 0, 44, 44, 40), fCan(0, -20, 6, 14, 14, 14, { tip: 90 }), fCut(fCan(0, -22, 5, 9, 9, 22, { tip: 90 })), fCut(fBall(0, 0, 0, 38, 38, 34))];
  },
  tent: function () {
    return [fBox(0, -7, 12, 36, 18, 2.4, { tip: 50, blend: 0.3 }), fBox(0, 7, 12, 36, 18, 2.4, { tip: -50, blend: 0.3 }), fBox(0, 0, 1, 40, 34, 2, { blend: 0.3 }),
      fRod([-19, 0, 0], [-19, 0, 25], 2.5), fRod([19, 0, 0], [19, 0, 25], 2.5), fRod([-19, 0, 24], [19, 0, 24], 2.5)];
  },
  volcano: function () {
    return [fCone(0, 0, 14, 50, 46, 28, { top: 0.32 }), fCut(fCan(0, 0, 27, 12, 12, 8)), fBall(0, 0, 28, 10, 10, 6), fBall(6, -4, 30, 5, 5, 5), fBall(-5, 3, 31, 4, 4, 4),
      fRod([3, -6, 25], [10, -16, 8], 4, 3), fRod([-4, -6, 24], [-12, -14, 6], 3.5, 2.5)];
  },
  windmill: function () {
    const s = [fCone(0, 0, 18, 22, 22, 36, { top: 0.6 }), fCone(0, 0, 41, 16, 16, 10), fCut(fBox(0, -11, 5, 6, 4, 10)), fBall(0, -9, 33, 5, 5, 5)];
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; s.push(fBox(Math.cos(a) * 11, -11, 33 + Math.sin(a) * 11, 22, 1.6, 6, { roll: -a * 180 / Math.PI, blend: 0.4 })); }
    return s;
  },
  anchor: function () {
    // The curve first (a ring with its top half cut off), then the straight parts on top of it
    return [fRing(0, 4, 2.5, 36, 5), fCut(fBox(0, 14, 2.5, 40, 22, 10)), fRod([0, -14, 2.5], [0, 34, 2.5], 5), fRing(0, 39, 2.5, 12, 4),
      fBox(0, 27, 2.5, 22, 4, 5, { blend: 0.6 }), fCone(-16, 6, 2.5, 8, 5, 9, { tip: -90 }), fCone(16, 6, 2.5, 8, 5, 9, { tip: -90 })];
  },
  // Handy things (auto mode)
  phonestand: function () {
    return [fBox(0, 0, 2, 70, 60, 4, { blend: 0.6 }), fBox(0, 6, 34, 70, 5, 66, { tip: -20, blend: 0.6 }),
      fBox(0, -20, 7, 70, 5, 10, { blend: 0.6 }), fBox(0, 22, 14, 60, 4, 26, { tip: 40, blend: 0.6 }), fCut(fBox(0, -20, 8, 16, 8, 12))];
  },
  sign: function () {
    return [fBox(0, 0, 2, 80, 30, 4, { blend: 0.5 }), fBox(0, 4, 16, 80, 5, 26, { tip: -25, blend: 0.5 }), fBox(0, 12, 9, 70, 4, 16, { tip: 35, blend: 0.5 })];
  },
  pencilholder: function () {
    return [fCan(0, 0, 25, 40, 40, 50), fCut(fCan(0, 0, 28, 35, 35, 50)), fRing(0, 0, 49, 41, 3), fRing(0, 0, 3, 41, 3)];
  },
  coaster: function () {
    return [fCan(0, 0, 2, 90, 90, 4), fRing(0, 0, 4.5, 88, 3)];
  },
  ornament: function () {
    return [fBall(0, 0, 22, 40, 40, 40), fCan(0, 0, 44, 10, 10, 6), fRing(0, 0, 51, 10, 2.5, { tip: 90 }),
      fRing(0, 0, 22, 41, 3), fRing(0, 0, 30, 37, 2.5), fRing(0, 0, 14, 37, 2.5)];
  },
  birthdaycake: function () {
    const s = [fCan(0, 0, 7, 50, 50, 14), fCan(0, 0, 20, 38, 38, 12), fCan(0, 0, 30.5, 26, 26, 9),
      fRing(0, 0, 14, 50, 3), fRing(0, 0, 26, 38, 3)];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; s.push(fRod([Math.cos(a) * 8, Math.sin(a) * 8, 34], [Math.cos(a) * 8, Math.sin(a) * 8, 42], 2.4), fBall(Math.cos(a) * 8, Math.sin(a) * 8, 43.5, 2.6, 2.6, 4)); }
    return s;
  },
  mushroomhouse: function () {
    return [fCone(0, 0, 13, 26, 26, 26, { top: 0.85 }), fBall(0, 0, 30, 46, 46, 26), fCut(fBox(0, 0, 18, 60, 60, 12)),
      fCone(0, 0, 13, 26, 26, 26, { top: 0.85 }),
      fBall(-12, -10, 37, 7, 7, 4), fBall(10, -12, 36, 6, 6, 4), fBall(2, 14, 38, 7, 7, 4),
      fCut(fBox(0, -12.5, 6, 7, 4, 12)), fCut(fBall(0, -12.5, 12, 7, 4, 7)), fCut(fBall(-7, -11, 17, 4, 4, 4)), fCut(fBall(7, -11, 17, 4, 4, 4))];
  },
  spaceship: function () {
    return [fBall(0, 0, 12, 50, 50, 10), fBall(0, 0, 17, 22, 22, 16), fRing(0, 0, 12, 48, 3),
      fRod([12, 0, 9], [18, 0, 0], 2.5), fRod([-12, 0, 9], [-18, 0, 0], 2.5), fRod([0, 12, 9], [0, 18, 0], 2.5), fRod([0, -12, 9], [0, -18, 0], 2.5),
      fBall(14, 0, 12, 4, 4, 4), fBall(-14, 0, 12, 4, 4, 4), fBall(0, 14, 12, 4, 4, 4), fBall(0, -14, 12, 4, 4, 4)];
  },
  treehouse: function () {
    return [fCone(0, 0, 14, 12, 12, 28, { top: 0.75 }), fBox(0, 0, 32, 26, 22, 14, { blend: 0.4 }), fBox(0, -6, 43, 30, 14, 2.4, { tip: 35, blend: 0.3 }), fBox(0, 6, 43, 30, 14, 2.4, { tip: -35, blend: 0.3 }),
      fCut(fBox(0, -11, 30, 6, 4, 9)), fBall(0, 0, 52, 30, 26, 14), fBall(-12, 4, 49, 14, 14, 10), fBall(12, 4, 49, 14, 14, 10),
      fRod([-5, -14, 0], [-5, -11.5, 26], 1.8), fRod([5, -14, 0], [5, -11.5, 26], 1.8),
      fRod([-5, -13.6, 6], [5, -13.6, 6], 1.5), fRod([-5, -13.2, 12], [5, -13.2, 12], 1.5), fRod([-5, -12.8, 18], [5, -12.8, 18], 1.5)];
  },
  robotdog: function () {
    const s = [fBox(0, 0, 16, 16, 30, 12, { blend: 1 }), fBox(0, -19, 22, 13, 12, 11, { blend: 1 }), fBox(0, -26, 19, 8, 6, 5, { blend: 0.8 }),
      fCut(fBall(-3, -25, 24, 3, 3, 3)), fCut(fBall(3, -25, 24, 3, 3, 3)), fBox(-4, -18, 29, 3, 3, 6, { blend: 0.4 }), fBox(4, -18, 29, 3, 3, 6, { blend: 0.4 }),
      fRod([0, 14, 20], [0, 22, 28], 3, 2), fBall(0, 22.5, 28.5, 4, 4, 4)];
    for (const x of [-5.5, 5.5]) for (const y of [-10, 10]) s.push(fBox(x, y, 6, 4.5, 5, 13, { blend: 0.6 }), fBox(x, y - 1, 1, 6, 8, 2, { blend: 0.5 }));
    return s;
  },
  // 🎲 Dice tower for game night: drop a die in the top, it bounces down 3 ramps inside
  // and rolls out of the door into the tray. (tip > 0 lifts a plate's back end.)
  dicetower: function () {
    return [fBox(0, 10, 45, 40, 40, 80, { blend: 0.4 }),
      fCut(fBox(0, 10, 47, 34, 34, 84, { blend: 0 })),          // hollow inside, open at the top
      fCut(fBox(0, -9, 14, 30, 6, 18, { blend: 0 })),           // the door at the front, near the bottom
      fBox(0, 18, 68, 35, 22, 2.5, { tip: 30, blend: 0.5 }),   // ramp 1: from the back wall, down to the front
      fBox(0, 2, 48, 35, 22, 2.5, { tip: -30, blend: 0.5 }),   // ramp 2: from the front wall, down to the back
      fBox(0, 18, 26, 35, 22, 2.5, { tip: 30, blend: 0.5 }),   // ramp 3: sends the die out of the door
      fBox(0, -4, 2, 46, 74, 4, { blend: 0.6 }),                // the floor of the tower and the tray
      fBox(-21.5, -26, 7, 3, 30, 10, { blend: 0.5 }), fBox(21.5, -26, 7, 3, 30, 10, { blend: 0.5 }),   // tray sides
      fBox(0, -40, 7, 46, 3, 10, { blend: 0.5 })];              // tray front
  },
  // More things (auto mode, 2026-12-06)
  lighthouse: function () {
    return [fCan(0, 0, 3, 36, 36, 6, { blend: 0.6 }), fCone(0, 0, 26, 24, 24, 40, { top: 0.65 }),
      fRing(0, 0, 15, 22.5, 2.6), fRing(0, 0, 29, 19.8, 2.6),                    // the stripes
      fCan(0, 0, 47.5, 23, 23, 3, { blend: 0.4 }), fRing(0, 0, 50, 23, 1.6),     // the balcony and its rail
      fCan(0, 0, 54, 13, 13, 10), fCut(fBox(0, 0, 54.5, 20, 4, 6, { blend: 0 })), fCut(fBox(0, 0, 54.5, 4, 20, 6, { blend: 0 })),   // the lamp room's windows
      fBall(0, 0, 54, 6, 6, 6),                                                     // the lamp
      fCone(0, 0, 62, 16, 16, 7), fBall(0, 0, 66.5, 3, 3, 3)];
  },
  lantern: function () {
    const s = [fBox(0, 0, 2, 26, 26, 4, { blend: 0.5 }), fBox(0, 0, 32, 26, 26, 3, { blend: 0.5 }),
      fCan(0, 0, 10, 8, 8, 12), fBall(0, 0, 18.5, 4.5, 4.5, 7),                    // a candle and its flame
      fCone(0, 0, 38.5, 28, 28, 10, { top: 0.25 }), fRing(0, 0, 46.5, 11, 2.6, { tip: 90 })];
    for (const x of [-11, 11]) for (const y of [-11, 11]) s.push(fRod([x, y, 3], [x, y, 31], 2.8));
    return s;
  },
  snail: function () {
    return [fBall(0, -4, 4, 14, 44, 8, { blend: 1 }),                                 // the foot
      fBall(0, 6, 15, 20, 22, 24, { blend: 1.2 }),                                   // the shell
      fRing(-9.6, 6, 15, 16, 2.4, { tip: 90, turn: 90 }), fRing(-11, 6.5, 16, 8, 2.2, { tip: 90, turn: 90 }),   // the spiral, on both sides
      fRing(9.6, 6, 15, 16, 2.4, { tip: 90, turn: 90 }), fRing(11, 6.5, 16, 8, 2.2, { tip: 90, turn: 90 }),
      fBall(0, -20, 9, 9, 9, 11, { blend: 1.2 }),                                    // the head
      fRod([-2.5, -21, 13], [-3.5, -23, 20], 1.7), fRod([2.5, -21, 13], [3.5, -23, 20], 1.7),
      fBall(-3.5, -23, 21, 3.6, 3.6, 3.6), fBall(3.5, -23, 21, 3.6, 3.6, 3.6)];
  },
  cloud: function () {
    return [fBox(0, 0, 3, 46, 14, 6, { blend: 2 }), fBall(-15, 0, 10, 20, 15, 16), fBall(0, 0, 14, 26, 17, 24),
      fBall(15, 0, 10, 20, 15, 16), fBall(-7, 0, 19, 17, 13, 15), fBall(8, 0, 20, 18, 13, 16)];
  },
  // ♟️ Chess pieces (say "chess" for the king, queen and knight: those words alone make people)
  pawn: function () {
    return forgeChessBase().concat([fCone(0, 0, 11.5, 14, 14, 13, { top: 0.45 }), fCan(0, 0, 18.5, 12, 12, 2), fBall(0, 0, 24, 12, 12, 12)]);
  },
  rook: function () {
    return forgeChessBase().concat([fCone(0, 0, 15, 16, 16, 20, { top: 0.72 }), fCan(0, 0, 27, 16, 16, 6),
      fCut(fBox(0, 0, 29.5, 20, 3.4, 4, { blend: 0 })), fCut(fBox(0, 0, 29.5, 3.4, 20, 4, { blend: 0 })), fCut(fCan(0, 0, 30, 10, 10, 3, { blend: 0 }))]);
  },
  bishop: function () {
    return forgeChessBase().concat([fCone(0, 0, 15, 15, 15, 22, { top: 0.5 }), fCan(0, 0, 26.5, 13, 13, 2), fBall(0, 0, 33, 11, 11, 15),
      fBall(0, 0, 41.5, 3.6, 3.6, 3.6), fCut(fBox(2.5, 0, 35, 1.6, 14, 7, { roll: 30, blend: 0 }))]);
  },
  chessknight: function () {
    return forgeChessBase().concat([fCone(0, 0, 12.5, 16, 16, 13, { top: 0.75 }), fBox(0, 1, 23, 10, 12, 16, { tip: -15, blend: 1.5 }),
      fBox(0, -5, 31, 9, 16, 8, { tip: 20, blend: 1.5 }), fCone(-2.5, 3, 36.5, 3, 3, 5), fCone(2.5, 3, 36.5, 3, 3, 5),
      fBox(0, 6.5, 27, 3.5, 4, 16, { tip: -15, blend: 0.8 })]);
  },
  chessqueen: function () {
    const s = forgeChessBase().concat([fCone(0, 0, 16, 17, 17, 26, { top: 0.45 }), fCan(0, 0, 29.5, 14, 14, 2), fCone(0, 0, 35, 11, 11, 10, { top: 1.6 }), fBall(0, 0, 42, 5, 5, 5)]);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; s.push(fBall(Math.cos(a) * 7.5, Math.sin(a) * 7.5, 40.5, 3, 3, 3)); }
    return s;
  },
  chessking: function () {
    return forgeChessBase().concat([fCone(0, 0, 17, 18, 18, 28, { top: 0.45 }), fCan(0, 0, 31.5, 14, 14, 2), fCone(0, 0, 37, 12, 12, 10, { top: 1.4 }),
      fCan(0, 0, 42.5, 13, 13, 2), fBox(0, 0, 47.5, 2.8, 2.8, 9, { blend: 0.4 }), fBox(0, 0, 48.5, 8, 2.8, 2.8, { blend: 0.4 })]);
  },
  // 📦 A box with a lid that really closes. Two pieces side by side in one file, at real size
  // (88 mm across, so 1 shape mm = 1 real mm): the lid's lip is 0.2 mm smaller on each side
  // than the inside of the box, so it slides in. Print the lid lip-up, as it lies.
  lidbox: function () {
    return [fBox(-24, 0, 15, 40, 40, 30, { blend: 0.3 }), fCut(fBox(-24, 0, 17.01, 36, 36, 30, { blend: 0 })),   // the box: 2 mm walls and floor
      fBox(24, 0, 1.5, 40, 40, 3, { blend: 0.3 }),                                                            // the lid
      fBox(24, 0, 5, 35.6, 35.6, 4, { blend: 0 }), fCut(fBox(24, 0, 5.51, 32.4, 32.4, 5, { blend: 0 }))];        // its lip
  },
  // 🦷 A mimic: a treasure chest that's really a monster (mouth open, teeth, a long tongue)
  mimic: function () {
    const s = [fBox(0, 0, 8, 34, 22, 16, { blend: 0.4 }), fCut(fBox(0, 0, 15, 29, 17, 8, { blend: 0 })),   // the chest, hollow mouth
      fBox(0, 5.5, 25.5, 34, 22, 5, { tip: -60, blend: 0.6 }),                                      // the lid, wide open
      fBall(0, -11, 14, 10, 26, 4.5, { tip: -18, blend: 1 })];                                       // the tongue hanging out
    for (let i = 0; i < 6; i++) {
      const x = -12.5 + i * 5;
      s.push(fCone(x, -8.6, 18, 3.2, 3.2, 4.5));                       // bottom teeth, pointing up
      s.push(fCone(x + 2.5, 1.5, 30, 3.8, 3.8, 5.5, { tip: 150 }));      // top teeth, pointing down from the lid
    }
    s.push(fBall(-7, 6.5, 32.5, 4.5, 4.5, 4.5), fBall(7, 6.5, 32.5, 4.5, 4.5, 4.5));   // eyes on the lid
    return s;
  },
  // 💰 A pile of treasure: a heap of coins with a gem on top
  treasurepile: function () {
    const s = [fBall(0, 0, 3, 44, 40, 20, { blend: 1 })];
    const spots = [[0, 0, 30], [9, 3, 40], [-8, 5, 25], [4, -9, 50], [-6, -7, 35], [14, -4, 45], [-14, 1, 30], [8, 10, 20], [-3, 12, 40], [0, -15, 35]];
    for (const [x, y, tilt] of spots) {
      const r = Math.sqrt(x * x / 484 + y * y / 400);
      const z = 3 + 10 * Math.sqrt(Math.max(0, 1 - r * r)) + 0.6;
      s.push(fCan(x, y, z, 9, 9, 1.8, { tip: tilt, turn: Math.atan2(y, x) * 180 / Math.PI + 90, blend: 0.3 }));
    }
    s.push(fCone(2, 1, 16, 7, 7, 6, { top: 0.1 }), fCone(2, 1, 11, 7, 7, 4, { tip: 180, top: 0.1 }));   // the gem
    return s;
  },
  // ✨ Spell effect markers for the game table (lay one on the map where the spell goes off)
  fireball: function () {   // a burst ring with flames all round and a blaze in the middle
    const s = [fCan(0, 0, 1.5, 60, 60, 3, { blend: 0.4 }), fRing(0, 0, 4, 58, 3.4), fBall(0, 0, 6, 16, 16, 12)];
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, r = 24, h = 7 + (i % 3) * 3;
      s.push(fCone(Math.cos(a) * r, Math.sin(a) * r, 3 + h / 2, 6, 6, h, { top: 0.05, blend: 0.8 }));
    }
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; s.push(fCone(Math.cos(a) * 4, Math.sin(a) * 4, 13, 5, 5, 10, { top: 0.05 })); }
    return s;
  },
  fogcloud: function () {   // a low, puffy cloud lying on the table
    const s = [fCan(0, 0, 1.5, 60, 60, 3, { blend: 1 })];
    const puffs = [[0, 0, 16], [14, 6, 13], [-14, 5, 13], [6, -14, 12], [-8, -13, 12], [17, -9, 10], [-18, -6, 10], [2, 17, 12], [-12, 15, 10], [14, 16, 9]];
    for (const [x, y, d] of puffs) s.push(fBall(x, y, 4 + d * 0.25, d, d, d * 0.7, { blend: 2.5 }));
    return s;
  },
  walloffire: function () {   // a straight strip of flames to stand on the map
    const s = [fBox(0, 0, 1.5, 70, 10, 3, { blend: 0.5 })];
    for (let i = 0; i < 10; i++) {
      const x = -31.5 + i * 7, h = 10 + ((i * 7) % 4) * 3;
      s.push(fCone(x, 0, 3 + h / 2, 7, 7, h, { top: 0.05, blend: 1 }));
    }
    return s;
  },
  // 🏷️ A card holder: a little stand with a slot for a price tag, a name card or a photo
  cardholder: function () {
    return [fBox(0, 0, 4, 40, 18, 8, { blend: 0.8, round: 3 }), fCut(fBox(0, 0, 6, 44, 1.6, 6, { tip: 10, blend: 0 })),
      fBall(-16, 0, 8, 6, 6, 4), fBall(16, 0, 8, 6, 6, 4)];
  },
  dragonegg: function () {
    const s = [fBall(0, 0, 16, 26, 26, 34)];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.push(fBall(Math.cos(a) * 11, Math.sin(a) * 11, 14 + (i % 2) * 8, 8, 8, 6)); }
    return s;
  }
};

// Other words that mean the same thing as a recipe.
const FORGE_SYNONYMS = {
  kitty: "cat", doggy: "dog", hound: "dog", puppy: "puppy", stallion: "horse", mare: "horse", piggy: "pig", hare: "rabbit",
  trex: "dinosaur", "t-rex": "dinosaur", dino: "dinosaur", wyrm: "dragon", drake: "dragon", wyvern: "dragon", gecko: "lizard",
  castle: "castle", fort: "castle", fortress: "castle", keep: "castle", turret: "tower",
  home: "house", hut: "house", cottage: "house", cabin: "house", shop: "house", tavern: "house", inn: "house",
  oak: "tree", bush: "tree", christmas: "pine", fir: "pine", spruce: "pine", toadstool: "mushroom", rose: "flower", tulip: "flower", daisy: "flower",
  boulder: "rock", stone: "rock", gem: "crystal", jewel: "crystal", diamond: "crystal", blade: "sword", knife: "dagger", hatchet: "axe",
  mallet: "hammer", arrow: "bow", d6: "dice", die: "dice", cube: "dice", tombstone: "gravestone", grave: "gravestone",
  ufo: "spaceship", automobile: "car", racecar: "car", lorry: "truck", sailboat: "boat", pirateship: "ship",
  android: "robot", stool: "chair", desk: "table", jar: "pot", flask: "potion", jug: "bottle", treasure: "chest", box: "chest",
  medal: "coin", badge: "token", chick: "bird", parrot: "bird", crow: "bird", raven: "bird", eagle: "bird", chicken: "bird", hen: "bird",
  goose: "duck", salmon: "fish", goldfish: "fish", dolphin: "shark", whale: "shark", tarantula: "spider", serpent: "snake",
  kraken: "octopus", squid: "octopus", teacup: "cup", glass: "cup", bucket: "pot", planet: "egg", ball: "egg", sphere: "egg",
  lamb: "sheep", ox: "bull", calf: "cow", panda: "bear", teddy: "bear", cub: "bear", leopard: "tiger", cheetah: "tiger", jaguar: "tiger",
  hamster: "mouse", gerbil: "mouse", reindeer: "deer", moose: "deer", elk: "deer", mammoth: "elephant", gryphon: "griffon", griffin: "griffon",
  phone: "phonestand", stand: "phonestand", tablet: "phonestand", plaque: "sign", nameplate: "sign",
  pencil: "pencilholder", pen: "pencilholder", pencils: "pencilholder", holder: "pencilholder", cookie: "coaster", mat: "coaster",
  bauble: "ornament", decoration: "ornament", loot: "treasurepile", pricetag: "cardholder", tagholder: "cardholder", cardstand: "cardholder", placecard: "cardholder", fog: "fogcloud", mist: "fogcloud", flames: "walloffire", hoard: "treasurepile", gold: "treasurepile", coins: "treasurepile",
  lamp: "lantern", candle: "lantern", beacon: "lighthouse", slug: "snail", raincloud: "cloud", sky: "cloud",
  cone: "icecream", gelato: "icecream", cup2: "trophy", award: "trophy", prize: "trophy", jackolantern: "pumpkin", muffin: "cupcake", cake: "birthdaycake", saucer: "spaceship", alien: "spaceship",
  camp: "tent", mill: "windmill", lava: "volcano", mountain: "volcano", snowhouse: "igloo", chime: "bell",
  zombie: "zombie", skeleton: "zombie", undead: "zombie", spirit: "ghost", phantom: "ghost", crescent: "moon", love: "heart"
};

// Words that change any recipe: "a TALL tower", "a dog WITH WINGS".
const FORGE_EXTRAS = ["wings", "horns", "crown", "hat", "sword", "shield", "staff", "cape", "tail"];

// Turns "a big dragon with a crown" into { name, shapes, note }.
// The round foot every chess piece stands on
function forgeChessBase() { return [fCan(0, 0, 2, 22, 22, 4, { blend: 0.6 }), fCan(0, 0, 5, 18, 18, 3, { blend: 0.6 })]; }

// 🥞 STACK MODE: "a cat on a pumpkin", "a dragon on top of a tower". Both are built, the top
// one is shrunk if it's much wider than the bottom one, and it's lowered to sit on its top.
function forgeStack(text) {
  const m = /^(.*?)\s+(?:sitting on|standing on|on top of|on)\s+(.+)$/i.exec(String(text || "").trim());
  if (!m) return null;
  const topPart = forgeRecipe(m[1], true), bottomPart = forgeRecipe(m[2], true);
  if (!topPart.name || !bottomPart.name) return null;
  // "a crown on a cat": animals and people already know how to WEAR a crown (it goes on the head)
  if (topPart.name === "crown" && (FORGE_ANIMALS[bottomPart.name] || FORGE_PEOPLE[bottomPart.name])) return forgeRecipe(m[2] + " with a crown", true);
  const bounds = function (list) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const sh of list) {
      if (sh.op === "cut") continue;
      const c = forgeCompile(sh);
      for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c.lo[i]); hi[i] = Math.max(hi[i], c.hi[i]); }
    }
    return { lo: lo, hi: hi, w: Math.max(hi[0] - lo[0], hi[1] - lo[1]) };
  };
  const b = bounds(bottomPart.shapes), t = bounds(topPart.shapes);
  // It sits on the bottom thing's HIGHEST part (a cat's head, a tower's roof), not just the middle
  let support = null;
  for (const sh of bottomPart.shapes) {
    if (sh.op === "cut") continue;
    const c = forgeCompile(sh);
    if (!support || c.hi[2] > support.hi[2]) support = c;
  }
  const supportW = Math.max(support.hi[0] - support.lo[0], support.hi[1] - support.lo[1]);
  // Things you WEAR (a crown on a skull) are sized to the head and pushed down onto it;
  // everything else just sits on top, no wider than the thing under it.
  const worn = /^(crown|ring)$/.test(topPart.name);
  const scale = worn ? (supportW * 0.95) / Math.max(1, t.w) : Math.min(1, Math.max(supportW * 1.3, b.w * 0.6) / Math.max(1, t.w));
  // pressed in a little (more for wide things like a crown on a round head), so they're one piece
  const sink = worn ? 0.45 * (t.hi[2] - t.lo[2]) * scale : Math.max(1.5, 0.15 * (t.hi[2] - t.lo[2]) * scale, t.w * scale > b.w * 0.6 ? 0.25 * (t.hi[2] - t.lo[2]) * scale : 0);
  const cx = (support.lo[0] + support.hi[0]) / 2, cy = (support.lo[1] + support.hi[1]) / 2;
  const tx = (t.lo[0] + t.hi[0]) / 2, ty = (t.lo[1] + t.hi[1]) / 2;
  const move = function (p) { return [cx + (p[0] - tx) * scale, cy + (p[1] - ty) * scale, b.hi[2] - sink + (p[2] - t.lo[2]) * scale]; };
  const moved = topPart.shapes.map(function (sh) {
    const copy = JSON.parse(JSON.stringify(sh));
    copy.at = move(copy.at);
    if (copy.to) copy.to = move(copy.to);
    if (copy.kind === "rod") copy.size = [copy.size[0] * scale, copy.size[1] * scale, copy.size[2]];
    else copy.size = copy.size.map(function (v) { return v * scale; });
    if (copy.blend != null) copy.blend *= scale;
    return copy;
  });
  // the bottom thing's cuts come first; the top thing's own cuts only cut the top thing
  return { name: topPart.name + "-on-" + bottomPart.name, shapes: bottomPart.shapes.concat(moved),
           note: "🥞 Stacked: a " + topPart.name + " on a " + bottomPart.name + "." };
}

function forgeRecipe(text, noStack) {
  if (!noStack) { const stacked = forgeStack(text); if (stacked) return stacked; }
  const words = String(text || "").toLowerCase().replace(/[^a-z0-9\- ]+/g, " ").split(/\s+/).filter(Boolean);
  const has = {};
  for (const w of words) {
    const single = w.replace(/s$/, "");
    for (const extra of FORGE_EXTRAS) if (w === extra || single === extra || w === extra.replace(/s$/, "")) has[extra] = true;
  }
  // Try each word, plain and without a plural "s"/"es", against every recipe.
  const lookup = function (w) {
    const tries = [w, w.replace(/es$/, ""), w.replace(/s$/, ""), w.replace(/ies$/, "y")];
    for (const t of tries) {
      const name = FORGE_SYNONYMS[t] || t;
      if (FORGE_THINGS[name] || FORGE_ANIMALS[name] || FORGE_PEOPLE[name]) return name;
    }
    return "";
  };
  let name = "";
  if (words.join("").includes("dragonegg")) name = "dragonegg";
  if (words.join("").includes("icecream")) name = "icecream";
  const joined = words.join("");
  if (joined.includes("birthdaycake")) name = "birthdaycake";
  if (joined.includes("mushroomhouse")) name = "mushroomhouse";
  if (joined.includes("treehouse")) name = "treehouse";
  if (joined.includes("robotdog")) name = "robotdog";
  if (joined.includes("dicetower") || joined.includes("dicetray")) name = "dicetower";
  if (/boxwithalid|boxwithlid|lidbox|jewelrybox|jewellerybox|trinketbox|giftbox|boxandlid/.test(joined) || (words.includes("lid") && !name)) name = "lidbox";
  if (/treasurepile|pileoftreasure|pileofgold|pileofcoins|treasurehoard/.test(joined)) name = "treasurepile";
  if (/cardholder|cardstand|pricetag|tagholder|nameholder|photoholder|placecard/.test(joined)) name = "cardholder";
  if (/walloffire|firewall/.test(joined)) name = "walloffire";
  if (/fogcloud|cloudoffog|fogmarker/.test(joined)) name = "fogcloud";
  if (/fireball/.test(joined)) name = "fireball";
  if (joined.includes("chess")) {   // "a chess king", "chess queen", "chess horse"…
    name = /king/.test(joined) ? "chessking" : /queen/.test(joined) ? "chessqueen" : /knight|horse/.test(joined) ? "chessknight" :
      /rook|castle|tower/.test(joined) ? "rook" : /bishop/.test(joined) ? "bishop" : "pawn";
  }
  if (joined.includes("flyingsaucer") || joined.includes("spaceship")) name = "spaceship";
  for (let i = words.length - 1; i >= 0 && !name; i--) {   // the LAST noun wins: "wizard tower" is a tower
    const found = lookup(words[i]);
    // "with a crown" / "with wings": an extra after "with" is something the thing WEARS, not the thing itself
    const afterWith = words.slice(0, i).indexOf("with") >= 0;
    if (found && !(FORGE_EXTRAS.indexOf(found) >= 0 && afterWith)) name = found;
  }
  if (name && FORGE_EXTRAS.indexOf(name) >= 0 && FORGE_THINGS[name]) delete has[name];

  let shapes, note;
  if (FORGE_ANIMALS[name]) {
    shapes = forgeAnimal(FORGE_ANIMALS[name], has);
  } else if (FORGE_PEOPLE[name]) {
    shapes = forgePerson(FORGE_PEOPLE[name], has);
  } else if (FORGE_THINGS[name]) {
    shapes = FORGE_THINGS[name]();
  } else {
    name = "";
    shapes = [fBox(0, 0, 22, 30, 22, 44, { blend: 0 })];
    shapes[0].round = 6;
    shapes[0].clay = true;   // left out when a photo is "puffed" into the shape instead
    note = "I don't have a recipe for that yet, so you get a block of clay. Add a photo below to carve it into shape, or build it yourself from shapes.";
  }

  // Size words stretch the shapes (the final size is set separately).
  let sx = 1, sy = 1, sz = 1;
  const said = function (list) { return list.some(function (w) { return words.indexOf(w) >= 0; }); };
  if (said(["tall", "long-legged", "skinny", "thin"])) { sz *= 1.35; sx *= 0.9; sy *= 0.9; }
  if (said(["fat", "chubby", "wide", "round", "plump"])) { sx *= 1.3; sy *= 1.25; }
  if (said(["flat", "short", "low"])) sz *= 0.75;
  if (said(["long"])) sy *= 1.3;
  if (sx !== 1 || sy !== 1 || sz !== 1) {
    shapes = shapes.map(function (s) {
      s.at = [s.at[0] * sx, s.at[1] * sy, s.at[2] * sz];
      if (s.to) s.to = [s.to[0] * sx, s.to[1] * sy, s.to[2] * sz];
      else s.size = [s.size[0] * sx, s.size[1] * sy, s.size[2] * sz];
      return s;
    });
  }
  return { name: name, shapes: shapes, note: note || "" };
}

// Everything the forge knows, for the "ideas" list.
function forgeRecipeNames() {
  return Object.keys(FORGE_THINGS).concat(Object.keys(FORGE_ANIMALS), Object.keys(FORGE_PEOPLE));
}

// ---------------------------------------------------------------------
// 2. DISTANCE SHAPES: how far is a point from each shape's surface?
// ---------------------------------------------------------------------
function forgeClamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// "Smooth minimum": joins two shapes with a soft fillet k mm wide.
function forgeSmoothMin(a, b, k) {
  if (k <= 0) return Math.min(a, b);
  const h = forgeClamp(0.5 + 0.5 * (b - a) / k, 0, 1);
  return b + (a - b) * h - k * h * (1 - h);
}

// Prepares one shape: works out its turning and its bounding box, and
// returns a function that answers "how far is (x, y, z)?".
function forgeCompile(shape) {
  const at = shape.at.map(Number);
  const size = shape.size.map(function (n) { return Math.max(0.2, Math.abs(Number(n) || 0)); });
  const rad = Math.PI / 180;
  const ct = Math.cos((shape.turn || 0) * rad), st = Math.sin((shape.turn || 0) * rad);
  const cp = Math.cos((shape.tip || 0) * rad), sp = Math.sin((shape.tip || 0) * rad);
  const cr = Math.cos((shape.roll || 0) * rad), sr = Math.sin((shape.roll || 0) * rad);
  // From the world into the shape's own upright position (undo roll, tip, turn).
  const local = function (x, y, z) {
    x -= at[0]; y -= at[1]; z -= at[2];
    const x1 = x * ct + y * st, y1 = -x * st + y * ct;          // undo the turn (around z)
    const y2 = y1 * cp + z * sp, z2 = -y1 * sp + z * cp;        // undo the tip (around x)
    return [x1 * cr - z2 * sr, y2, x1 * sr + z2 * cr];          // undo the roll (around y)
  };
  // From the shape's own position back into the world (for the bounding box).
  const world = function (x, y, z) {
    const x0 = x * cr + z * sr, z0 = -x * sr + z * cr;
    const y1 = y * cp - z0 * sp, z1 = y * sp + z0 * cp;
    return [at[0] + x0 * ct - y1 * st, at[1] + x0 * st + y1 * ct, at[2] + z1];
  };
  const hx = size[0] / 2, hy = size[1] / 2, hz = size[2] / 2;
  let distance, lo, hi;

  if (shape.kind === "rod") {
    const b = (shape.to || at).map(Number);
    const r0 = size[0] / 2, r1 = size[1] / 2;
    const ba = [b[0] - at[0], b[1] - at[1], b[2] - at[2]];
    const bb = Math.max(1e-6, ba[0] * ba[0] + ba[1] * ba[1] + ba[2] * ba[2]);
    distance = function (x, y, z) {
      const px = x - at[0], py = y - at[1], pz = z - at[2];
      const h = forgeClamp((px * ba[0] + py * ba[1] + pz * ba[2]) / bb, 0, 1);
      const dx = px - ba[0] * h, dy = py - ba[1] * h, dz = pz - ba[2] * h;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - (r0 + (r1 - r0) * h);
    };
    const r = Math.max(r0, r1);
    lo = [Math.min(at[0], b[0]) - r, Math.min(at[1], b[1]) - r, Math.min(at[2], b[2]) - r];
    hi = [Math.max(at[0], b[0]) + r, Math.max(at[1], b[1]) + r, Math.max(at[2], b[2]) + r];
  } else {
    let own;
    if (shape.kind === "ball") {
      own = function (x, y, z) {
        const k0 = Math.sqrt((x / hx) * (x / hx) + (y / hy) * (y / hy) + (z / hz) * (z / hz));
        const k1 = Math.sqrt((x / (hx * hx)) * (x / (hx * hx)) + (y / (hy * hy)) * (y / (hy * hy)) + (z / (hz * hz)) * (z / (hz * hz)));
        return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(hx, hy, hz);
      };
    } else if (shape.kind === "box") {
      const r = Math.min(shape.round != null ? shape.round : 0.7, hx, hy, hz);
      own = function (x, y, z) {
        const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r;
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
        return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
      };
    } else if (shape.kind === "ring") {
      const tube = hz, R = Math.max(0.1, hx - tube);
      own = function (x, y, z) {
        const q = Math.sqrt(x * x + y * y) - R;
        return Math.sqrt(q * q + z * z) - tube;
      };
    } else {
      // cylinder or cone (a cylinder is a cone with the same width on top)
      const top = shape.top != null ? Number(shape.top) : (shape.kind === "cylinder" ? 1 : 0);
      const r1 = hx, r2 = hx * Math.max(0, top), squash = hy / hx, h = hz;
      const k2x = r2 - r1, k2y = 2 * h, k2 = k2x * k2x + k2y * k2y;
      own = function (x, y, z) {
        const ry = y / squash;
        const qx = Math.sqrt(x * x + ry * ry), qy = z;
        const cax = qx - Math.min(qx, qy < 0 ? r1 : r2), cay = Math.abs(qy) - h;
        const t = forgeClamp(((r2 - qx) * k2x + (h - qy) * k2y) / k2, 0, 1);
        const cbx = qx - r2 + k2x * t, cby = qy - h + k2y * t;
        const sign = (cbx < 0 && cay < 0) ? -1 : 1;
        return sign * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby)) * Math.min(1, squash);
      };
      if (top > 1) { /* wider on top: the box below still covers it */ }
    }
    distance = function (x, y, z) {
      const p = local(x, y, z);
      return own(p[0], p[1], p[2]);
    };
    const wide = shape.kind === "cone" || shape.kind === "cylinder" ? Math.max(1, shape.top || 0) : 1;
    lo = [Infinity, Infinity, Infinity];
    hi = [-Infinity, -Infinity, -Infinity];
    for (const cx of [-hx * wide, hx * wide]) for (const cy of [-hy * wide, hy * wide]) for (const cz of [-hz, hz]) {
      const p = world(cx, cy, cz);
      for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
    }
  }
  return {
    cut: shape.op === "cut",
    blend: shape.blend != null ? Number(shape.blend) : 1.2,
    distance: distance,
    lo: lo, hi: hi
  };
}

// How far a point is from a box (0 inside it): a quick "is it even close?" check.
function forgeBoxGap(x, y, z, lo, hi) {
  const dx = Math.max(lo[0] - x, 0, x - hi[0]);
  const dy = Math.max(lo[1] - y, 0, y - hi[1]);
  const dz = Math.max(lo[2] - z, 0, z - hi[2]);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// ---------------------------------------------------------------------
// 3. PHOTOS: find the object in a photo and measure it
// ---------------------------------------------------------------------
// Reads an <img> into a small grid: where the object is (its "mask"), how
// far each spot is from the outline, and the light/dark detail.
// tolerance: how different from the background a color must be (5–150).
function forgeReadPhoto(img, tolerance, opts) {
  opts = opts || {};
  const most = opts.most || 180;
  const scale = Math.min(1, most / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(8, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(8, Math.round((img.naturalHeight || img.height) * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;

  // The background color = the middle value of the colors around the edge.
  const edge = [[], [], []];
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) for (let c = 0; c < 3; c++) edge[c].push(px[(y * w + x) * 4 + c]);
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) for (let c = 0; c < 3; c++) edge[c].push(px[(y * w + x) * 4 + c]);
  const bg = edge.map(function (list) { list.sort(function (a, b) { return a - b; }); return list[list.length >> 1]; });
  // 👆 Spots the person tapped as "background" (u, v from 0 to 1): their colors count as background too,
  // and the flood also starts there (so a hole inside the object, like between legs, can be cut out).
  const tapIndex = (Array.isArray(opts.taps) ? opts.taps : []).slice(0, 20).map(function (t) {
    const x = Math.min(w - 1, Math.max(0, Math.floor(Number(t.u) * w))), y = Math.min(h - 1, Math.max(0, Math.floor(Number(t.v) * h)));
    return y * w + x;
  });
  const bgColors = [bg].concat(tapIndex.map(function (i) { return [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]; }));
  const farFromBg = function (i) {
    for (const c of bgColors) {
      const dr = px[i * 4] - c[0], dg = px[i * 4 + 1] - c[1], db = px[i * 4 + 2] - c[2];
      if (Math.sqrt(dr * dr + dg * dg + db * db) <= tolerance) return false;
    }
    return true;
  };

  // Flood in from the edges through background-colored pixels. Whatever the
  // flood can't reach is the object (so white spots INSIDE it stay solid).
  const isBg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  const seed = function (i) { if (!isBg[i] && !farFromBg(i)) { isBg[i] = 1; queue[tail++] = i; } };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  for (const i of tapIndex) seed(i);
  while (head < tail) {
    const i = queue[head++], x = i % w, y = (i - x) / w;
    if (x > 0) seed(i - 1);
    if (x < w - 1) seed(i + 1);
    if (y > 0) seed(i - w);
    if (y < h - 1) seed(i + w);
  }

  // Keep only the biggest piece of the object (drops specks of dust).
  const part = new Int32Array(w * h).fill(-1);
  let best = -1, bestSize = 0, count = 0;
  for (let start = 0; start < w * h; start++) {
    if (isBg[start] || part[start] >= 0) continue;
    head = 0; tail = 0; queue[tail++] = start; part[start] = count;
    while (head < tail) {
      const i = queue[head++], x = i % w, y = (i - x) / w;
      const visit = function (j) { if (!isBg[j] && part[j] < 0) { part[j] = count; queue[tail++] = j; } };
      if (x > 0) visit(i - 1);
      if (x < w - 1) visit(i + 1);
      if (y > 0) visit(i - w);
      if (y < h - 1) visit(i + w);
    }
    if (tail > bestSize) { bestSize = tail; best = count; }
    count++;
  }
  const mask = new Uint8Array(w * h);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  if (opts.allParts) {
    // Text: every letter counts, and the holes in letters (O, A, B…) stay holes
    bestSize = 0;
    for (let i = 0; i < w * h; i++) if (farFromBg(i)) { part[i] = 0; bestSize++; } else part[i] = -1;
    best = bestSize ? 0 : -1;
  }
  for (let i = 0; i < w * h; i++) {
    if (part[i] === best && best >= 0) {
      mask[i] = 1;
      const x = i % w, y = (i - x) / w;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  const coverage = bestSize / (w * h);

  // Distance from the outline, in pixels (+ outside, - inside), "chamfer" style:
  // two sweeps over the grid, each spot learning from its neighbors.
  const distTo = function (wanted) {
    const d = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) d[i] = mask[i] === wanted ? 0 : 1e6;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x > 0) d[i] = Math.min(d[i], d[i - 1] + 1);
      if (y > 0) d[i] = Math.min(d[i], d[i - w] + 1);
      if (x > 0 && y > 0) d[i] = Math.min(d[i], d[i - w - 1] + 1.414);
      if (x < w - 1 && y > 0) d[i] = Math.min(d[i], d[i - w + 1] + 1.414);
    }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (x < w - 1) d[i] = Math.min(d[i], d[i + 1] + 1);
      if (y < h - 1) d[i] = Math.min(d[i], d[i + w] + 1);
      if (x < w - 1 && y < h - 1) d[i] = Math.min(d[i], d[i + w + 1] + 1.414);
      if (x > 0 && y < h - 1) d[i] = Math.min(d[i], d[i + w - 1] + 1.414);
    }
    return d;
  };
  const toInside = distTo(1), toOutside = distTo(0);
  const edgeDist = new Float32Array(w * h);
  let deepest = 1;
  for (let i = 0; i < w * h; i++) {
    edgeDist[i] = mask[i] ? -(toOutside[i] - 0.5) : toInside[i] - 0.5;
    if (mask[i]) deepest = Math.max(deepest, toOutside[i]);
  }
  // A tiny blur smooths the stair-steps of the pixels, so the carved sides come out smooth.
  const smoothEdge = forgeBlur(edgeDist, w, h, 1);

  // Light and dark: the fine detail (each spot minus its blurred neighborhood)
  // plus a little of the overall brightness.
  const gray = new Float32Array(w * h);
  let sum = 0, n = 0;
  for (let i = 0; i < w * h; i++) {
    gray[i] = (0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2]) / 255;
    if (mask[i]) { sum += gray[i]; n++; }
  }
  const mean = n ? sum / n : 0.5;
  const blur = forgeBlur(gray, w, h, 5);
  const detail = new Float32Array(w * h);
  let peak = 1e-6;
  for (let i = 0; i < w * h; i++) {
    detail[i] = mask[i] ? (gray[i] - blur[i]) * 2.2 + (gray[i] - mean) * 0.6 : 0;
    peak = Math.max(peak, Math.abs(detail[i]));
  }
  for (let i = 0; i < w * h; i++) detail[i] = forgeClamp(detail[i] / Math.min(peak, 0.5), -1, 1);
  const smooth = forgeBlur(detail, w, h, 1);

  return {
    w: w, h: h, mask: mask, edgeDist: smoothEdge, detail: smooth, deepest: deepest,
    box: { x0: x0, y0: y0, x1: x1, y1: y1 }, coverage: coverage, found: bestSize > 20 && coverage < 0.97, canvas: canvas
  };
}

// A quick box blur (r pixels each way), done across then down.
function forgeBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += src[y * w + xx]; n++; } }
    tmp[y * w + x] = s / n;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; n++; } }
    out[y * w + x] = s / n;
  }
  return out;
}

// Paints the found outline on a little canvas so you can check it.
function forgeDrawMask(canvas, photo) {
  canvas.width = photo.w; canvas.height = photo.h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(photo.canvas, 0, 0);
  const image = ctx.getImageData(0, 0, photo.w, photo.h);
  for (let i = 0; i < photo.w * photo.h; i++) {
    if (!photo.mask[i]) {
      image.data[i * 4] = image.data[i * 4] * 0.25 + 40;
      image.data[i * 4 + 1] = image.data[i * 4 + 1] * 0.25 + 20;
      image.data[i * 4 + 2] = image.data[i * 4 + 2] * 0.25 + 60;
    } else if (Math.abs(photo.edgeDist[i]) < 1) {
      image.data[i * 4] = 255; image.data[i * 4 + 1] = 200; image.data[i * 4 + 2] = 40;
    }
  }
  ctx.putImageData(image, 0, 0);
}

// Reads a value from a photo grid at a spot between pixels (blends the 4 nearest).
function forgeSample(grid, w, h, u, v) {
  const x = forgeClamp(u, 0, w - 1.001), y = forgeClamp(v, 0, h - 1.001);
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const i = iy * w + ix;
  return (grid[i] * (1 - fx) + grid[i + 1] * fx) * (1 - fy) + (grid[i + w] * (1 - fx) + grid[i + w + 1] * fx) * fy;
}

// Places a photo over the model: the object's outline is stretched to the
// model's height and centered on it. "across" is x for the front photo and
// y for the side photo. Returns a function giving the outline distance and
// the detail, in mm, at any (across, z).
function forgeFitPhoto(photo, center, height) {
  const b = photo.box;
  const mmPerPx = height / Math.max(1, b.y1 - b.y0 + 1);
  const midU = (b.x0 + b.x1 + 1) / 2;
  return {
    mmPerPx: mmPerPx,
    halfWidth: (b.x1 - b.x0 + 1) / 2 * mmPerPx,
    deepest: photo.deepest * mmPerPx,
    at: function (across, z) {
      const u = (across - center) / mmPerPx + midU - 0.5;
      const v = (b.y1 + 0.5) - z / mmPerPx;
      let d = forgeSample(photo.edgeDist, photo.w, photo.h, u, v);
      const outU = Math.max(0, -u, u - (photo.w - 1)), outV = Math.max(0, -v, v - (photo.h - 1));
      d += Math.sqrt(outU * outU + outV * outV);
      return { edge: d * mmPerPx, detail: forgeSample(photo.detail, photo.w, photo.h, u, v) };
    }
  };
}

// ---------------------------------------------------------------------
// 4. BUILDING: shapes + photo → a closed skin of triangles
// ---------------------------------------------------------------------
// options: { detail (grid steps on the longest side), size (mm, longest side),
//   base (bool), front, side (photos from forgeReadPhoto or null),
//   carve (0–1), puff (bool), puffDepth (mm), relief (mm), flip (bool) }
// 🧱 The stand's shape (the Stand designer). dx, dy: from the middle; the top of the stand is z = 0
// (a hill bulges a little above it, so feet sink into the grass), the bottom is z = -h.
function forgeBaseDistance(kind, dx, dy, z, r, h) {
  const rr = Math.sqrt(dx * dx + dy * dy);
  if (kind === "square") {
    const q = Math.max(Math.abs(dx), Math.abs(dy)) - r * 0.92;
    return Math.max(q, z, -h - z);
  }
  if (kind === "hex") {
    const ax = Math.abs(dx), ay = Math.abs(dy);
    const q = Math.max(ax * 0.866 + ay * 0.5, ay) - r * 0.95;   // a flat-sided six-sided shape
    return Math.max(q, z, -h - z);
  }
  if (kind === "rock") {
    const a = Math.atan2(dy, dx);
    const edge = r * (1 + 0.07 * Math.sin(5 * a) + 0.05 * Math.sin(3 * a + 1.3) + 0.03 * Math.sin(11 * a + 0.4));
    const top = 0.9 * Math.sin(dx * 0.45) * Math.cos(dy * 0.5) * Math.min(1, (r - rr) / 4);   // a lumpy top
    return Math.max(rr - edge, z - top, -h - 1.5 - z);
  }
  if (kind === "hill") {
    const t = Math.min(1, rr / r);
    const top = 3 * (1 - t * t) - 0.5;   // a gentle dome
    return Math.max(rr - r, (z - top) * 0.8, -h - z);
  }
  return Math.max(rr - r, z, -h - z);   // round
}

function forgeBuild(shapeList, options) {
  const started = Date.now();
  const puffing = !!(options.puff && options.front);
  const shapeNumbers = [];   // usedShapes[n] came from shapeList[shapeNumbers[n]]
  let usedShapes = shapeList.filter(function (s, i) { const keep = !(puffing && s.clay); if (keep) shapeNumbers.push(i); return keep; });
  // Everything rests on the floor: if the lowest shape floats above z = 0, move them all down
  const lowest = Math.min.apply(null, usedShapes.map(forgeCompile).filter(function (c) { return !c.cut; }).map(function (c) { return c.lo[2]; }).concat([Infinity]));
  if (lowest > 0 && lowest !== Infinity) {
    usedShapes = usedShapes.map(function (sh) {
      const copy = JSON.parse(JSON.stringify(sh));
      copy.at[2] -= lowest;
      if (copy.to) copy.to[2] -= lowest;
      return copy;
    });
  }
  // 🫧 Smoothness: one slider that makes every join softer (more melted) or crisper
  const smooth = options.smooth == null || !isFinite(Number(options.smooth)) ? 1 : Math.max(0, Math.min(3, Number(options.smooth)));   // (0 = sharp, so not "|| 1")
  if (smooth !== 1) usedShapes = usedShapes.map(function (sh) {
    return Object.assign({}, sh, { blend: (sh.blend != null ? Number(sh.blend) : 1.2) * smooth });
  });
  const compiled = usedShapes.map(forgeCompile);
  const adds = compiled.filter(function (s) { return !s.cut; });
  // The model's box (before any photo), from the shapes that add material.
  const lo = [Infinity, Infinity, 0], hi = [-Infinity, -Infinity, -Infinity];
  for (const s of adds) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], s.lo[i]); hi[i] = Math.max(hi[i], s.hi[i]); }
  if (!adds.length) { lo[0] = -15; lo[1] = -10; hi[0] = 15; hi[1] = 10; hi[2] = 40; }
  lo[2] = 0;
  hi[2] = Math.max(hi[2], 2);
  const center = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
  const modelH = hi[2];

  // How far from the shapes alone (no photo, base or extras): negative = inside them
  const shapeField = function (x, y, z, skip) {
    let d = Infinity;
    for (let i = 0; i < compiled.length; i++) {
      const sh = compiled[i];
      const gap = forgeBoxGap(x, y, z, sh.lo, sh.hi);
      if (sh.cut) {
        if (gap > sh.blend + skip || d === Infinity) continue;
        d = -forgeSmoothMin(-d, sh.distance(x, y, z), sh.blend * 0.5);
      } else {
        if (gap >= d + sh.blend) continue;    // too far away to make any difference
        d = d === Infinity ? sh.distance(x, y, z) : forgeSmoothMin(d, sh.distance(x, y, z), sh.blend);
      }
    }
    return d;
  };
  // The highest solid point (for a keychain loop on top), and the front-most solid point
  // at floor level (where a name plate or a flat loop can join on).
  const probe = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2]) / 60;
  const highestPoint = function () {
    let best = null;
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) {
      const x = lo[0] + (hi[0] - lo[0]) * i / 12, y = lo[1] + (hi[1] - lo[1]) * j / 12;
      for (let z = hi[2]; z > 0; z -= probe) {
        if (shapeField(x, y, z, probe) < 0) {
          // Only a spot with some meat under it (not the very tip of a horn or a spike)
          if (shapeField(x, y, z - probe * 3, probe) < -probe * 1.2 && (!best || z > best[2])) best = [x, y, z];
          break;
        }
        if (best && z < best[2]) break;
      }
    }
    return best || [center[0], center[1], hi[2]];
  };
  const frontPoint = function (atZ) {
    let best = null;
    for (let i = 0; i <= 24; i++) {
      const x = lo[0] + (hi[0] - lo[0]) * i / 24;
      for (let y = lo[1]; y < hi[1]; y += probe) {
        if (shapeField(x, y, atZ, probe) < 0) { if (!best || y < best[1]) best = [x, y, atZ]; break; }
        if (best && y > best[1]) break;
      }
    }
    return best || [center[0], lo[1], atZ];
  };

  const front = options.front ? forgeFitPhoto(options.front, center[0], modelH) : null;
  const side = options.side ? forgeFitPhoto(options.side, center[1], modelH) : null;
  const carve = forgeClamp(Number(options.carve) || 0, 0, 1);
  const relief = (Number(options.relief) || 0) * (options.flip ? -1 : 1);
  const puff = !!(options.puff && front);
  const puffHalf = Math.max(1, Number(options.puffDepth) || 20) / 2;

  // Room for everything: the shapes, the puffed photo, and a little margin.
  const gLo = lo.slice(), gHi = hi.slice();
  if (front) {
    gLo[0] = Math.min(gLo[0], center[0] - front.halfWidth); gHi[0] = Math.max(gHi[0], center[0] + front.halfWidth);
  }
  if (puff) { gLo[1] = Math.min(gLo[1], center[1] - puffHalf); gHi[1] = Math.max(gHi[1], center[1] + puffHalf); }
  if (side) {
    gLo[1] = Math.min(gLo[1], center[1] - side.halfWidth); gHi[1] = Math.max(gHi[1], center[1] + side.halfWidth);
  }

  // ✍️ NAME TEXT: raised letters on a little plate lying in front of the model.
  let plate = null;
  const words = String(options.nameText || "").trim().slice(0, 24);
  if (words) {
    const modelW = Math.max(gHi[0] - gLo[0], 12);
    const lh = forgeClamp(Math.max(modelW, hi[2], hi[1] - lo[1]) * 0.22, 7, 30);   // letter height
    const textGrid = forgeTextGrid(words);
    if (textGrid.found) {
      const b = textGrid.box;
      const mmPerPx = lh / Math.max(1, b.y1 - b.y0 + 1);
      const textW = (b.x1 - b.x0 + 1) * mmPerPx;
      const pw = Math.max(modelW * 0.9, textW + lh * 1.2), pd = lh * 1.7, pt = Math.max(1.6, lh * 0.2);
      // Touch the front of whatever stands on the floor (feet, a base, the point of a heart)
      const touch = frontPoint(Math.min(pt * 0.5, hi[2] * 0.5));
      const py = touch[1] - pd / 2 + Math.min(2.5, pd * 0.2);
      const pcx = Math.min(Math.max(center[0], touch[0] - pw / 2 + 2), touch[0] + pw / 2 - 2);   // the plate covers that spot
      plate = { cx: pcx, cy: py, hw: pw / 2, hd: pd / 2, pt: pt, raise: Math.max(1.2, pt * 0.8), mmPerPx: mmPerPx, grid: textGrid,
                midU: (b.x0 + b.x1 + 1) / 2, midV: (b.y0 + b.y1 + 1) / 2 };
      gLo[0] = Math.min(gLo[0], pcx - pw / 2); gHi[0] = Math.max(gHi[0], pcx + pw / 2);
      gLo[1] = Math.min(gLo[1], py - pd / 2);
      gHi[2] = Math.max(gHi[2], pt + plate.raise);
    }
  }
  // 🔑 KEYCHAIN: a loop on top (or, for flat things, at the front end, lying flat)
  let loop = null;
  if (options.keychain) {
    const big = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2]);
    const outer = forgeClamp(big * 0.3, 8, 40), thick = outer * 0.26;
    const flat = hi[2] < 0.35 * Math.max(hi[0] - lo[0], hi[1] - lo[1]);
    if (flat) {
      const tip = frontPoint(Math.min(thick / 2, hi[2] * 0.5));   // the front-most point, lying flat
      loop = forgeCompile(fRing(tip[0], tip[1] - outer / 2 + thick * 0.9, thick / 2, outer, thick));
    } else {
      const top = highestPoint();                                 // on top of the highest point
      loop = forgeCompile(fRing(top[0], top[1], top[2] + outer / 2 - thick * 0.9, outer, thick, { tip: 90 }));
    }
    for (let i = 0; i < 3; i++) { gLo[i] = Math.min(gLo[i], loop.lo[i]); gHi[i] = Math.max(gHi[i], loop.hi[i]); }
    gLo[2] = Math.min(gLo[2], 0);
  }

  // The stand: a round base under everything.
  let baseR = 0;
  const baseH = 3;
  if (options.base) {
    baseR = Math.max(12.5, Math.ceil(Math.max(gHi[0] - gLo[0], gHi[1] - gLo[1]) / 2 + 2));
    gLo[0] = Math.min(gLo[0], center[0] - baseR); gHi[0] = Math.max(gHi[0], center[0] + baseR);
    gLo[1] = Math.min(gLo[1], center[1] - baseR); gHi[1] = Math.max(gHi[1], center[1] + baseR);
    gLo[2] = -baseH - 2;   // (a rock stand goes a little deeper)
  }
  const longest = Math.max(gHi[0] - gLo[0], gHi[1] - gLo[1], gHi[2] - gLo[2]);
  const steps = Math.max(24, Math.min(200, Math.round(options.detail) || 90));
  const cell = longest / steps;
  const pad = 2 * cell + Math.abs(relief) + 1;
  for (let i = 0; i < 3; i++) { gLo[i] -= pad; gHi[i] += pad; }
  const floor = options.base ? -baseH : 0;
  const nx = Math.ceil((gHi[0] - gLo[0]) / cell) + 1;
  const ny = Math.ceil((gHi[1] - gLo[1]) / cell) + 1;
  const nz = Math.ceil((gHi[2] - gLo[2]) / cell) + 1;
  const skip = cell * 2;

  const plateSlab = function (x, y, z) { return Math.max(Math.abs(x - plate.cx) - plate.hw, Math.abs(y - plate.cy) - plate.hd, z - plate.pt, -z); };
  const plateLetters = function (x, y, z) {
    const u = (x - plate.cx) / plate.mmPerPx + plate.midU - 0.5;
    const v = plate.midV - 0.5 - (y - plate.cy) / plate.mmPerPx;   // the tops of the letters point away from you
    const g = plate.grid;
    const outU = Math.max(0, -u, u - (g.w - 1)), outV = Math.max(0, -v, v - (g.h - 1));
    const edge = (forgeSample(g.edgeDist, g.w, g.h, u, v) + Math.sqrt(outU * outU + outV * outV)) * plate.mmPerPx;
    return Math.max(edge, z - (plate.pt + plate.raise), plate.pt * 0.5 - z);
  };

  // How far is any point from the finished model's surface? (negative = inside)
  const field = function (x, y, z) {
    let d = Infinity;
    for (let i = 0; i < compiled.length; i++) {
      const s = compiled[i];
      const gap = forgeBoxGap(x, y, z, s.lo, s.hi);
      if (s.cut) {
        if (gap > s.blend + skip || d === Infinity) continue;
        const c = s.distance(x, y, z);
        d = -forgeSmoothMin(-d, c, s.blend * 0.5);
      } else {
        if (gap >= d + s.blend) continue;    // too far away to make any difference
        d = d === Infinity ? s.distance(x, y, z) : forgeSmoothMin(d, s.distance(x, y, z), s.blend);
      }
    }
    if (z > 0) {
      if (front) {
        const f = front.at(x, z);
        if (puff) {
          // The photo "puffed up" like a pillow: thickest in the middle of the outline.
          const inside = forgeClamp(-f.edge / Math.max(1, front.deepest), 0, 1);
          const half = puffHalf * Math.sqrt(inside);
          const pillow = Math.max(f.edge, Math.abs(y - center[1]) - half);
          d = d === Infinity ? pillow : forgeSmoothMin(d, pillow, 1);
        }
        if (carve > 0 && d !== Infinity) d += carve * (Math.max(d, f.edge) - d);
        if (relief && d !== Infinity) {
          // Only the front half gets the photo's detail pressed into it.
          const facing = forgeClamp((center[1] - y) / Math.max(4, (hi[1] - lo[1]) * 0.35), 0, 1);
          d -= relief * f.detail * facing;
        }
      }
      if (side && carve > 0 && d !== Infinity) {
        const s = side.at(y, z);
        d += carve * (Math.max(d, s.edge) - d);
      }
    }
    if (plate) d = Math.min(d, plateSlab(x, y, z), plateLetters(x, y, z));
    if (loop) d = Math.min(d, loop.distance(x, y, z));
    if (baseR) {
      const dx = x - center[0], dy = y - center[1];
      d = Math.min(d, forgeBaseDistance(options.baseShape, dx, dy, z, baseR, baseH));
    }
    if (d === Infinity) d = 1e3;
    return Math.max(d, floor - z);           // a flat bottom so it sits on the printer bed
  };

  // 🧲 Fridge magnet: a round pocket in the bottom for a 10 mm × 3 mm magnet (10.5 mm wide,
  // 3.2 mm deep, real size). Only if there's solid model all around it, so it can't break through.
  let magnet = null;
  if (options.magnet) {
    const mm = options.scale > 0 ? 1 / options.scale : longest / Math.max(5, Number(options.size) || 50);   // shape units per real millimeter (close enough)
    const r = 5.25 * mm, depth = 3.2 * mm, wall = 1.2 * mm;
    let ok = field(center[0], center[1], floor + depth + 0.8 * mm) < 0;   // at least 0.8 mm of roof over the magnet
    for (let a = 0; a < 8 && ok; a++) {
      const ang = a * Math.PI / 4;
      for (const h of [0.3, 1]) if (field(center[0] + Math.cos(ang) * (r + wall), center[1] + Math.sin(ang) * (r + wall), floor + h * depth) > 0) ok = false;
    }
    magnet = { r: r, depth: depth, ok: ok };
  }
  const sample = magnet && magnet.ok ? function (x, y, z) {
    const dx = x - center[0], dy = y - center[1];
    const hole = Math.max(Math.sqrt(dx * dx + dy * dy) - magnet.r, z - (floor + magnet.depth));
    return Math.max(field(x, y, z), -hole);
  } : field;

  // Sample the field at every grid point.
  const values = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) {
    const z = gLo[2] + k * cell;
    for (let j = 0; j < ny; j++) {
      const y = gLo[1] + j * cell;
      let row = (k * ny + j) * nx;
      for (let i = 0; i < nx; i++) values[row++] = sample(gLo[0] + i * cell, y, z);
    }
  }
  let tris = forgeDropSpecks(forgeSurfaceNets(values, nx, ny, nz, gLo, cell));
  const specks = forgeDropSpecks.dropped;

  // Scale it so the longest side is the size asked for, centered, resting on z = 0.
  // (options.scale: the fine tuner keeps the scale it had, so changing one piece never resizes the others)
  const box = measureModel(tris);
  const scale = options.scale > 0 ? options.scale : tris.length ? (Number(options.size) || 50) / Math.max(box.size[0], box.size[1], box.size[2]) : 1;
  const mx = (box.min[0] + box.max[0]) / 2, my = (box.min[1] + box.max[1]) / 2, mz = box.min[2];
  const moved = new Map();
  const place = function (p) {
    let q = moved.get(p);
    if (!q) { q = [(p[0] - mx) * scale, (p[1] - my) * scale, (p[2] - mz) * scale]; moved.set(p, q); }
    return q;
  };
  tris = tris.map(function (t) { return [place(t[0]), place(t[1]), place(t[2])]; });
  // (so the page can find which shape each triangle came from: shape point = tri point / scale + offset)
  const placed = { scale: scale, offset: [mx, my, mz + (lowest > 0 && lowest !== Infinity ? lowest : 0)] };

  // 🎨 WHICH PIECE IS IT? Every piece that adds plastic, with how far a point is from it. A piece's key is its
  // number in the shape list, or "extra" (stand, loop, name plate) or "letters" (the raised name).
  const pieces = [];
  compiled.forEach(function (c, n) { if (!c.cut) pieces.push({ key: shapeNumbers[n], lo: c.lo, hi: c.hi, distance: c.distance }); });
  if (baseR) pieces.push({ key: "extra", distance: function (x, y, z) { return forgeBaseDistance(options.baseShape, x - center[0], y - center[1], z, baseR, baseH); } });
  if (loop) pieces.push({ key: "extra", lo: loop.lo, hi: loop.hi, distance: loop.distance });
  if (plate) pieces.push({ key: "extra", distance: plateSlab }, { key: "letters", distance: plateLetters });
  // The piece at a point of the finished model (in real mm)
  const pieceAt = function (x, y, z) {
    x = x / scale + mx; y = y / scale + my; z = z / scale + mz;
    let best = null, bestD = Infinity;
    for (const p of pieces) { const d = p.distance(x, y, z); if (d < bestD) { bestD = d; best = p.key; } }
    return best;
  };
  // Cut the finished model into closed parts, one per group. groupOf(key) says which group a piece belongs to.
  // The border between two groups is where a point is equally far from both, so the parts touch and never overlap.
  const split = function (groupOf) {
    const names = [];
    const groupNo = pieces.map(function (p) { const g = String(groupOf(p.key)); if (!names.includes(g)) names.push(g); return names.indexOf(g); });
    if (names.length < 2) return [{ group: names[0] || "all", tris: tris }];
    const owner = new Int16Array(values.length).fill(-1), border = new Float32Array(values.length);
    const near = new Float64Array(names.length);
    const boxes = names.map(function () { return [nx, ny, nz, -1, -1, -1]; });
    let n = -1;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      n++;
      if (values[n] > cell * 2) continue;          // empty air
      const x = gLo[0] + i * cell, y = gLo[1] + j * cell, z = gLo[2] + k * cell;
      near.fill(1e6);
      pieces.forEach(function (p, q) {
        const g = groupNo[q];
        if (p.lo && forgeBoxGap(x, y, z, p.lo, p.hi) > near[g]) return;
        near[g] = Math.min(near[g], p.distance(x, y, z));
      });
      let first = 0, second = -1;
      for (let g = 1; g < near.length; g++) {
        if (near[g] < near[first]) { second = first; first = g; } else if (second < 0 || near[g] < near[second]) second = g;
      }
      owner[n] = first;
      border[n] = (near[second] - near[first]) / 2;   // how far it is to the next group's side
      if (values[n] < 0) {
        const b = boxes[first];
        b[0] = Math.min(b[0], i); b[1] = Math.min(b[1], j); b[2] = Math.min(b[2], k);
        b[3] = Math.max(b[3], i); b[4] = Math.max(b[4], j); b[5] = Math.max(b[5], k);
      }
    }
    const out = [];
    names.forEach(function (name, g) {
      const b = boxes[g];
      if (b[3] < 0) return;                         // this group is completely hidden or cut away
      const from = [0, 1, 2].map(function (a) { return Math.max(0, b[a] - 2); });
      const to = [nx, ny, nz].map(function (count, a) { return Math.min(count - 1, b[a + 3] + 2); });
      const sx = to[0] - from[0] + 1, sy = to[1] - from[1] + 1, sz = to[2] - from[2] + 1;
      const own = new Float32Array(sx * sy * sz);
      let m = 0;
      for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) for (let i = from[0]; i <= to[0]; i++) {
        const at = (k * ny + j) * nx + i;
        own[m++] = owner[at] < 0 ? values[at] : Math.max(values[at], owner[at] === g ? -border[at] : border[at]);
      }
      const origin = [0, 1, 2].map(function (a) { return gLo[a] + from[a] * cell; });
      const skin = forgeLosePieces(forgeSurfaceNets(own, sx, sy, sz, origin, cell), specks, cell);
      const moved2 = new Map();
      const put = function (p) { let q = moved2.get(p); if (!q) { q = [(p[0] - mx) * scale, (p[1] - my) * scale, (p[2] - mz) * scale]; moved2.set(p, q); } return q; };
      if (skin.length) out.push({ group: name, tris: skin.map(function (t) { return t.map(put); }) });
    });
    return out;
  };
  return { tris: tris, placed: placed, pieceAt: pieceAt, split: split, seconds: (Date.now() - started) / 1000, steps: steps, found: !!tris.length,
           magnet: magnet ? (magnet.ok ? "ok" : "no room") : "" };
}

// Tiny loose bits (the very tip of a horn, a speck in a letter) can't print: drop any
// piece of skin made of fewer than 40 triangles (and under 0.2% of the model).
function forgeDropSpecks(tris) {
  const parent = new Map();
  const find = function (x) { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  for (const t of tris) {
    for (const p of t) if (!parent.has(p)) parent.set(p, p);
    const a = find(t[0]);
    parent.set(find(t[1]), a);
    parent.set(find(t[2]), a);
  }
  const counts = new Map();
  for (const t of tris) { const r = find(t[0]); counts.set(r, (counts.get(r) || 0) + 1); }
  const small = Math.max(40, tris.length * 0.002);
  // remember where the dropped bits were, so splitting into colors can leave them out too
  const boxes = new Map();
  for (const t of tris) {
    const r = find(t[0]);
    if (counts.get(r) >= small) continue;
    if (!boxes.has(r)) boxes.set(r, []);
    boxes.get(r).push(t);
  }
  forgeDropSpecks.dropped = Array.from(boxes.values()).map(measureModel);
  return tris.filter(function (t) { return counts.get(find(t[0])) >= small; });
}
// Groups triangles that hang together (sharing points) into separate pieces of skin.
function forgeLooseBits(tris) {
  const parent = new Map();
  const find = function (x) { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  for (const t of tris) {
    for (const p of t) if (!parent.has(p)) parent.set(p, p);
    const a = find(t[0]);
    parent.set(find(t[1]), a);
    parent.set(find(t[2]), a);
  }
  const bits = new Map();
  for (const t of tris) { const r = find(t[0]); if (!bits.has(r)) bits.set(r, []); bits.get(r).push(t); }
  return Array.from(bits.values());
}
// Leaves out the bits that sit completely inside one of the dropped specks' boxes.
function forgeLosePieces(tris, specks, room) {
  if (!specks || !specks.length) return tris;
  return forgeLooseBits(tris).filter(function (bit) {
    const b = measureModel(bit);
    return !specks.some(function (s) { return [0, 1, 2].every(function (i) { return b.min[i] >= s.min[i] - room && b.max[i] <= s.max[i] + room; }); });
  }).reduce(function (all, bit) { for (const t of bit) all.push(t); return all; }, []);
}

// "Surface nets": every grid cube the surface passes through gets one point
// (the average of where the surface crosses its edges). Each grid edge that
// the surface crosses is shared by 4 cubes; their 4 points make a little
// square of skin, cut into 2 triangles. The result is a closed skin.
function forgeSurfaceNets(values, nx, ny, nz, origin, cell) {
  // the last grid is remembered, so a maker's model can be split into two colors at a height
  forgeSurfaceNets.last = { values: values, nx: nx, ny: ny, nz: nz, origin: origin.slice(), cell: cell };
  forgeSurfaceNets.count = (forgeSurfaceNets.count || 0) + 1;
  const at = function (i, j, k) { return values[(k * ny + j) * nx + i]; };
  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const point = new Array(cx * cy * cz);
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) {
      v[c] = at(i + corners[c][0], j + corners[c][1], k + corners[c][2]);
      if (v[c] < 0) inside++;
    }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const e of edges) {
      const a = v[e[0]], b = v[e[1]];
      if ((a < 0) === (b < 0)) continue;
      const t = a / (a - b);
      const ca = corners[e[0]], cb = corners[e[1]];
      sx += ca[0] + (cb[0] - ca[0]) * t; sy += ca[1] + (cb[1] - ca[1]) * t; sz += ca[2] + (cb[2] - ca[2]) * t;
      n++;
    }
    point[(k * cy + j) * cx + i] = [origin[0] + (i + sx / n) * cell, origin[1] + (j + sy / n) * cell, origin[2] + (k + sz / n) * cell];
  }
  const cellPoint = function (i, j, k) { return point[(k * cy + j) * cx + i]; };
  const tris = [];
  // The 4 points are listed going around the edge, so the square faces one
  // fixed way; "reverse" turns it round so it faces out of the model.
  const quad = function (a, b, c, d, reverse) {
    if (!a || !b || !c || !d) return;
    if (reverse) tris.push([a, c, b], [a, d, c]);
    else tris.push([a, b, c], [a, c, d]);
  };
  for (let k = 1; k < cz; k++) for (let j = 1; j < cy; j++) for (let i = 0; i < cx; i++) {
    const a = at(i, j, k), b = at(i + 1, j, k);          // an edge along x
    if ((a < 0) === (b < 0)) continue;
    quad(cellPoint(i, j - 1, k - 1), cellPoint(i, j, k - 1), cellPoint(i, j, k), cellPoint(i, j - 1, k), !(a < 0));
  }
  for (let k = 1; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 1; i < cx; i++) {
    const a = at(i, j, k), b = at(i, j + 1, k);          // an edge along y
    if ((a < 0) === (b < 0)) continue;
    quad(cellPoint(i - 1, j, k - 1), cellPoint(i, j, k - 1), cellPoint(i, j, k), cellPoint(i - 1, j, k), a < 0);
  }
  for (let k = 0; k < cz; k++) for (let j = 1; j < cy; j++) for (let i = 1; i < cx; i++) {
    const a = at(i, j, k), b = at(i, j, k + 1);          // an edge along z
    if ((a < 0) === (b < 0)) continue;
    quad(cellPoint(i - 1, j - 1, k), cellPoint(i, j - 1, k), cellPoint(i, j, k), cellPoint(i - 1, j, k), !(a < 0));
  }
  return tris;
}

// ---------------------------------------------------------------------
// 4b. EXTRAS: text, hero minis from Dragon Table, and glowing photo plaques
// ---------------------------------------------------------------------
// Words → a grid like a photo's (outline distance), so letters can be 3D.
function forgeTextGrid(words) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = "900 80px 'Avenir Next', 'Arial Black', 'Helvetica Neue', Arial, sans-serif";
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(words).width) + 30;
  canvas.width = Math.min(width, 1600);
  canvas.height = 110;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000000";
  ctx.font = font;
  ctx.textBaseline = "middle";
  ctx.fillText(words, 15, 58, canvas.width - 30);
  return forgeReadPhoto(canvas, 120, { allParts: true, most: 420 });
}

// A Dragon Table hero (from this browser's saved characters) → a figure recipe.
const FORGE_CLASS_LOOKS = {
  Barbarian: { sword: true, horns: true }, Bard: { cape: true }, Cleric: { robe: true, shield: true },
  Druid: { robe: true, staff: true }, Fighter: { helmet: true, sword: true, shield: true }, Monk: { robe: true },
  Paladin: { helmet: true, sword: true, shield: true, cape: true }, Ranger: { sword: true, cape: true },
  Rogue: { sword: true, cape: true }, Sorcerer: { robe: true, staff: true }, Warlock: { robe: true, staff: true, horns: true },
  Wizard: { robe: true, hat: true, staff: true }
};
const FORGE_SPECIES_LOOKS = {
  Elf: { ears: true }, Dwarf: { short: true }, Halfling: { short: true, bigHead: true }, Gnome: { short: true, bigHead: true },
  Orc: { ears: true }, Tiefling: { horns: true, tail: true }, Dragonborn: { horns: true, tail: true }, Goliath: {}, Human: {}
};
function forgeHeroRecipe(hero) {
  const cls = FORGE_CLASS_LOOKS[hero && hero.className] || {};
  const species = FORGE_SPECIES_LOOKS[hero && hero.species] || {};
  const look = Object.assign({}, cls, species);
  const has = {};
  for (const k of ["wings", "horns", "crown", "hat", "sword", "shield", "staff", "cape", "tail"]) if (look[k]) has[k] = true;
  return { name: "hero", shapes: forgePerson(look, has), note: "" };
}
function forgeLoadHeroes() {
  try {
    const list = JSON.parse(localStorage.getItem("characters") || "[]");
    return (Array.isArray(list) ? list : []).filter(function (h) { return h && typeof h.name === "string" && h.name.trim(); }).slice(0, 30);
  } catch (error) {
    return [];
  }
}

// 🖼️ A glowing photo plaque ("lithophane"): a thin tile, thicker where the photo is dark,
// so it shows the picture when a light shines through it. It stands up on a little foot.
// options: { size (mm, the longest side), thin, thick (mm), frame (bool) }. Built directly as
// triangles (much finer than the shape grid) and already in millimeters.
// 🍪 COOKIE CUTTER: a thin wall that follows a photo's (or drawing's) outline, standing up from a
// wider rim you press on. Real millimeters: the longest side is options.size (default 70 mm).
// The wall is 1.2 mm thick and 14 mm tall; the rim is 5 mm wide and 2.4 mm thick.
function forgeCookieCutter(photo, options) {
  const size = Math.max(30, Math.min(150, Number(options && options.size) || 70));
  const b = photo.box;
  const bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1;
  const mm = size / Math.max(bw, bh);                       // millimeters per photo pixel
  const midU = (b.x0 + b.x1 + 1) / 2, midV = (b.y0 + b.y1 + 1) / 2;
  const wall = 0.6, tall = 14, rimW = 5, rimT = 2.4;
  const edge = function (x, y) {                            // + outside, - inside, in mm
    const u = midU + x / mm, v = midV - y / mm;
    const outU = Math.max(0, -u, u - (photo.w - 1)), outV = Math.max(0, -v, v - (photo.h - 1));
    return forgeSample(photo.edgeDist, photo.w, photo.h, u, v) * mm + Math.sqrt(outU * outU + outV * outV) * mm;
  };
  const cutter = function (x, y, z) {
    const e = edge(x, y);
    const blade = Math.max(Math.abs(e) - wall, z - tall, -z);
    const rim = Math.max(Math.abs(e - (rimW / 2 - wall)) - rimW / 2, z - rimT, -z);   // reaches outward from the wall
    return Math.min(blade, rim);
  };
  const W0 = bw * mm + 2 * (rimW + 3), H = bh * mm + 2 * (rimW + 3);
  // 🍪➕ THE DOUGH STAMP (optional): the same outline a little smaller, printed flat next to the cutter, with a word
  // or the photo's dark parts raised on top, MIRRORED so they press into the cookie the right way round.
  const withStamp = Boolean(options && options.stamp);
  const shift = withStamp ? W0 - 2 * rimW : 0;            // the stamp sits to the right of the cutter
  let stamp = null;
  if (withStamp) {
    const plateT = 4, raise = 1.4, gap = 1.4;
    const word = String(options.word || "").trim().slice(0, 10);
    let height;
    if (word) {
      const grid = forgeTextGrid(word), tb = grid.box;
      const tw = tb.x1 - tb.x0 + 1, th = tb.y1 - tb.y0 + 1;
      const tmm = Math.min(bw * mm * 0.7 / tw, bh * mm * 0.45 / th);
      const tu = (tb.x0 + tb.x1 + 1) / 2, tv = (tb.y0 + tb.y1 + 1) / 2;
      height = function (x, y) {
        const u = tu - x / tmm, v = tv - y / tmm;   // minus x: mirrored
        if (u < 0 || v < 0 || u > grid.w - 1 || v > grid.h - 1) return 0;
        return forgeSample(grid.edgeDist, grid.w, grid.h, u, v) < 0 ? raise : 0;
      };
    } else {
      const ctx = photo.canvas.getContext("2d", { willReadFrequently: true });
      const px = ctx.getImageData(0, 0, photo.w, photo.h).data;
      let lo = 255, hi = 0;
      for (let i = 0; i < photo.w * photo.h; i++) if (photo.mask[i]) { const g = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11; lo = Math.min(lo, g); hi = Math.max(hi, g); }
      height = function (x, y) {
        const u = Math.round(midU - x / mm), v = Math.round(midV - y / mm);   // minus x: mirrored
        if (u < 0 || v < 0 || u >= photo.w || v >= photo.h) return 0;
        const i = v * photo.w + u;
        const g = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11;
        return (1 - (g - lo) / Math.max(hi - lo, 1)) > 0.5 ? raise : 0;      // the dark half of the picture stands up
      };
    }
    stamp = function (x, y, z) {
      const e = edge(-x, y) + gap + 1.0;                                  // the outline flipped too, and a bit smaller
      const plate = Math.max(e, -z, z - plateT);
      const top = Math.max(e + 1.2, plateT - 0.5 - z, z - plateT - height(x, y));   // raised parts stay 1.2 mm inside the edge
      return Math.min(plate, top);
    };
  }
  const field = function (x, y, z) {
    const a = cutter(x + shift / 2, y, z);
    return stamp ? Math.min(a, stamp(x - shift / 2, y, z)) : a;
  };
  const W = W0 + shift;
  const cell = Math.max(0.35, Math.max(W0, H) / 180);   // fine enough for a 1.2 mm wall (the cutter's size decides, not the stamp's)
  const origin = [-W / 2, -H / 2, -cell * 2];
  const nx = Math.ceil(W / cell) + 1, ny = Math.ceil(H / cell) + 1, nz = Math.ceil((tall + cell * 4) / cell) + 1;
  const values = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) {
    const z = origin[2] + k * cell;
    for (let j = 0; j < ny; j++) {
      const y = origin[1] + j * cell;
      let row = (k * ny + j) * nx;
      for (let i = 0; i < nx; i++) values[row++] = field(origin[0] + i * cell, y, z);
    }
  }
  return forgeDropSpecks(forgeSurfaceNets(values, nx, ny, nz, origin, cell));
}

// 🪙 GAME COIN: a round coin with a raised rim and raised text (a number like "5", or a short
// word) on its face. Real millimeters: options.size across (25 to 50 mm), 2.4 mm thick.
function forgeGameCoin(words, options) {
  const size = Math.max(20, Math.min(50, Number(options && options.size) || 30));
  const r = size / 2, thick = 2.4, raise = 0.9, rimW = Math.max(1.2, size * 0.05);
  const text = String(words || "1").trim().slice(0, 6) || "1";
  const grid = forgeTextGrid(text);
  const b = grid.box;
  const tw = b.x1 - b.x0 + 1, th = b.y1 - b.y0 + 1;
  const room = (r - rimW - 1.2) * 2;                        // the letters fit inside the rim
  const mm = Math.min(room * 0.92 / tw, room * 0.62 / th);
  const midU = (b.x0 + b.x1 + 1) / 2, midV = (b.y0 + b.y1 + 1) / 2;
  const letters = function (x, y) {
    const u = midU + x / mm, v = midV - y / mm;
    const outU = Math.max(0, -u, u - (grid.w - 1)), outV = Math.max(0, -v, v - (grid.h - 1));
    return (forgeSample(grid.edgeDist, grid.w, grid.h, u, v) + Math.sqrt(outU * outU + outV * outV)) * mm;
  };
  const field = function (x, y, z) {
    const rr = Math.sqrt(x * x + y * y);
    const disc = Math.max(rr - r, -z, z - thick);
    const rim = Math.max(rr - r, (r - rimW) - rr, -z, z - (thick + raise));
    const raised = Math.max(letters(x, y), rr - (r - rimW), -z, z - (thick + raise));
    return Math.min(disc, rim, raised);
  };
  const cell = Math.max(0.17, size / 170);   // sharp enough for the letters, without a huge file
  const origin = [-r - 1, -r - 1, -cell * 2];
  const n = Math.ceil((size + 2) / cell) + 1, nz = Math.ceil((thick + raise + cell * 4) / cell) + 1;
  const values = new Float32Array(n * n * nz);
  for (let k = 0; k < nz; k++) {
    const z = origin[2] + k * cell;
    for (let j = 0; j < n; j++) {
      const y = origin[1] + j * cell;
      let row = (k * n + j) * n;
      for (let i = 0; i < n; i++) values[row++] = field(origin[0] + i * cell, y, z);
    }
  }
  return forgeDropSpecks(forgeSurfaceNets(values, n, n, nz, origin, cell));
}

// 👾 PIXEL ART (moved in from App Master Apps): every colored square of a pixel drawing stands up 1.2 mm
// from a 2 mm plate that covers the drawing (plus a one-square border), with an optional keychain loop on top.
// Built as columns with walls in the same two layers everywhere, so the mesh is sealed.
function forgePixelArt(grid, size, options) {
  const mm = Math.max(1.5, Math.min(6, Number(options && options.mm) || 3)), base = 2, raise = 1.2;
  let x0 = size, y0 = size, x1 = -1, y1 = -1;
  grid.forEach(function (c, i) { if (c) { const x = i % size, y = Math.floor(i / size); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } });
  if (x1 < 0) return [];
  // the height grid: 1 = plate, 2 = raised square; one square of plate all around, and the loop on top
  const loop = Boolean(options && options.loop);
  const W = x1 - x0 + 3, H = y1 - y0 + 3 + (loop ? 4 : 0);
  const h = new Uint8Array(W * H);
  for (let j = 0; j < y1 - y0 + 3; j++) for (let i = 0; i < W; i++) h[j * W + i] = 1;
  grid.forEach(function (c, k) { if (!c) return; const x = k % size - x0 + 1, y = Math.floor(k / size) - y0 + 1; h[y * W + x] = 2; });
  if (loop) {
    // a ring of plate 3 squares wide with a 1-square hole, sticking out of the top edge (the top is the LAST rows)
    const mid = Math.floor(W / 2), top = y1 - y0 + 3;
    for (let j = top; j < top + 4; j++) for (let i = mid - 2; i <= mid + 2; i++) if (i >= 0 && i < W) h[j * W + i] = 1;
    for (let j = top + 1; j < top + 3; j++) for (let i = mid - 1; i <= mid; i++) if (i >= 0 && i < W) h[j * W + i] = 0;
  }
  for (let pass = 0; pass < 2; pass++) for (const L of [1, 2]) for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    if (h[a] >= L && h[d] >= L && h[b] < L && h[c] < L) h[b] = Math.max(h[b], L);
    else if (h[b] >= L && h[c] >= L && h[a] < L && h[d] < L) h[a] = Math.max(h[a], L);
  }
  const z = function (v) { return v === 2 ? base + raise : v === 1 ? base : 0; };
  // row 0 of the drawing is its TOP, so it goes at the back (largest y); the loop rows go above it
  const flipY = function (j) { return loop && j >= y1 - y0 + 3 ? j : (y1 - y0 + 2) - j; };
  const P = function (i, j, zz) { return [i * mm, j * mm, zz]; };
  const at = function (i, j) { return i < 0 || j < 0 || i >= W || j >= H ? 0 : h[j * W + i]; };
  // put the drawing rows the right way up: build a second grid g where row index = distance from the front
  const g = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) g[flipY(j) * W + i] = h[j * W + i];
  const gat = function (i, j) { return i < 0 || j < 0 || i >= W || j >= H ? 0 : g[j * W + i]; };
  const tris = [];
  const quad = function (a, b, c, d) { tris.push([a, b, c], [a, c, d]); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = g[j * W + i]; if (!v) continue;
    const top = z(v);
    quad(P(i, j, top), P(i + 1, j, top), P(i + 1, j + 1, top), P(i, j + 1, top));
    quad(P(i, j, 0), P(i, j + 1, 0), P(i + 1, j + 1, 0), P(i + 1, j, 0));
    // each wall goes from a to b so that it faces outward (toward the lower neighbor)
    const sides = [[i - 1, j, P(i, j + 1, 0), P(i, j, 0)], [i + 1, j, P(i + 1, j, 0), P(i + 1, j + 1, 0)], [i, j - 1, P(i, j, 0), P(i + 1, j, 0)], [i, j + 1, P(i + 1, j + 1, 0), P(i, j + 1, 0)]];
    for (const [ni, nj, a, b] of sides) {
      const low = z(gat(ni, nj));
      if (low >= top) continue;
      for (const [z0, z1] of [[0, base], [base, base + raise]]) {
        if (z0 < low || z1 > top) continue;
        quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]);
      }
    }
  }
  void at;
  return tris;
}

// 📐 A HEIGHT MAP ON STRIPS OF ANY WIDTH: xs and ys are where the strips start and end (in mm), and
// heights[j * (xs.length - 1) + i] is how tall the block over strip i, j is (0 = nothing there).
// Walls are cut at every height that's used anywhere, so neighbouring walls always meet edge to edge
// (that keeps the shape sealed, which slicers need).
function forgeStripField(xs, ys, heights, shiftX) {
  const nx = xs.length - 1, ny = ys.length - 1, dx = shiftX || 0;
  const levels = Array.from(new Set([0].concat(Array.from(heights)))).sort(function (a, b) { return a - b; });
  const P = function (i, j, z) { return [xs[i] + dx, ys[j], z]; };
  const at = function (i, j) { return i < 0 || j < 0 || i >= nx || j >= ny ? 0 : heights[j * nx + i]; };
  const tris = [];
  const quad = function (a, b, c, d) { tris.push([a, b, c], [a, c, d]); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const top = at(i, j); if (!top) continue;
    quad(P(i, j, top), P(i + 1, j, top), P(i + 1, j + 1, top), P(i, j + 1, top));
    quad(P(i, j, 0), P(i, j + 1, 0), P(i + 1, j + 1, 0), P(i + 1, j, 0));
    const sides = [[i - 1, j, P(i, j + 1, 0), P(i, j, 0)], [i + 1, j, P(i + 1, j, 0), P(i + 1, j + 1, 0)], [i, j - 1, P(i, j, 0), P(i + 1, j, 0)], [i, j + 1, P(i + 1, j + 1, 0), P(i, j + 1, 0)]];
    for (const [ni, nj, a, b] of sides) {
      const low = at(ni, nj);
      if (low >= top) continue;
      for (let k = 0; k < levels.length - 1; k++) {
        const z0 = levels[k], z1 = levels[k + 1];
        if (z0 < low || z1 > top) continue;
        quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]);
      }
    }
  }
  return tris;
}

// 🗃️ BOX & INSERT MAKER (the idea from App Master Apps): a box with a grid of slots inside, and a lid
// with a lip that drops inside the walls (printed upside down, next to the box).
function forgeBox(options) {
  const o = options || {};
  const num = function (v, lo, hi, d) { v = Number(v); return Math.max(lo, Math.min(hi, isFinite(v) && v ? v : d)); };
  const W = num(o.width, 20, 220, 98), D = num(o.depth, 20, 220, 48), H = num(o.height, 8, 80, 24);
  const cols = Math.round(num(o.cols, 1, 8, 4)), rows = Math.round(num(o.rows, 1, 8, 2));
  const wall = 2, floor = 1.6, div = 1.2;
  const divH = floor + H * (o.lowDividers ? 0.6 : 1);
  // strips: wall | slot | divider | slot | … | wall, with a kind for each strip
  const strips = function (inner, count) {
    const slot = (inner - (count - 1) * div) / count, edges = [0], kinds = [];
    let x = 0;
    const add = function (w, kind) { x += w; edges.push(Math.round(x * 1000) / 1000); kinds.push(kind); };
    add(wall, "wall");
    for (let k = 0; k < count; k++) { add(slot, "slot"); if (k < count - 1) add(div, "div"); }
    add(wall, "wall");
    return { edges: edges, kinds: kinds, slot: slot };
  };
  const sx = strips(W, cols), sy = strips(D, rows);
  if (sx.slot < 3 || sy.slot < 3) return { tris: [], slotW: sx.slot, slotD: sy.slot };
  const heights = [];
  for (const ky of sy.kinds) for (const kx of sx.kinds) {
    heights.push(kx === "wall" || ky === "wall" ? floor + H : kx === "div" || ky === "div" ? divH : floor);
  }
  let tris = forgeStripField(sx.edges, sy.edges, heights, 0);
  if (o.lid) {
    // the lid: a plate as big as the box, with a ring (the lip) that fits just inside the walls
    const Wt = W + 2 * wall, Dt = D + 2 * wall, clear = 0.3, lip = 1.2, plate = 1.6, lipH = 4;
    const edges = function (total) { return [0, wall + clear, wall + clear + lip, total - wall - clear - lip, total - wall - clear, total]; };
    const lh = [];
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
      const inRing = i >= 1 && i <= 3 && j >= 1 && j <= 3 && (i === 1 || i === 3 || j === 1 || j === 3);
      lh.push(inRing ? plate + lipH : plate);
    }
    tris = tris.concat(forgeStripField(edges(Wt), edges(Dt), lh, Wt + 8));
  }
  return { tris: tris, slotW: sx.slot, slotD: sy.slot };
}

// 🏅 MEDAL MAKER (moved in from App Master Apps): a flat medal with raised words, an edge and a ribbon hole.
// The medal is drawn on a small canvas twice: once for WHERE the medal is (the plate), once for what stands up
// (edge + words). Each square of that drawing becomes a column, with walls built in the same two layers everywhere
// so the mesh is properly sealed.
function forgeMedal(options) {
  const shape = ["circle", "star", "shield", "hex"].includes(options && options.shape) ? options.shape : "circle";
  const size = Math.max(30, Math.min(90, Number(options && options.size) || 50));
  const lines = [String(options.line1 || "").toUpperCase().slice(0, 14), String(options.line2 || "").slice(0, 6), String(options.line3 || "").toUpperCase().slice(0, 16)];
  const ribbon = options.ribbon !== false, rim = options.rim !== false;
  const N = 160, canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const cx = N / 2, cy = N * 0.54, r = N * 0.4;
  const outline = function (rr) {
    ctx.beginPath();
    if (shape === "circle") ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    else if (shape === "hex") { for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } }
    else if (shape === "star") { for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + i * Math.PI / 8, q = i % 2 ? rr * 0.84 : rr; ctx.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } }
    else { ctx.moveTo(cx - rr * 0.85, cy - rr * 0.8); ctx.lineTo(cx + rr * 0.85, cy - rr * 0.8); ctx.quadraticCurveTo(cx + rr * 0.9, cy + rr * 0.35, cx, cy + rr); ctx.quadraticCurveTo(cx - rr * 0.9, cy + rr * 0.35, cx - rr * 0.85, cy - rr * 0.8); }
    ctx.closePath();
  };
  const punch = function () { if (ribbon) { ctx.globalCompositeOperation = "destination-out"; ctx.beginPath(); ctx.arc(cx, cy - r - N * 0.02, N * 0.035, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = "source-over"; } };
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#fff";
  outline(r); ctx.fill();
  if (ribbon) { ctx.beginPath(); ctx.arc(cx, cy - r - N * 0.02, N * 0.075, 0, Math.PI * 2); ctx.fill(); }
  punch();
  const plate = ctx.getImageData(0, 0, N, N).data;
  ctx.clearRect(0, 0, N, N);
  if (rim) { ctx.lineWidth = N * 0.035; outline(r - N * 0.03); ctx.stroke(); }
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const fit = function (text, maxW, big) { let q = big; do { ctx.font = "900 " + q + "px 'Avenir Next', 'Arial Black', sans-serif"; q -= 1; } while (ctx.measureText(text).width > maxW && q > 4); };
  fit(lines[0], r * 1.35, N * 0.085); ctx.fillText(lines[0], cx, cy - r * 0.5);
  fit(lines[1], r * 1.3, N * 0.24); ctx.fillText(lines[1], cx, cy + r * 0.02);
  fit(lines[2], r * 1.3, N * 0.07); ctx.fillText(lines[2], cx, cy + r * 0.52);
  punch();
  const up = ctx.getImageData(0, 0, N, N).data;
  const h = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) if (plate[i * 4 + 3] > 127) h[i] = up[i * 4 + 3] > 127 ? 2 : 1;
  // squares touching only at a corner make a "pinch" slicers dislike: fill one in
  for (let pass = 0; pass < 3; pass++) for (const L of [1, 2]) for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
    if (h[a] >= L && h[d] >= L && h[b] < L && h[c] < L) h[b] = Math.max(h[b], L);
    else if (h[b] >= L && h[c] >= L && h[a] < L && h[d] < L) h[a] = Math.max(h[a], L);
  }
  const cell = size / (N * 0.8), base = 2.4, raise = 1.2;
  const z = function (v) { return v === 2 ? base + raise : v === 1 ? base : 0; };
  const P = function (i, j, zz) { return [(i - N / 2) * cell, (N / 2 - j) * cell, zz]; };
  const at = function (i, j) { return i < 0 || j < 0 || i >= N || j >= N ? 0 : h[j * N + i]; };
  const tris = [];
  const quad = function (a, b, c, d) { tris.push([a, b, c], [a, c, d]); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const v = h[j * N + i]; if (!v) continue;
    const top = z(v);
    quad(P(i, j, top), P(i, j + 1, top), P(i + 1, j + 1, top), P(i + 1, j, top));
    quad(P(i, j, 0), P(i + 1, j, 0), P(i + 1, j + 1, 0), P(i, j + 1, 0));
    const sides = [[i - 1, j, P(i, j, 0), P(i, j + 1, 0)], [i + 1, j, P(i + 1, j + 1, 0), P(i + 1, j, 0)], [i, j - 1, P(i + 1, j, 0), P(i, j, 0)], [i, j + 1, P(i, j + 1, 0), P(i + 1, j + 1, 0)]];   // walls face outward (this grid runs top-down, so the order is mirrored)
    for (const [ni, nj, a, b] of sides) {
      const low = z(at(ni, nj));
      if (low >= top) continue;
      for (const [z0, z1] of [[0, base], [base, base + raise]]) {
        if (z0 < low || z1 > top) continue;
        quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]);
      }
    }
  }
  return tris;
}

// 🏰 DUNGEON TILES: floor squares on the 1-inch (25.4 mm) game grid, with stone walls, doors, corners and
// pillars, that sit side by side to build a 3D dungeon map. Walls sit on the tile's edge (half a wall each side
// would be thicker than the grid lines), so two tiles pushed together look like one room.
// 🌲 TERRAIN FORGE (from App Master Apps) adds outdoor pieces on the same grid: trees, rocks, a hill, a fence and a
// river with a bridge. Every one is shaped to print with no supports (tree tops widen at 45°, rocks are half-domes).
const DUNGEON_TILE_KINDS = ["floor", "wall", "corner", "door", "corridor", "pillar", "stairs", "tree", "rocks", "hill", "fence", "bridge"];
function forgeDungeonTile(options) {
  const kind = DUNGEON_TILE_KINDS.includes(options && options.kind) ? options.kind : "floor";
  const n = Math.max(1, Math.min(4, Math.round(Number(options && options.squares) || 2)));
  const sq = 25.4, W = n * sq, half = W / 2;
  const base = 3, wallT = 5, wallH = Math.max(12, Math.min(40, Number(options && options.height) || 22));
  const box = function (x, y, z, x0, x1, y0, y1, z0, z1) { return Math.max(x0 - x, x - x1, y0 - y, y - y1, z0 - z, z - z1); };
  const field = function (x, y, z) {
    // the floor, with the grid carved in so minis line up, and a little stone pattern
    let d = box(x, y, z, -half, half, -half, half, 0, base);
    const gx = Math.abs(((x + half) % sq + sq) % sq - sq / 2) - (sq / 2 - 0.5);
    const gy = Math.abs(((y + half) % sq + sq) % sq - sq / 2) - (sq / 2 - 0.5);
    const groove = Math.max(Math.max(gx, gy), base - 0.6 - z);           // 1 mm grid lines, 0.6 mm deep
    if (Math.abs(x) < half - 0.5 && Math.abs(y) < half - 0.5) d = Math.max(d, -groove);
    const walls = [];
    const back = function () { walls.push([-half, half, half - wallT, half]); };
    const left = function () { walls.push([-half, -half + wallT, -half, half]); };
    const right = function () { walls.push([half - wallT, half, -half, half]); };
    if (kind === "wall" || kind === "corner" || kind === "door") back();
    if (kind === "bridge") {
      // a river runs across the tile (left to right) so river tiles join up; it is cut down to 1.2 mm, with ripples
      const rw = W * 0.36, ripple = 0.35 * Math.sin(x * 0.9 + y * 0.4);
      d = Math.max(d, -Math.max(Math.abs(y) - rw / 2, 1.2 + ripple - z));
      // an arched plank bridge across it (front to back), solid down to the ground on both banks, with low rails
      const dw = Math.min(W * 0.5, 16), lift = Math.min(6, wallH * 0.3);
      const upper = base + 1.5 + lift * Math.cos(Math.PI * y / W), lower = Math.abs(y) > rw / 2 ? 0 : upper - 2.4;
      const plank = Math.abs(((y % 3) + 3) % 3 - 1.5) < 0.25 ? 0.4 : 0;    // little gaps between the planks
      d = Math.min(d, Math.max(Math.abs(x) - dw / 2, z - (upper - plank), lower - z, Math.abs(y) - half));
      d = Math.min(d, Math.max(Math.abs(Math.abs(x) - dw / 2 + 0.8) - 0.8, z - (upper + 4), lower - z, Math.abs(y) - (half - 1)));
    }
    if (kind === "fence") {
      // a wooden fence along the back edge: posts every 8 mm and two rails
      const fh = Math.max(10, wallH * 0.6), py = half - 2.5;
      const post = Math.max(Math.abs(((x + half - 4) % 8 + 8) % 8 - 4) - 1.2, Math.abs(x) - (half - 2), Math.abs(y - py) - 1.2, -z, z - (base + fh));
      const rail = function (zc) { return Math.max(Math.abs(x) - (half - 2), Math.abs(y - py) - 0.8, Math.abs(z - zc) - 1.2); };
      d = Math.min(d, post, rail(base + fh * 0.4), rail(base + fh * 0.8));
    }
    if (kind === "hill") {
      // a gentle mound (minis can still stand on it), at most a third of the wall height
      const R = half - 1.5, r = Math.hypot(x, y) / R, h = Math.max(6, wallH * 0.35) * n * 0.6;
      if (r < 1) d = Math.min(d, Math.max((z - (base + h * (1 - r * r) * (1 - r * r))) * 0.7, -z));
    }
    // trees and rocks go in the middle of every grid square
    if (kind === "tree" || kind === "rocks") {
      const cx = Math.floor((x + half) / sq), cy = Math.floor((y + half) / sq);
      for (let i = Math.max(0, cx - 1); i <= Math.min(n - 1, cx + 1); i++) for (let j = Math.max(0, cy - 1); j <= Math.min(n - 1, cy + 1); j++) {
        const mx = -half + sq * (i + 0.5), my = -half + sq * (j + 0.5), dx = x - mx, dy = y - my, rad = Math.hypot(dx, dy);
        if (kind === "tree") {
          // a pine: trunk, then two leafy layers that widen at 45° (no supports needed) and close to a point
          const th = wallH * 0.35, r = sq * 0.38;
          d = Math.min(d, Math.max(rad - 2.4, -z, z - (base + th + 1)));
          for (const [z0, rr, hh] of [[base + th, r, wallH * 0.85], [base + th + wallH * 0.5, r * 0.75, wallH * 0.7]]) {
            const grow = (z - z0) - rad, shrink = (z0 + hh - z) * rr / hh - rad;   // positive inside
            d = Math.min(d, -Math.min(grow, shrink) * 0.7);
          }
        } else {
          // three lumpy half-domes
          const seed = i * 7 + j * 13;
          for (let k = 0; k < 3; k++) {
            const a = seed + k * 2.1, ox = Math.cos(a) * sq * 0.17, oy = Math.sin(a) * sq * 0.17, rr = sq * (0.22 - k * 0.04);
            const bump = 0.5 * Math.sin(x * 1.3 + k) * Math.sin(y * 1.1) * Math.sin(z * 1.7);
            d = Math.min(d, Math.max((Math.hypot(dx - ox, dy - oy, (z - base) / 0.75) - rr) * 0.75 + bump, -z));
          }
        }
      }
    }
    if (kind === "corner") left();
    if (kind === "corridor") { left(); right(); }
    for (const w of walls) {
      let wall = box(x, y, z, w[0], w[1], w[2], w[3], 0, base + wallH);
      // brick lines on the inside face: a shallow groove every 6 mm up, and staggered joints
      const course = Math.floor((z - base) / 6);
      const along = (w[1] - w[0] > w[3] - w[2]) ? x : y;
      const rowGroove = (3 - Math.abs(((z - base) % 6 + 6) % 6 - 3)) - 0.4;                       // near each 6 mm line
      const joint = (6 - Math.abs((((along + (course % 2) * 6) % 12) + 12) % 12 - 6)) - 0.4;        // near each 12 mm joint
      const face = (w[1] - w[0] > w[3] - w[2]) ? (y - w[2]) : (w[0] === -half ? w[1] - x : x - w[0]);   // how far into the wall from the room side
      if (z > base + 1 && z < base + wallH - 1) wall = Math.max(wall, -Math.max(Math.min(rowGroove, joint), face - 0.5));
      d = Math.min(d, wall);
    }
    if (kind === "door") {
      // a doorway in the middle of the back wall (one square wide, an arch on top) with a wooden door left open
      const dw = Math.min(sq * 0.8, W - 6), dh = Math.min(wallH - 3, 18);
      const ax = Math.abs(x), az = z - base;
      const opening = Math.max(Math.min(Math.max(ax - dw / 2, az - (dh - dw / 2)), Math.hypot(ax, Math.max(0, az - (dh - dw / 2))) - dw / 2), -az + 0.01);
      d = Math.max(d, -Math.max(opening, -(y - (half - wallT - 1)), y - half - 1));
      const door = box(x, y, z, dw / 2 - 1.5, dw / 2, half - wallT - dw * 0.7, half - wallT, base, base + dh - dw / 2);   // swung open
      d = Math.min(d, door);
    }
    if (kind === "pillar") d = Math.min(d, Math.max(Math.hypot(x, y) - Math.min(7, sq * 0.28), -z, z - base - wallH));
    if (kind === "stairs") {
      // steps going up toward the back, filling the middle of the tile
      const steps = 5, run = (W - 8) / steps;
      for (let k = 0; k < steps; k++) {
        const y0 = -half + 4 + k * run;
        d = Math.min(d, box(x, y, z, -half + 4, half - 4, y0, half - 4, 0, base + (k + 1) * (wallH * 0.7 / steps)));
      }
    }
    return d;
  };
  const top = base + wallH * (kind === "tree" ? 1.6 : 1) + 1;
  const cell = Math.max(0.42, W / 200);   // enough for the brick lines, without a huge file
  const origin = [-half - 1, -half - 1, -cell * 2];
  const nx = Math.ceil((W + 2) / cell) + 1, nz = Math.ceil((top + cell * 3) / cell) + 1;
  const values = new Float32Array(nx * nx * nz);
  for (let k = 0; k < nz; k++) {
    const z = origin[2] + k * cell;
    for (let j = 0; j < nx; j++) {
      const y = origin[1] + j * cell;
      let row = (k * nx + j) * nx;
      for (let i = 0; i < nx; i++) values[row++] = field(origin[0] + i * cell, y, z);
    }
  }
  return forgeDropSpecks(forgeSurfaceNets(values, nx, nx, nz, origin, cell));
}

// 🧱 BLOCK BUILDER (from App Master Apps): toy-brick blocks stacked on a grid, printed as one model.
// grid[(k * ny + j) * nx + i] is a color (or "") for the block at column i, row j (0 = front), layer k (0 = bottom).
// Each block is 8 mm square and 9.6 mm tall (the usual toy-brick size); a round stud sits on every block with
// nothing on top. Built as a distance field (inside < 0) over the nearby blocks only, then turned into triangles.
function forgeBlocks(grid, nx, ny, nz, options) {
  const P = 8, H = 9.6, studR = 2.4, studH = options && options.studs === false ? 0 : 1.7;
  const filled = function (i, j, k) { return i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && !!grid[(k * ny + j) * nx + i]; };
  // the lowest layer with a block in it sits on the table
  let lowK = -1;
  for (let n = 0; n < grid.length; n++) if (grid[n]) { lowK = Math.floor(n / (nx * ny)); break; }
  if (lowK < 0) return [];
  const W = nx * P, D = ny * P, T = (nz - lowK) * H + studH;
  const field = function (x, y, z) {
    x += W / 2; y += D / 2; z += lowK * H;     // centered on the table
    const ci = Math.floor(x / P), cj = Math.floor(y / P), ck = Math.floor(z / H);
    let d = 3;
    for (let k = ck - 1; k <= ck + 1; k++) for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      if (!filled(i, j, k)) continue;
      const bx = Math.max(i * P - x, x - (i + 1) * P), by = Math.max(j * P - y, y - (j + 1) * P), bz = Math.max(k * H - z, z - (k + 1) * H);
      d = Math.min(d, Math.max(bx, by, bz));
      if (studH && !filled(i, j, k + 1)) {
        const stud = Math.max(Math.hypot(x - (i + 0.5) * P, y - (j + 0.5) * P) - studR, (k + 1) * H - 0.5 - z, z - ((k + 1) * H + studH));
        d = Math.min(d, stud);
      }
    }
    return d;
  };
  const cell = Math.max(0.4, Math.max(W, D, T) / 150);
  const origin = [-W / 2 - cell * 2, -D / 2 - cell * 2, -cell * 2];
  const cx = Math.ceil((W + cell * 4) / cell) + 1, cy = Math.ceil((D + cell * 4) / cell) + 1, cz = Math.ceil((T + cell * 4) / cell) + 1;
  const values = new Float32Array(cx * cy * cz);
  let n = 0;
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) values[n++] = field(origin[0] + i * cell, origin[1] + j * cell, origin[2] + k * cell);
  return forgeDropSpecks(forgeSurfaceNets(values, cx, cy, cz, origin, cell));
}
// The parts list for building it with real toy bricks: in every layer, runs of the same color along a row are
// cut into 1×4, 1×3, 1×2 and 1×1 bricks (a simple, honest count, not the fewest possible bricks).
function forgeBlockParts(grid, nx, ny, nz) {
  const parts = {};
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
    let i = 0;
    while (i < nx) {
      const c = grid[(k * ny + j) * nx + i];
      if (!c) { i++; continue; }
      let run = 1;
      while (i + run < nx && grid[(k * ny + j) * nx + i + run] === c) run++;
      i += run;
      for (const len of [4, 3, 2, 1]) while (run >= len) { run -= len; const key = c + "|" + len; parts[key] = (parts[key] || 0) + 1; }
    }
  }
  return parts;
}

// 🧩 PUZZLE MAKER: a flat jigsaw puzzle with real interlocking tabs, printed already cut apart.
// The front photo (dark parts raised) or a word is pressed into the top. Each piece is "its grid square,
// plus its own tabs, minus the tabs of its neighbours"; every piece is shrunk a little so there is a gap to pull them apart.
function forgePuzzle(img, options) {
  const size = Math.max(50, Math.min(200, Number(options && options.size) || 100));
  const want = [4, 6, 9, 12, 16, 20, 24].includes(Number(options && options.pieces)) ? Number(options.pieces) : 12;
  const iw = img ? (img.naturalWidth || img.width) : 4, ih = img ? (img.naturalHeight || img.height) : 3;
  const W = iw >= ih ? size : size * iw / ih, H = iw >= ih ? size * ih / iw : size;
  // pick columns × rows close to square pieces
  let cols = 2, rows = 2, best = Infinity;
  for (let c = 2; c <= 6; c++) for (let r = 2; r <= 6; r++) {
    if (c * r !== want && !(want === 6 && c * r === 6)) continue;
    const shape = Math.abs(Math.log((W / c) / (H / r)));
    if (shape < best) { best = shape; cols = c; rows = r; }
  }
  if (best === Infinity) { cols = Math.max(2, Math.round(Math.sqrt(want * W / H))); rows = Math.max(2, Math.round(want / cols)); }
  const cw = W / cols, ch = H / rows, s = Math.min(cw, ch);
  const cell = Math.max(0.42, size / 230);   // coarse enough for a small file...
  const gap = Math.max(0.6, cell * 1.5), base = 2.4, raise = 1.0;   // ...with a gap wide enough to stay open (looser on big puzzles)
  // which way each tab points (a fixed pattern, so the same puzzle comes out every time)
  let seed = 7;
  const flip = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 < 0.5 ? 1 : -1; };
  const tabX = [], tabY = [];   // tabX[i][j]: the edge right of piece (i,j); tabY[i][j]: the edge above it
  for (let i = 0; i < cols; i++) { tabX.push([]); tabY.push([]); for (let j = 0; j < rows; j++) { tabX[i].push(flip()); tabY[i].push(flip()); } }
  const r = 0.17 * s, reach = 0.2 * s, neck = 0.085 * s;
  const left = -W / 2, bottom = -H / 2;
  // a tab sticking out of an edge: centre point (cx, cy), pointing along (dx, dy)
  const tab = function (x, y, cx, cy, dx, dy) {
    const px = x - (cx + dx * reach), py = y - (cy + dy * reach);
    const knob = Math.sqrt(px * px + py * py) - r;
    // the neck: a short bar from the edge to the knob
    const along = (x - cx) * dx + (y - cy) * dy, side = Math.abs((x - cx) * dy - (y - cy) * dx);
    const bar = Math.max(-along - neck, along - reach, side - neck);   // starts a little inside the piece, so the tab stays joined on
    return Math.min(knob, bar);
  };
  const piece = function (i, j, x, y) {
    const x0 = left + i * cw, x1 = x0 + cw, y0 = bottom + j * ch, y1 = y0 + ch;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    let d = Math.max(x0 - x, x - x1, y0 - y, y - y1);
    const own = [], theirs = [];
    // tabX > 0: the tab belongs to the left piece and sticks out to the right (+x); < 0: the right piece's tab sticks out left.
    // A neighbour's tab points INTO this piece, so it is cut away here.
    if (i < cols - 1) { if (tabX[i][j] > 0) own.push([x1, my, 1, 0]); else theirs.push([x1, my, -1, 0]); }
    if (i > 0) { if (tabX[i - 1][j] < 0) own.push([x0, my, -1, 0]); else theirs.push([x0, my, 1, 0]); }
    if (j < rows - 1) { if (tabY[i][j] > 0) own.push([mx, y1, 0, 1]); else theirs.push([mx, y1, 0, -1]); }
    if (j > 0) { if (tabY[i][j - 1] < 0) own.push([mx, y0, 0, -1]); else theirs.push([mx, y0, 0, 1]); }
    for (const t of own) d = Math.min(d, tab(x, y, t[0], t[1], t[2], t[3]));
    for (const t of theirs) d = Math.max(d, -tab(x, y, t[0], t[1], t[2], t[3]));
    return d;
  };
  // what is pressed into the top: the photo (dark = raised) or a word
  let height = function () { return 0; };
  if (img) {
    const nx = Math.max(8, Math.round(W / 0.4)), ny = Math.max(8, Math.round(H / 0.4));
    const canvas = document.createElement("canvas");
    canvas.width = nx; canvas.height = ny;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, nx, ny);
    const px = ctx.getImageData(0, 0, nx, ny).data;
    const gray = new Float32Array(nx * ny);
    let lo = 1, hi = 0;
    for (let k = 0; k < nx * ny; k++) { gray[k] = (0.3 * px[k * 4] + 0.59 * px[k * 4 + 1] + 0.11 * px[k * 4 + 2]) / 255; lo = Math.min(lo, gray[k]); hi = Math.max(hi, gray[k]); }
    height = function (x, y) {
      const u = Math.min(Math.max(Math.round((x - left) / W * nx - 0.5), 0), nx - 1), v = Math.min(Math.max(Math.round((1 - (y - bottom) / H) * ny - 0.5), 0), ny - 1);
      return (1 - (gray[v * nx + u] - lo) / Math.max(hi - lo, 0.01)) * raise;
    };
  } else {
    const text = String((options && options.text) || "PUZZLE").trim().slice(0, 12) || "PUZZLE";
    const grid = forgeTextGrid(text), b = grid.box;
    const tw = b.x1 - b.x0 + 1, th = b.y1 - b.y0 + 1;
    const mm = Math.min(W * 0.85 / tw, H * 0.6 / th);
    const midU = (b.x0 + b.x1 + 1) / 2, midV = (b.y0 + b.y1 + 1) / 2;
    height = function (x, y) {
      const u = midU + x / mm, v = midV - y / mm;
      if (u < 0 || v < 0 || u > grid.w - 1 || v > grid.h - 1) return 0;
      return forgeSample(grid.edgeDist, grid.w, grid.h, u, v) < 0 ? raise : 0;
    };
  }
  const field = function (x, y, z) {
    const i = Math.min(Math.max(Math.floor((x - left) / cw), 0), cols - 1), j = Math.min(Math.max(Math.floor((y - bottom) / ch), 0), rows - 1);
    let flat = Infinity;
    for (const [di, dj] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
      flat = Math.min(flat, piece(a, b, x, y) + gap / 2);
    }
    return Math.max(flat, -z, z - base - height(x, y));
  };
  const origin = [left - 1, bottom - 1, -cell * 2];
  const nx = Math.ceil((W + 2) / cell) + 1, ny = Math.ceil((H + 2) / cell) + 1, nz = Math.ceil((base + raise + cell * 4) / cell) + 1;
  const values = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) {
    const z = origin[2] + k * cell;
    for (let j = 0; j < ny; j++) {
      const y = origin[1] + j * cell;
      let row = (k * ny + j) * nx;
      for (let i = 0; i < nx; i++) values[row++] = field(origin[0] + i * cell, y, z);
    }
  }
  const tris = forgeSurfaceNets(values, nx, ny, nz, origin, cell);
  tris.pieces = cols * rows;
  return tris;
}

// 🎲 DICE MAKER: real game dice (d4, d6, d8, d10, d12, d20) with the numbers carved into the faces.
// A die is the inside of a set of flat faces (each face is a plane: "how far am I past it?"),
// turned so one face lies flat on the printer bed. Opposite faces add up to sides + 1, like real dice.
function forgeDiceFaces(sides) {
  const phi = (1 + Math.sqrt(5)) / 2;
  const list = [];
  const add = function (x, y, z) { const l = Math.hypot(x, y, z); list.push([x / l, y / l, z / l]); };
  if (sides === 4) { add(1, 1, 1); add(1, -1, -1); add(-1, 1, -1); add(-1, -1, 1); }
  else if (sides === 6) { add(0, 0, 1); add(0, 0, -1); add(1, 0, 0); add(-1, 0, 0); add(0, 1, 0); add(0, -1, 0); }
  else if (sides === 8) { for (const x of [1, -1]) for (const y of [1, -1]) { add(x, y, 1); add(-x, -y, -1); } }
  else if (sides === 10) {
    for (let k = 0; k < 5; k++) {
      const a = k * Math.PI * 2 / 5, b = a + Math.PI / 5;
      add(Math.cos(a), Math.sin(a), 0.62); add(-Math.cos(a), -Math.sin(a), -0.62);   // opposite pairs (b-side faces come from the minus copies)
    }
  }
  else if (sides === 12) { for (const a of [1, -1]) for (const b of [1, -1]) { add(0, a, b * phi); add(0, -a, -b * phi); add(a, b * phi, 0); add(-a, -b * phi, 0); add(b * phi, 0, a); add(-b * phi, 0, -a); } }
  else if (sides === 20) {
    for (const a of [1, -1]) for (const b of [1, -1]) {
      add(0, a / phi, b * phi); add(0, -a / phi, -b * phi); add(a / phi, b * phi, 0); add(-a / phi, -b * phi, 0); add(b * phi, 0, a / phi); add(-b * phi, 0, -a / phi);
    }
    for (const a of [1, -1]) for (const b of [1, -1]) { add(1, a, b); add(-1, -a, -b); }
  }
  // the 12- and 20-sided lists above add some faces twice: keep each direction once (pairs stay together)
  const unique = [];
  for (const n of list) if (!unique.some(function (m) { return Math.abs(m[0] - n[0]) + Math.abs(m[1] - n[1]) + Math.abs(m[2] - n[2]) < 1e-6; })) unique.push(n);
  return unique;
}
function forgeDie(options) {
  const sides = [4, 6, 8, 10, 12, 20].includes(Number(options && options.sides)) ? Number(options.sides) : 20;
  const size = Math.max(12, Math.min(40, Number(options && options.size) || 20));
  let faces = forgeDiceFaces(sides);
  // turn the die so face 0 points straight down (it lies flat on the bed)
  const down = [0, 0, -1], a = faces[0];
  const dot = a[0] * down[0] + a[1] * down[1] + a[2] * down[2];
  const turn = function (v) {
    if (dot < -0.9999) return [v[0], -v[1], -v[2]];                        // already pointing up: flip it over
    const k = [a[1] * down[2] - a[2] * down[1], a[2] * down[0] - a[0] * down[2], a[0] * down[1] - a[1] * down[0]];
    const kv = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
    const kkv = [k[1] * kv[2] - k[2] * kv[1], k[2] * kv[0] - k[0] * kv[2], k[0] * kv[1] - k[1] * kv[0]];
    const f = 1 / (1 + dot);
    return [v[0] + kv[0] + kkv[0] * f, v[1] + kv[1] + kkv[1] * f, v[2] + kv[2] + kkv[2] * f];
  };
  faces = faces.map(turn);
  const r = size / 2 * ({ 4: 0.55, 6: 1, 8: 0.85, 10: 0.8, 12: 0.9, 20: 0.92 })[sides];   // distance from the middle to each face
  const reach = r * ({ 4: 3.05, 6: 1.75, 8: 1.75, 10: 2.1, 12: 1.3, 20: 1.3 })[sides];   // to the farthest corner
  const textH = size * ({ 4: 0.17, 6: 0.42, 8: 0.3, 10: 0.26, 12: 0.24, 20: 0.16 })[sides];
  const depth = Math.max(0.5, size * 0.03);
  // which number goes on which face: opposite faces add up to sides + 1 (a d10 uses 0-9)
  const numbers = new Array(faces.length).fill(0);
  let next = 1;
  for (let i = 0; i < faces.length; i++) {
    if (numbers[i]) continue;
    const j = faces.findIndex(function (m, jj) { return jj !== i && !numbers[jj] && Math.abs(m[0] + faces[i][0]) + Math.abs(m[1] + faces[i][1]) + Math.abs(m[2] + faces[i][2]) < 1e-6; });
    numbers[i] = next;
    if (j >= 0) numbers[j] = sides + 1 - next;
    next++;
  }
  // 🎲 Dice Lab: your own word or symbol for any number (an empty one leaves that face blank)
  const own = Array.isArray(options && options.faceText) ? options.faceText : null;
  const label = function (n) {
    if (own && typeof own[n - 1] === "string") return own[n - 1].trim().slice(0, 4);
    const t = sides === 10 ? String(n % 10) : String(n); return t === "6" || t === "9" ? t + "." : t;
  };
  const glyphCache = {};
  const glyph = function (text) {
    if (!glyphCache[text]) {
      const grid = forgeTextGrid(text), b = grid.box;
      const tw = b.x1 - b.x0 + 1, th = b.y1 - b.y0 + 1;
      glyphCache[text] = { grid: grid, mm: Math.min(textH / th, textH * 1.3 / tw), midU: (b.x0 + b.x1 + 1) / 2, midV: (b.y0 + b.y1 + 1) / 2 };
    }
    return glyphCache[text];
  };
  // each face gets its labels: a centre, an "up" direction on the face, and the text.
  // A d4 is special: each face shows the three numbers of the corners around it, each pointing at its corner,
  // so the number at the TOP corner is your roll (the same on all three faces you can see).
  const labels = faces.map(function (n, i) {
    const centre = [n[0] * r, n[1] * r, n[2] * r];
    const flatUp = function (want) {
      const d = want[0] * n[0] + want[1] * n[1] + want[2] * n[2];
      const u = [want[0] - d * n[0], want[1] - d * n[1], want[2] - d * n[2]];
      const l = Math.hypot(u[0], u[1], u[2]);
      return l < 1e-6 ? null : [u[0] / l, u[1] / l, u[2] / l];
    };
    if (sides === 4) {
      const out = [];
      faces.forEach(function (m, j) {
        if (j === i) return;
        const corner = [-m[0] * r * 3, -m[1] * r * 3, -m[2] * r * 3];   // the corner across from face j
        const up = flatUp([corner[0] - centre[0], corner[1] - centre[1], corner[2] - centre[2]]);
        const at = [centre[0] + up[0] * r * 0.95, centre[1] + up[1] * r * 0.95, centre[2] + up[2] * r * 0.95];
        out.push({ at: at, up: up, text: label(numbers[j]) });
      });
      return out;
    }
    const up = flatUp([0, 0, 1]) || flatUp([0, 1, 0]);
    return [{ at: centre, up: up, text: label(numbers[i]) }];
  }).map(function (list) { return list.filter(function (lab) { return lab.text; }); });
  // remembered for the 🎲 Roll it! button: which way each face points, and what it says
  forgeDie.info = { sides: sides, faces: faces, numbers: numbers, text: numbers.map(label), up: labels.map(function (l) { return l[0] ? l[0].up : null; }) };
  const field = function (x, y, z) {
    let worst = -Infinity, near = 0;
    for (let i = 0; i < faces.length; i++) {
      const n = faces[i], d = x * n[0] + y * n[1] + z * n[2] - r;
      if (d > worst) { worst = d; near = i; }
    }
    if (worst < -depth - 0.5) return worst;          // deep inside: no number reaches here
    const n = faces[near];
    let carve = Infinity;
    for (const lab of labels[near]) {
      const right = [lab.up[1] * n[2] - lab.up[2] * n[1], lab.up[2] * n[0] - lab.up[0] * n[2], lab.up[0] * n[1] - lab.up[1] * n[0]];
      const px = x - lab.at[0], py = y - lab.at[1], pz = z - lab.at[2];
      const along = px * right[0] + py * right[1] + pz * right[2], upward = px * lab.up[0] + py * lab.up[1] + pz * lab.up[2];
      const g = glyph(lab.text);
      const u = g.midU + along / g.mm, v = g.midV - upward / g.mm;
      const outU = Math.max(0, -u, u - (g.grid.w - 1)), outV = Math.max(0, -v, v - (g.grid.h - 1));
      carve = Math.min(carve, (forgeSample(g.grid.edgeDist, g.grid.w, g.grid.h, u, v) + Math.sqrt(outU * outU + outV * outV)) * g.mm);
    }
    const cut = Math.max(carve, -depth - worst);    // inside the letters, and no deeper than the carving depth
    return Math.max(worst, -cut);
  };
  const cell = Math.max(0.22, size / 90);   // sharp enough for the numbers, without a huge file
  const origin = [-reach - 1, -reach - 1, -cell * 2];
  const n = Math.ceil((reach * 2 + 2) / cell) + 1, nz = Math.ceil((r + reach + cell * 4) / cell) + 1;
  const values = new Float32Array(n * n * nz);
  for (let k = 0; k < nz; k++) {
    const z = origin[2] + k * cell;
    for (let j = 0; j < n; j++) {
      const y = origin[1] + j * cell;
      let row = (k * n + j) * n;
      for (let i = 0; i < n; i++) values[row++] = field(origin[0] + i * cell, y, z - r);   // z - r: the bottom face sits on z = 0
    }
  }
  return forgeDropSpecks(forgeSurfaceNets(values, n, n, nz, origin, cell));
}

// 🔖 STAMP MAKER: a word becomes a rubber-stamp shape. The letters are MIRRORED so they print the
// right way round on paper. It prints standing on its knob: knob → a 45° flare (no supports) → plate → raised letters on top.
function forgeStamp(words, options) {
  const text = String(words || "HI").trim().slice(0, 10) || "HI";
  const want = Math.max(25, Math.min(80, Number(options && options.size) || 45));   // plate width
  const grid = forgeTextGrid(text);
  const b = grid.box;
  const tw = b.x1 - b.x0 + 1, th = b.y1 - b.y0 + 1;
  const mm = (want - 6) / tw;
  const halfW = want / 2, halfH = Math.max(th * mm / 2 + 3, 10);
  const knobR = Math.max(6, Math.min(halfW, halfH) - 3), knobH = 10;
  const flareTop = knobH + Math.max(halfW, halfH) - knobR;   // grows 1 mm out for each 1 mm up (45°)
  const plateTop = flareTop + 3, raise = 1.6;
  const midU = (b.x0 + b.x1 + 1) / 2, midV = (b.y0 + b.y1 + 1) / 2;
  const letters = function (x, y) {
    const u = midU - x / mm, v = midV - y / mm;   // minus x: mirrored
    const outU = Math.max(0, -u, u - (grid.w - 1)), outV = Math.max(0, -v, v - (grid.h - 1));
    return (forgeSample(grid.edgeDist, grid.w, grid.h, u, v) + Math.sqrt(outU * outU + outV * outV)) * mm;
  };
  const rect = function (x, y) { return Math.max(Math.abs(x) - halfW, Math.abs(y) - halfH); };
  const field = function (x, y, z) {
    const rr = Math.sqrt(x * x + y * y);
    const knob = Math.max(rr - knobR, -z, z - knobH - 0.5);
    const flare = Math.max((rr - knobR - (z - knobH)) * 0.7071, rect(x, y), knobH - z, z - plateTop);   // the cone, cut to the plate's outline
    const plate = Math.max(rect(x, y), flareTop - z, z - plateTop);
    const raised = Math.max(letters(x, y), rect(x, y) + 1, plateTop - 0.5 - z, z - plateTop - raise);
    return Math.min(knob, flare, plate, raised);
  };
  const cell = Math.max(0.35, want / 130);   // sharp enough for the letters, without a huge file
  const origin = [-halfW - 1, -halfH - 1, -cell * 2];
  const nx = Math.ceil((halfW * 2 + 2) / cell) + 1, ny = Math.ceil((halfH * 2 + 2) / cell) + 1, nz = Math.ceil((plateTop + raise + cell * 4) / cell) + 1;
  const values = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) {
    const z = origin[2] + k * cell;
    for (let j = 0; j < ny; j++) {
      const y = origin[1] + j * cell;
      let row = (k * ny + j) * nx;
      for (let i = 0; i < nx; i++) values[row++] = field(origin[0] + i * cell, y, z);
    }
  }
  return forgeDropSpecks(forgeSurfaceNets(values, nx, ny, nz, origin, cell));
}

// 🎯 INITIATIVE CLIP: a numbered tab that slides over the top edge of a GM screen.
// It prints lying on its side (the U-shaped profile is drawn in x/y and stretched up along z),
// so the hook and the raised numbers need no supports. The number is on both sides:
// the players read the front, the GM reads the back (mirrored, so it reads the right way round).
function forgeInitClip(words, options) {
  const W = Math.max(16, Math.min(40, Number(options && options.size) || 22));   // how wide the clip is (print height)
  const gap = Math.max(1, Math.min(8, Number(options && options.gap) || 2.5));   // the screen's thickness + a little room
  const t = 2, raise = 0.8, L = 10, H = Math.round(W * 0.9);
  const top = L + t + H;
  const text = String(words || "1").trim().slice(0, 4) || "1";
  const grid = forgeTextGrid(text);
  const b = grid.box;
  const tw = b.x1 - b.x0 + 1, th = b.y1 - b.y0 + 1;
  const mm = Math.min((W - 3) * 0.92 / tw, (H - 3) * 0.85 / th);
  const midU = (b.x0 + b.x1 + 1) / 2, midV = (b.y0 + b.y1 + 1) / 2;
  const cy = L + t + H / 2;
  const letters = function (across, y) {
    const u = midU + across / mm, v = midV - (y - cy) / mm;
    const outU = Math.max(0, -u, u - (grid.w - 1)), outV = Math.max(0, -v, v - (grid.h - 1));
    return (forgeSample(grid.edgeDist, grid.w, grid.h, u, v) + Math.sqrt(outU * outU + outV * outV)) * mm;
  };
  const box2 = function (x, y, x0, x1, y0, y1) { return Math.max(x0 - x, x - x1, y0 - y, y - y1); };
  const field = function (x, y, z) {
    const slab = Math.max(-z, z - W);
    const front = box2(x, y, 0, t, 0, top);                          // the tall front plate
    const back = box2(x, y, t + gap, 2 * t + gap, 0, L + t);         // the leg behind the screen
    const bridge = box2(x, y, 0, 2 * t + gap, L, L + t);             // the top of the U
    const frontText = Math.max(letters(z - W / 2, y), -raise - x, x);
    const backText = Math.max(letters(W / 2 - z, y), t - x, x - t - raise, L + t - y);
    return Math.max(slab, Math.min(front, back, bridge, frontText, backText));
  };
  const cell = 0.3;   // sharp enough for the numbers, without a huge file
  const origin = [-raise - 1, -1, -cell * 2];
  const nx = Math.ceil((2 * t + gap + raise + 2) / cell) + 1, ny = Math.ceil((top + 2) / cell) + 1, nz = Math.ceil((W + cell * 4) / cell) + 1;
  const values = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) {
    const z = origin[2] + k * cell;
    for (let j = 0; j < ny; j++) {
      const y = origin[1] + j * cell;
      let row = (k * ny + j) * nx;
      for (let i = 0; i < nx; i++) values[row++] = field(origin[0] + i * cell, y, z);
    }
  }
  return forgeDropSpecks(forgeSurfaceNets(values, nx, ny, nz, origin, cell));
}

function forgePlaque(img, options) {
  const size = Math.max(30, Math.min(250, Number(options.size) || 100));
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const W = iw >= ih ? size : size * iw / ih, H = iw >= ih ? size * ih / iw : size;
  const step = Math.max(0.3, size / 330);          // about 0.3 mm between points
  const nx = Math.round(W / step), nz = Math.round(H / step);
  const canvas = document.createElement("canvas");
  canvas.width = nx; canvas.height = nz;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, nx, nz);
  const px = ctx.getImageData(0, 0, nx, nz).data;
  const gray = new Float32Array(nx * nz);
  let lo = 1, hi = 0;
  for (let i = 0; i < nx * nz; i++) {
    gray[i] = (0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2]) / 255;
    lo = Math.min(lo, gray[i]); hi = Math.max(hi, gray[i]);
  }
  const thin = Number(options.thin) || 0.8, thick = Number(options.thick) || 3;
  const frameW = options.frame === false ? 0 : Math.max(2.5, size * 0.03);
  const thickness = function (i, j) {
    const x = i * W / nx, z = j * H / nz;
    if (frameW && (x < frameW || x > W - frameW || z < frameW || z > H - frameW)) return thick + 0.6;
    const ci = Math.min(Math.max(Math.round(i - 0.5), 0), nx - 1), cj = Math.min(Math.max(Math.round(nz - 1 - j + 0.5), 0), nz - 1);
    const g = (gray[cj * nx + ci] - lo) / Math.max(hi - lo, 0.01);   // stretch the contrast
    return thin + (1 - g) * (thick - thin);                          // dark = thick = blocks light
  };
  const foot = 4;   // the plaque stands on a little block
  const front = [], back = [];
  for (let i = 0; i <= nx; i++) {
    front.push([]); back.push([]);
    for (let j = 0; j <= nz; j++) {
      const x = i * W / nx - W / 2, z = j * H / nz + foot;
      front[i].push([x, -thickness(i, j), z]);
      back[i].push([x, 0, z]);
    }
  }
  const tris = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = front[i][j], b = front[i + 1][j], c = front[i + 1][j + 1], d = front[i][j + 1];
    tris.push([a, b, c], [a, c, d]);                       // the picture side (faces the viewer)
    const e = back[i][j], f = back[i + 1][j], g = back[i + 1][j + 1], h = back[i][j + 1];
    tris.push([e, g, f], [e, h, g]);                       // the flat back
  }
  for (let i = 0; i < nx; i++) {
    let a = front[i][0], b = front[i + 1][0], c = back[i + 1][0], d = back[i][0];
    tris.push([a, c, b], [a, d, c]);                       // bottom edge
    a = front[i][nz]; b = front[i + 1][nz]; c = back[i + 1][nz]; d = back[i][nz];
    tris.push([a, b, c], [a, c, d]);                       // top edge
  }
  for (let j = 0; j < nz; j++) {
    let a = front[0][j], b = front[0][j + 1], c = back[0][j + 1], d = back[0][j];
    tris.push([a, b, c], [a, c, d]);                       // left edge
    a = front[nx][j]; b = front[nx][j + 1]; c = back[nx][j + 1]; d = back[nx][j];
    tris.push([a, c, b], [a, d, c]);                       // right edge
  }
  // The foot: a block under the plaque, sticking out front and back so it stands
  const fx = W / 2 + 2, fy0 = -thick - 10, fy1 = 10;
  const box = function (x0, y0, z0, x1, y1, z1) {
    const p = function (x, y, z) { return [x, y, z]; };
    const v = [p(x0, y0, z0), p(x1, y0, z0), p(x1, y1, z0), p(x0, y1, z0), p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)];
    const quads = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]];
    for (const q of quads) tris.push([v[q[0]], v[q[1]], v[q[2]]], [v[q[0]], v[q[2]], v[q[3]]]);
  };
  box(-fx, fy0, 0, fx, fy1, foot + 0.4);   // a little taller than the gap, so it joins the plaque
  return tris;
}

// 🪙 A coin for size (24 mm across, 2 mm thick, like a big coin), standing next to the model.
// Its triangles are marked "extra" so the preview paints them grey; it's never in the STL.
function forgeCoin(modelTris) {
  const box = measureModel(modelTris);
  const r = 12, h = 2, seg = 28;
  const cx = box.max[0] + 6 + r, cy = (box.min[1] + box.max[1]) / 2;
  const tris = [];
  const ring = function (i, z) { const a = (i % seg) / seg * Math.PI * 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a), z]; };
  for (let i = 0; i < seg; i++) {
    const p0 = ring(i, 0), p1 = ring(i + 1, 0), q0 = ring(i, h), q1 = ring(i + 1, h);
    tris.push([p0, p1, q1], [p0, q1, q0], [[cx, cy, 0], p1, p0], [[cx, cy, h], q0, q1]);
  }
  for (const t of tris) t.extra = true;
  return tris;
}

// ---------------------------------------------------------------------
// 5. PREVIEW: paints the model on a canvas (no 3D library needed)
// ---------------------------------------------------------------------
// Every triangle is turned, tilted and flattened onto the screen, then the
// far ones are painted first and the near ones on top ("painter's method").
// colors: { model: [r, g, b], shadow: [r, g, b], grid: "css color" }
function drawModel(canvas, tris, angle, colors, extra) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  if (!tris.length) return;
  colors = colors || {};
  const base = colors.model || [255, 122, 69];
  const dark = colors.shadow || [40, 30, 60];

  const model = tris;
  if (extra && extra.length) tris = tris.concat(extra);   // e.g. a coin for size, drawn in grey
  const box = colors.box || measureModel(tris);   // (colors.box: keep the zoom still while the model is cut into layers)
  const center = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2];
  const extent = Math.max(box.size[0], box.size[1], box.size[2]) || 1;
  const zoom = (Math.min(w, h) * 0.78) / extent;
  const tilt = 0.38;
  const cosA = Math.cos(angle), sinA = Math.sin(angle);
  const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
  const project = function (p) {
    const x = p[0] - center[0], y = p[1] - center[1], z = p[2] - center[2];
    const rx = x * cosA - y * sinA;
    const ry = x * sinA + y * cosA;
    return [rx, z * cosT + ry * sinT, ry * cosT - z * sinT];
  };
  const toScreen = function (q) { return [w / 2 + q[0] * zoom, h / 2 + h * 0.04 - q[1] * zoom]; };

  // The printer bed: a grid of 10 mm squares under the model.
  if (colors.grid) {
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    const reach = Math.ceil(extent * 0.9 / 10) * 10;
    for (let g = -reach; g <= reach; g += 10) {
      for (const line of [[[g, -reach], [g, reach]], [[-reach, g], [reach, g]]]) {
        const a = toScreen(project([center[0] + line[0][0], center[1] + line[0][1], box.min[2]]));
        const b = toScreen(project([center[0] + line[1][0], center[1] + line[1][1], box.min[2]]));
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
    }
  }

  const light = vNormalize([-0.45, 0.65, 0.75]);
  const faces = [];
  for (const t of tris) {
    const a = project(t[0]), b = project(t[1]), c = project(t[2]);
    const n = vNormalize(vCross(vSub(c, a), vSub(b, a)));
    if (n[2] > 0.0001) continue;
    const diffuse = Math.max(0, vDot([n[0], n[1], -n[2]], light));
    const rim = Math.pow(1 - Math.abs(n[2]), 3) * 0.35;      // a soft glow on the edges
    faces.push({ a: a, b: b, c: c, depth: (a[2] + b[2] + c[2]) / 3, light: Math.min(1, 0.18 + 0.82 * diffuse + rim), grey: Boolean(t.extra), paint: t.paint, tri: t });
  }
  faces.sort(function (f, g) { return g.depth - f.depth; });
  const onScreen = [];   // remembered so a click can find which triangle is under the mouse (front ones last)
  canvas.forgeFaces = onScreen;
  for (const f of faces) {
    let col = f.grey ? [200, 200, 205] : f.paint || base;   // paint: 🎨 color by part
    if (colors.picked && colors.picked.has(f.tri)) col = [(col[0] + 60) / 3, (col[1] + 2 * 235) / 3, (col[2] + 2 * 215) / 3];   // the piece in the fine tuner glows teal
    const mix = function (i) { return Math.round(dark[i] + (col[i] - dark[i]) * f.light); };
    ctx.fillStyle = "rgb(" + mix(0) + "," + mix(1) + "," + mix(2) + ")";
    const a = toScreen(f.a), b = toScreen(f.b), c = toScreen(f.c);
    if (!f.grey) onScreen.push({ a: a, b: b, c: c, tri: f.tri });
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.stroke();
  }
  // 🔍 LAYERS: the flat top where the model is cut. We always look from above, so it goes on last.
  if (colors.cap) {
    ctx.beginPath();
    for (const loop of colors.cap.loops) {
      loop.forEach(function (p, i) { const s = toScreen(project([p[0], p[1], colors.cap.z])); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); });
      ctx.closePath();
    }
    ctx.fillStyle = "#ffd76a";
    ctx.fill("nonzero");
    ctx.strokeStyle = "#a86a00";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------
// 6. EXACT CONTROLS: turning a piece, and how long a rod is
// ---------------------------------------------------------------------
// Turns a small arrow [x, y, z] the way the shape is turned: roll first, then tip, then spin.
function forgeTurnArrow(shape, v) {
  const rad = Math.PI / 180, a = (shape.turn || 0) * rad, b = (shape.tip || 0) * rad, c = (shape.roll || 0) * rad;
  const x0 = v[0] * Math.cos(c) + v[2] * Math.sin(c), z0 = -v[0] * Math.sin(c) + v[2] * Math.cos(c);
  const y1 = v[1] * Math.cos(b) - z0 * Math.sin(b), z1 = v[1] * Math.sin(b) + z0 * Math.cos(b);
  return [x0 * Math.cos(a) - y1 * Math.sin(a), x0 * Math.sin(a) + y1 * Math.cos(a), z1];
}
// The same three steps backwards.
function forgeUnturnArrow(shape, v) {
  const rad = Math.PI / 180, a = (shape.turn || 0) * rad, b = (shape.tip || 0) * rad, c = (shape.roll || 0) * rad;
  const x1 = v[0] * Math.cos(a) + v[1] * Math.sin(a), y1 = -v[0] * Math.sin(a) + v[1] * Math.cos(a);
  const y2 = y1 * Math.cos(b) + v[2] * Math.sin(b), z2 = -y1 * Math.sin(b) + v[2] * Math.cos(b);
  return [x1 * Math.cos(c) - z2 * Math.sin(c), y2, x1 * Math.sin(c) + z2 * Math.cos(c)];
}
function forgeMiddle(shape) { return shape.to ? vScale(vAdd(shape.at, shape.to), 0.5) : shape.at.slice(); }
function forgeMovePiece(shape, axis, by) {
  shape.at[axis] += by;
  if (shape.to) shape.to[axis] += by;      // a rod moves both ends
}
// key: "turn", "tip" or "roll". A rod has no angles of its own, so its two ends swing around its middle.
function forgeTurnPiece(shape, key, degrees) {
  const mid = forgeMiddle(shape);
  const arrow = shape.to ? forgeUnturnArrow(shape, vSub(shape.to, mid)) : null;
  if (degrees) shape[key] = degrees; else delete shape[key];
  if (arrow) { const half = forgeTurnArrow(shape, arrow); shape.to = vAdd(mid, half); shape.at = vSub(mid, half); }
}
function forgeRodLength(shape) { return vLength(vSub(shape.to, shape.at)); }
function forgeSetRodLength(shape, length) {
  const mid = forgeMiddle(shape), old = forgeRodLength(shape);
  const half = old > 1e-6 ? vScale(vSub(shape.to, shape.at), length / old / 2) : [0, 0, length / 2];
  shape.to = vAdd(mid, half); shape.at = vSub(mid, half);
}

// ---------------------------------------------------------------------
// 7. NUMBERS AND LAYERS
// ---------------------------------------------------------------------
// The volume (each triangle and the middle make a little pyramid) and the skin's area, in mm³ and mm²
function forgeVolumeArea(tris) {
  let volume = 0, area = 0;
  for (const t of tris) {
    volume += vDot(t[0], vCross(t[1], t[2])) / 6;
    area += vLength(vCross(vSub(t[1], t[0]), vSub(t[2], t[0]))) / 2;
  }
  return { volume: Math.abs(volume), area: area };
}
// How much plastic a printer really uses: a solid shell (about 0.9 mm: two walls), and an inside that's only
// partly filled. We pretend the model is a ball with the same volume and skin; exact for a ball, close for the rest.
function forgePlasticVolume(volume, area, fill) {
  if (!volume || !area) return 0;
  const radius = 3 * volume / area;
  const inside = volume * Math.pow(Math.max(0, 1 - 0.9 / radius), 3);
  return volume - inside + inside * Math.max(0, Math.min(1, fill));
}

// Cuts the model at height h. Gives the outline there as closed loops (outsides go one way round, holes the other).
function forgeSliceLoops(tris, h) {
  const next = new Map();      // where a piece of outline starts → where it ends
  const cross = function (a, b) {
    // always work from the same end, so two triangles that share an edge get exactly the same point
    if (a[2] > b[2] || (a[2] === b[2] && (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])))) { const c = a; a = b; b = c; }
    const t = (h - a[2]) / (b[2] - a[2]);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  for (const t of tris) {
    const up = [t[0][2] > h, t[1][2] > h, t[2][2] > h];
    if (up[0] === up[1] && up[1] === up[2]) continue;
    let from = null, to = null;
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      if (up[i] === up[j]) continue;
      if (up[i]) from = cross(t[i], t[j]); else to = cross(t[i], t[j]);
    }
    const key = from.join();
    if (key === to.join()) continue;
    if (!next.has(key)) next.set(key, []);
    next.get(key).push([from, to]);
  }
  const loops = [];
  for (const [start, list] of next) {
    while (list.length) {
      const loop = [];
      let key = start;
      for (;;) {
        const found = next.get(key);
        if (!found || !found.length) break;
        const step = found.pop();
        loop.push(step[0]);
        key = step[1].join();
        if (key === start) break;
      }
      if (loop.length > 2) loops.push(loop);
    }
  }
  return loops;
}
function forgeLoopsArea(loops) {
  let sum = 0;
  for (const l of loops) for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; sum += (a[0] * b[1] - b[0] * a[1]) / 2; }
  return Math.abs(sum);
}
// Only the part of the model below height h (open on top; the preview draws the lid).
function forgeCutBelow(tris, h) {
  const out = [];
  for (const t of tris) {
    const low = t.filter(function (p) { return p[2] <= h; }).length;
    if (low === 3) { out.push(t); continue; }
    if (low === 0) continue;
    const shape = [];
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3];
      if (a[2] <= h) shape.push(a);
      if ((a[2] <= h) !== (b[2] <= h)) { const s = (h - a[2]) / (b[2] - a[2]); shape.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, h]); }
    }
    for (let i = 1; i + 1 < shape.length; i++) { const piece = [shape[0], shape[i], shape[i + 1]]; if (t.paint) piece.paint = t.paint; out.push(piece); }
  }
  return out;
}

// ---------------------------------------------------------------------
// 8. TWO OR MORE COLORS: splitting, and the 3MF file
// ---------------------------------------------------------------------
// Splits a maker's model (from its grid) into the part below height h and the part above it.
function forgeSplitAtHeight(grid, h, specks) {
  const make = function (side) {
    const v = new Float32Array(grid.values.length), layer = grid.nx * grid.ny;
    for (let k = 0; k < grid.nz; k++) {
      const past = (grid.origin[2] + k * grid.cell - h) * side;
      for (let n = k * layer; n < (k + 1) * layer; n++) v[n] = Math.max(grid.values[n], past);
    }
    return forgeLosePieces(forgeSurfaceNets(v, grid.nx, grid.ny, grid.nz, grid.origin, grid.cell), specks, grid.cell);
  };
  return { below: make(1), above: make(-1) };
}
// Where do the raised words start? At the height where the layers suddenly get a lot smaller.
function forgeFindStep(tris) {
  const top = measureModel(tris).max[2], step = 0.2;
  let best = top / 2, biggest = 0, before = null;
  for (let h = 0.5; h < top; h += step) {
    const area = forgeLoopsArea(forgeSliceLoops(tris, h));
    if (before !== null && before - area > biggest) { biggest = before - area; best = h - step / 2; }
    before = area;
  }
  return Math.round(best * 10) / 10;
}

// A 3MF file is a zip with a list of points and triangles for every part, in plain text (XML).
// parts: [{ name, tris, color: "#rrggbb" }]. All parts belong to ONE object, so they stay lined up. The colors are
// written twice: the standard 3MF way (a color list), and as a filament number for each part (Bambu Studio reads both).
async function forgeMake3mf(parts, title) {
  const safe = function (text) { return String(text).replace(/[\u0000-\u001f]/g, " ").replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); };
  const colors = [];
  for (const p of parts) if (!colors.includes(p.color)) colors.push(p.color);
  const colorList = 1, first = 2, whole = first + parts.length;
  const xml = ['<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02">\n',
    '<metadata name="Title">' + safe(title) + '</metadata>\n<metadata name="Application">Print Forge</metadata>\n<resources>\n<m:colorgroup id="' + colorList + '">'];
  for (const c of colors) xml.push('<m:color color="' + c.toUpperCase() + 'FF"/>');
  xml.push("</m:colorgroup>\n");
  parts.forEach(function (p, n) {
    const color = colors.indexOf(p.color), seen = new Map(), points = [], faces = [];
    const number = function (q) {
      const text = 'x="' + Number(q[0].toFixed(4)) + '" y="' + Number(q[1].toFixed(4)) + '" z="' + Number(q[2].toFixed(4)) + '"';
      if (!seen.has(text)) { seen.set(text, seen.size); points.push("<vertex " + text + "/>"); }
      return seen.get(text);
    };
    for (const t of p.tris) {
      const a = number(t[0]), b = number(t[1]), c = number(t[2]);
      if (a !== b && b !== c && c !== a) faces.push('<triangle v1="' + a + '" v2="' + b + '" v3="' + c + '" pid="' + colorList + '" p1="' + color + '"/>');
    }
    xml.push('<object id="' + (first + n) + '" type="model" name="' + safe(p.name) + '" pid="' + colorList + '" pindex="' + color + '"><mesh><vertices>', points.join(""), "</vertices><triangles>", faces.join(""), "</triangles></mesh></object>\n");
  });
  xml.push('<object id="' + whole + '" type="model" name="' + safe(title) + '"><components>');
  parts.forEach(function (p, n) { xml.push('<component objectid="' + (first + n) + '"/>'); });
  xml.push('</components></object>\n</resources>\n<build><item objectid="' + whole + '" transform="1 0 0 0 1 0 0 0 1 128 128 0"/></build>\n</model>');   // 128, 128: the middle of a 256 mm bed

  const settings = ['<?xml version="1.0" encoding="UTF-8"?>\n<config>\n  <object id="' + whole + '">\n    <metadata key="name" value="' + safe(title) + '"/>\n    <metadata key="extruder" value="1"/>\n'];
  parts.forEach(function (p, n) {
    settings.push('    <part id="' + (first + n) + '" subtype="normal_part">\n      <metadata key="name" value="' + safe(p.name) + '"/>\n      <metadata key="extruder" value="' + (colors.indexOf(p.color) + 1) + '"/>\n    </part>\n');
  });
  settings.push("  </object>\n</config>\n");
  const types = '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>';
  const links = '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  return forgeZip([["[Content_Types].xml", types], ["_rels/.rels", links], ["3D/3dmodel.model", xml.join("")], ["Metadata/model_settings.config", settings.join("")]]);
}

// A small zip maker: files = [[name, text], ...]. Squeezed when the browser can do that, stored as-is when it can't.
async function forgeZip(files) {
  const table = new Uint32Array(256);        // CRC-32: the checksum every zip file needs
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
  const crcOf = function (bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = table[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const pieces = [], index = [];
  let offset = 0;
  // little-endian numbers: list = [[bytes, value], ...]
  const pack = function (list) {
    const view = new DataView(new ArrayBuffer(list.reduce(function (a, x) { return a + x[0]; }, 0)));
    let at = 0;
    for (const [size, value] of list) { if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true); at += size; }
    return new Uint8Array(view.buffer);
  };
  for (const [name, text] of files) {
    const raw = new TextEncoder().encode(text), nameBytes = new TextEncoder().encode(name), crc = crcOf(raw);
    let data = raw, method = 0;
    if (typeof CompressionStream === "function") {
      try { data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()); method = 8; }
      catch (error) { data = raw; method = 0; }
    }
    const about = [[2, 20], [2, 0], [2, method], [2, 0], [2, 0x5c21], [4, crc], [4, data.length], [4, raw.length], [2, nameBytes.length], [2, 0]];
    const head = pack([[4, 0x04034b50]].concat(about));
    index.push(pack([[4, 0x02014b50], [2, 20]].concat(about, [[2, 0], [2, 0], [2, 0], [4, 0], [4, offset]])), nameBytes);
    pieces.push(head, nameBytes, data);
    offset += head.length + nameBytes.length + data.length;
  }
  const indexSize = index.reduce(function (a, b) { return a + b.length; }, 0);
  const end = pack([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, indexSize], [4, offset], [2, 0]]);
  return new Blob(pieces.concat(index, [end]), { type: "model/3mf" });
}

// ---------------------------------------------------------------------
// 9. MORE GAME PIECES: monster tokens, condition rings and a whole set of dice
// ---------------------------------------------------------------------
// Words as a flat shape: how far is (x, y) from the letters, when they fill a w × h mm box in the middle?
function forgeFlatWords(words, w, h) {
  const grid = forgeTextGrid(words), b = grid.box;
  const tw = b.x1 - b.x0 + 1, th = b.y1 - b.y0 + 1, mm = Math.min(w / tw, h / th);
  const midU = (b.x0 + b.x1 + 1) / 2 - 0.5, midV = (b.y0 + b.y1 + 1) / 2 - 0.5;
  const distance = function (x, y) {
    const u = midU + x / mm, v = midV - y / mm;
    const outU = Math.max(0, -u, u - (grid.w - 1)), outV = Math.max(0, -v, v - (grid.h - 1));
    return (forgeSample(grid.edgeDist, grid.w, grid.h, u, v) + Math.sqrt(outU * outU + outV * outV)) * mm;
  };
  return { distance: distance, width: tw * mm, height: th * mm };
}
// Turns "how far is this point?" into triangles, inside the box from lo to hi.
function forgeFromField(field, lo, hi, cell) {
  const origin = lo.map(function (v) { return v - cell * 2; });
  const n = [0, 1, 2].map(function (i) { return Math.ceil((hi[i] - lo[i] + cell * 4) / cell) + 1; });
  const values = new Float32Array(n[0] * n[1] * n[2]);
  let at = 0;
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) values[at++] = field(origin[0] + i * cell, origin[1] + j * cell, origin[2] + k * cell);
  return forgeDropSpecks(forgeSurfaceNets(values, n[0], n[1], n[2], origin, cell));
}
// 🔘 MONSTER TOKEN: options { squares (1–4 on the 1-inch grid), number, shape: "round" or "hex" }
function forgeToken(words, options) {
  const o = options || {}, squares = Math.max(1, Math.min(4, Math.round(Number(o.squares) || 1)));
  const r = (squares * 25.4 - 0.8) / 2, thick = 2.4, raise = 0.8, rimW = 1.4;   // a hair smaller than its squares, so neighbors fit
  const name = String(words || "").trim().slice(0, 8) || "FOE", number = String(o.number || "").trim().slice(0, 3);
  const room = (r - rimW - 1) * 2;
  const label = forgeFlatWords(name, room * (number ? 0.8 : 0.9), room * (number ? 0.3 : 0.5));
  const count = number ? forgeFlatWords(number, room * 0.6, room * 0.4) : null;
  const edge = function (x, y) {
    if (o.shape !== "hex") return Math.hypot(x, y) - r;
    const ax = Math.abs(x), ay = Math.abs(y);
    return Math.max(ax * 0.5 + ay * 0.866, ax) - r;      // flat sides left and right, r away from the middle
  };
  const field = function (x, y, z) {
    const e = edge(x, y), slope = Math.max(0, 0.4 - z);   // a tiny slope at the bottom edge, so a squashed first layer doesn't stick out
    const disc = Math.max(e + slope, -z, z - thick);
    const text = count ? Math.min(label.distance(x, y - room * 0.2), count.distance(x, y + room * 0.17)) : label.distance(x, y);
    const raised = Math.max(Math.min(Math.max(e, -rimW - e), Math.max(text, e + rimW)), thick - 0.5 - z, z - thick - raise);
    return Math.min(disc, raised);
  };
  const reach = o.shape === "hex" ? r * 1.16 : r;
  return forgeFromField(field, [-reach, -reach, 0], [reach, reach, thick + raise], Math.max(0.2, r / 90));
}
// ⭕ CONDITION RING: drops over a mini's round base, with a word on a tab in front.
// options { base (how wide the mini's base is), gap (room on each side) }
function forgeConditionRing(words, options) {
  const o = options || {}, base = Math.max(15, Math.min(80, Number(o.base) || 25)), gap = Math.max(0.1, Math.min(1.5, Number(o.gap) || 0.4));
  const inside = base / 2 + gap, outside = inside + 2, tall = 2.4, raise = 0.8;
  const text = forgeFlatWords(String(words || "").trim().slice(0, 12) || "STUNNED", 60, 5);
  const halfW = text.width / 2 + 2, halfH = text.height / 2 + 1.6, tabY = -outside - halfH + 1;   // the tab overlaps the ring by 1 mm
  const field = function (x, y, z) {
    const rr = Math.hypot(x, y), slab = Math.max(-z, z - tall);
    const ring = Math.max(rr - outside, inside - rr, slab);
    const tab = Math.max(Math.abs(x) - halfW, Math.abs(y - tabY) - halfH, inside - rr, slab);
    const letters = Math.max(text.distance(x, y - tabY), tall - 0.5 - z, z - tall - raise);
    return Math.min(ring, tab, letters);
  };
  const wide = Math.max(outside, halfW);
  return forgeFromField(field, [-wide, tabY - halfH, 0], [wide, outside, tall + raise], Math.max(0.2, wide / 130));
}
// 🏆 TOWER TROPHY: a little stone tower on a base that says which floor of Dragon Table's Tower you reached.
// options { floor (1–20), tall (mm) }. Every 5th floor has a boss, so the tower gets a stone ring for each
// boss floor reached, and floor 20 (the top) gets a pointed roof. Everything that sticks out grows at 45°, so it needs no supports.
function forgeTowerTrophy(words, options) {
  const o = options || {}, floor = Math.max(1, Math.min(20, Math.round(Number(o.floor)) || 1));
  const tall = Math.max(60, Math.min(140, Number(o.tall) || 80)), roof = floor === 20, rings = Math.floor(floor / 5);
  // The drawing below is always the same size. "scale" makes it as tall as you asked for.
  const total = roof ? 90 : 76, scale = tall / total;
  const halfW = 22, halfD = 17, baseTop = 20, raise = 0.9;
  const name = String(words || "").trim().slice(0, 12);
  const floorText = forgeFlatWords("FLOOR " + floor, 36, name ? 6 : 9), nameText = name ? forgeFlatWords(name, 36, 5) : null;
  const slope = Math.SQRT1_2;      // turns "how far past a 45° line" into a real distance
  // A slit with a pointed top, x is measured from its middle and z from its bottom
  const slit = function (x, z, half, high) { return Math.max(Math.abs(x) - half, -z, (Math.abs(x) + z - high) * slope); };
  const windows = [[-0.7, 34], [0.7, 42], [-0.7, 50], [0.7, 58]].map(function (w) { return { c: Math.cos(w[0]), s: Math.sin(w[0]), z: w[1] }; });
  const field = function (px, py, pz) {
    const x = px / scale, y = py / scale, z = pz / scale, rr = Math.hypot(x, y);
    const side = Math.max(Math.abs(x) - halfW, Math.abs(y) - halfD);
    const base = Math.max(side, -z, z - baseTop, (side + z - baseTop + 2) * slope);      // the top edges are sloped off
    // the letters, on the front of the base (the front is where y is smallest)
    const middle = nameText ? 5.2 : 9;
    let letters = floorText.distance(x, z - middle);
    if (nameText) letters = Math.min(letters, nameText.distance(x, z - 13.2));
    letters = Math.max(letters, -halfD - raise - y, y + halfD - 0.5);
    // the tower: a round wall, then a wider top with a walkway inside
    const wall = 12 - (z - baseTop) * 0.02;
    let tower = Math.max(rr - wall, baseTop - 1 - z, z - 68);
    for (let i = 1; i <= rings; i++) tower = Math.min(tower, (rr - wall - 1.6 + Math.abs(z - 24 - i * 8)) * slope);
    // the door and the windows are pressed 1.5 mm into the wall
    let holes = y < 0 ? slit(x, z - baseTop, 3.2, 10.5) : 9;
    for (const w of windows) if (x * w.s - y * w.c > 0) holes = Math.min(holes, slit(x * w.c + y * w.s, z - w.z, 1.1, 5));
    tower = Math.max(tower, -Math.max(holes, wall - 1.5 - rr));
    let top = Math.max(rr - 14, (rr - 11 - (z - 64)) * slope, 64 - z, z - 76);
    if (roof) top = Math.min(top, Math.max((rr - 14 + (z - 76)) * slope, 75.5 - z));
    else {
      const turn = Math.PI / 4, a = Math.atan2(y, x), off = Math.abs(a - Math.round(a / turn) * turn);      // 8 gaps, all the way round
      top = Math.max(top, -Math.max(rr - 11, 69 - z), -Math.max(rr * Math.sin(off) - 2.2, 72 - z));
    }
    return Math.min(base, letters, tower, top) * scale;
  };
  return forgeFromField(field, [-halfW * scale, (-halfD - raise) * scale, 0], [halfW * scale, halfD * scale, tall], Math.max(0.3, tall / 230));
}
// 🎲 A WHOLE SET: the seven dice most tabletop games use, side by side. The second d10 counts in tens (00 to 90).
function forgeDiceSet(options) {
  const size = Math.max(14, Math.min(30, Number(options && options.size) || 18));
  const tens = []; for (let n = 1; n <= 10; n++) tens.push(n === 10 ? "00" : n + "0");
  const list = [["d4", 4], ["d6", 6], ["d8", 8], ["d10", 10], ["d10 tens", 10, tens], ["d12", 12], ["d20", 20]];
  const kept = forgeDie.info;                       // the 🎲 Roll it! button needs its own die
  const parts = list.map(function (d) { return { name: d[0], tris: forgeDie({ sides: d[1], size: size, faceText: d[2] }) }; });
  forgeDie.info = kept;
  // two rows: four in front, three behind, with 4 mm between them
  const widest = Math.max.apply(null, parts.map(function (p) { const s = measureModel(p.tris).size; return Math.max(s[0], s[1]); })) + 4;
  parts.forEach(function (p, i) {
    const row = i < 4 ? 0 : 1, inRow = row ? i - 4 : i, count = row ? 3 : 4, b = measureModel(p.tris), moved = new Map();
    const dx = (inRow - (count - 1) / 2) * widest - (b.min[0] + b.max[0]) / 2, dy = (row - 0.5) * widest - (b.min[1] + b.max[1]) / 2;
    p.tris = p.tris.map(function (t) { return t.map(function (q) { if (!moved.has(q)) moved.set(q, [q[0] + dx, q[1] + dy, q[2]]); return moved.get(q); }); });
  });
  return { parts: parts, tris: parts.reduce(function (all, p) { return all.concat(p.tris); }, []) };
}
