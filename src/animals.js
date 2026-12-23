import * as T from "three";

export const animals = [
  "연어냥",
  "냥객기",
  "치와버거",
  "복호랑이",
  "냥기구",
  "로켓거북",
];
export const portrait = (i) => `media/${i}.webp`;
const loader = new T.TextureLoader();
const textures = animals.map((_, i) => {
  const map = loader.load(portrait(i));
  map.colorSpace = T.SRGBColorSpace;
  return map;
});
const widths = [1.44, 1.75, 0.96, 1.32, 1.12, 1.62];

export function fighter(parent, skin) {
  const material = new T.SpriteMaterial({
    map: textures[skin],
    alphaTest: 0.07,
    fog: false,
  });
  material.userData.owned = true;
  const root = new T.Sprite(material);
  parent.add(root);
  return { root, skin, flip: false, roll: 0 };
}

// Preserve the silhouette of a photo cutout as its physics body rolls.
export function pose(a, p, time, delta) {
  const { root: o, skin } = a,
    mat = o.material;
  o.visible = true;
  const loose = p.owner || p.stun > 0;
  const run = Math.min(1, Math.hypot(p.v.x, p.v.z) * 0.5);
  if (!loose && Math.abs(p.dx) > 0.28)
    a.flip = skin === 3 ? p.dx < 0 : p.dx > 0;
  mat.map.repeat.x = a.flip ? -1 : 1;
  mat.map.offset.x = a.flip ? 1 : 0;
  if (p.dead) {
    mat.opacity = p.link ? 0.88 : p.id ? 0.68 : 0.8;
    mat.color.set(p.link ? 0xffffff : 0x94ecff);
    mat.depthWrite = false;
  }
  const step = Math.sin(p.stride * 1.5) * run;
  const swing = p.swing > 0 ? Math.sin((Math.PI * p.swing) / 0.24) : 0;
  if (loose) a.roll += delta * (p.owner ? 4 : p.body.angularVelocity.z + 2);
  else
    a.roll =
      Math.atan2(Math.sin(a.roll), Math.cos(a.roll)) * Math.exp(-delta * 14);
  mat.rotation = p.ledge
    ? Math.sin(time * 9) * 0.18
    : loose
      ? a.roll
      : a.roll + step * 0.13 - p.dx * (0.09 + 0.55 * swing);
  const width = widths[skin],
    img = mat.map.image;
  const height = img ? (width * img.height) / img.width : 1.1;
  const scale = p.dead ? (p.link ? 0.68 : 0.78) : 1;
  if (p.link) mat.rotation = p.side * (0.44 + Math.sin(time * 9) * 0.21);
  o.scale.set(width * scale, height * scale, 1);
  o.position.y += loose
    ? 0.12
    : 0.26 + Math.abs(step) * 0.11 + Math.sin(time * 3 + p.id) * 0.035;
  o.position.x += p.dx * swing * 0.32;
  o.position.z += p.dz * swing * 0.32;
}
