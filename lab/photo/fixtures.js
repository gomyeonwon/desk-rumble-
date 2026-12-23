// Deterministic local illustrations. No user files, remote images or fonts.
export function fixture(type) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 400;
  const c = canvas.getContext("2d");
  const rect = (x, y, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const oval = (x, y, w, h, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fill();
  };
  const bg = c.createLinearGradient(0, 0, 640, 400);
  bg.addColorStop(0, "#efdeb8");
  bg.addColorStop(1, "#82adc9");
  rect(0, 0, 640, 400, bg);
  const ink = "#362c32",
    fur = "#ea9837",
    cream = "#fff0cc";
  if (type === "face") {
    oval(320, 418, 237, 111, "#346594");
    oval(320, 170, 154, 177, ink);
    oval(320, 204, 129, 136, "#d88d69");
    oval(304, 76, 121, 46, ink);
    for (const x of [269, 371]) {
      oval(x, 197, 26, 16, "white");
      oval(x, 197, 13, 15, ink);
      oval(x - 5, 191, 4, 4, "white");
    }
    oval(320, 271, 37, 21, "#aa4854");
    oval(320, 262, 35, 15, "#d88d69");
  } else if (type === "desk") {
    for (let y = 0; y < 400; y += 40)
      rect(0, y, 640, 39, y % 80 ? "#c07e4a" : "#bd7442");
    oval(264, 300, 168, 38, "#71392180");
    oval(367, 199, 62, 66, cream);
    oval(367, 199, 40, 42, "#bd7442");
    rect(156, 111, 202, 149, cream);
    oval(257, 258, 101, 47, cream);
    oval(257, 111, 101, 47, "white");
    oval(257, 114, 91, 36, "#52261b");
    c.translate(521, 40);
    c.rotate(0.31);
    for (const x of [0, 28]) rect(x, 0, 12, 321, ink);
  } else {
    const lying = type === "blanket";
    rect(0, 268, 640, 132, "#658984");
    if (lying) {
      for (let i = 0; i < 640; i += 40) rect(i, 260, 17, 140, "#81aca2");
      oval(374, 241, 177, 81, fur);
    } else {
      oval(320, 224, 80, 116, fur);
      for (const x of [282, 358]) {
        rect(x - 17, 235, 34, 112, fur);
        oval(x, 346, 31, 15, cream);
      }
    }
    c.translate(lying ? 211 : 320, lying ? 211 : 117);
    for (const s of [-1, 1]) {
      c.fillStyle = fur;
      c.beginPath();
      c.moveTo(s * 94, -91);
      c.lineTo(s * 85, 0);
      c.lineTo(s * 16, -43);
      c.fill();
    }
    oval(0, 0, 100, 83, fur);
    oval(0, 43, 57, 38, cream);
    for (const x of [-41, 41]) oval(x, 0, 11, lying ? 3 : 16, ink);
    oval(0, 27, 12, 7, "#a14c38");
  }
  return canvas.toDataURL().split(",")[1];
}
