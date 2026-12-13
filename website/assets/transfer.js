// Orthographic view of the three stages. Render the detail once per theme,
// with the moving packets on a separate transparent canvas.
const base = document.querySelector(".transfer canvas");
const surface = base.nextElementSibling;
const ctx = base.getContext("2d");
const live = surface.getContext("2d");
const W = 760,
  H = 600;
const accent = "#ff601e";
const clamp = (x) => Math.min(1, Math.max(0, x));
let seed;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function line(x, y, x2, y2, color, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
// Each coordinate is a cell on an upright sheet of glass. Consecutive
// sheets meet through free space, so the thread changes depth at each port.
const pitch = 21;
const routes = [
  [
    [-3, -1],
    [-1, -1],
    [-1, 1],
    [-2, 1],
    [-2, 2],
    [1, 2],
  ],
  [
    [-3, 0],
    [-2, 0],
    [-2, -3],
    [0, -3],
    [0, -2],
    [1, -2],
  ],
  [
    [-3, -4],
    [-3, -1],
    [-2, -1],
    [-2, 1],
    [0, 1],
    [0, 0],
    [2, 0],
    [2, 1],
  ],
];
function project(i, [x, y]) {
  return [
    375 + (i - 1) * 114 + x * pitch * 0.72,
    302 + (y - 0.416 * x) * pitch,
  ];
}
// Grow the passages outwards from each solution. Every side passage
// eventually ends, and no wall can cross the solved path.
function labyrinth(index) {
  const turns = routes[index];
  const walls = new Path2D();
  const cells = new Map();
  const frontier = [];
  const inside = (n) => Math.abs(n) <= 6;
  function visit(x, y, from) {
    const cell = { x, y, from };
    if (from) from.hasChild = true;
    cells.set([x, y].join(), cell);
    for (const [u, v] of [
      [x + 1, y],
      [x - 1, y],
      [x, y - 1],
      [x, y + 1],
    ]) {
      if (inside(u) && inside(v) && !cells.has([u, v].join()))
        frontier.push([u, v, cell]);
    }
    return cell;
  }
  let step = visit(...turns[0]);
  for (const [x, y] of turns.slice(1)) {
    while (step.x !== x || step.y !== y)
      step = visit(
        step.x + Math.sign(x - step.x),
        step.y + Math.sign(y - step.y),
        step,
      );
  }
  const solution = new Set(cells.values());
  while (frontier.length) {
    const idx = Math.floor(random() * frontier.length);
    const [x, y, from] = frontier[idx];
    frontier[idx] = frontier.at(-1);
    frontier.pop();
    if (!cells.has([x, y].join())) visit(x, y, from);
  }
  for (const cell of cells.values()) {
    const { x, y } = cell;
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
    ]) {
      const other = cells.get([x + dx, y + dy].join());
      if (!other || other.from === cell || cell.from === other) continue;
      const u = (x + 0.5) * pitch,
        v = (y + 0.5) * pitch;
      walls.moveTo(u - dy * pitch, v - dx * pitch);
      walls.lineTo(u, v);
    }
  }
  // Follow dead ends back to distinct junctions. The smaller lights
  // explore these corridors as the lead packet reaches each fork.
  const seen = new Set();
  for (const tip of cells.values()) {
    if (tip.hasChild || solution.has(tip)) continue;
    let join = tip;
    const branch = [];
    while (!solution.has(join)) {
      branch.unshift(project(index, [join.x, join.y]));
      join = join.from;
    }
    if (branch.length < 4 || seen.has(join)) continue;
    seen.add(join);
    branch.unshift(project(index, [join.x, join.y]));
    let start = distances[points.indexOf(layers[index][0])];
    for (let p = join; p.from; p = p.from)
      start += pitch * (p.x === p.from.x ? 1 : Math.hypot(0.72, 0.416));
    scouts.push({ start, track: track(branch) });
    if (seen.size === 3) break;
  }
  return walls;
}
function stroke(g, path, width, color) {
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke(path);
}
function glow(g, [x, y], radius, color) {
  const gradient = g.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color.slice(0, 7) + "00");
  g.fillStyle = gradient;
  g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}
function plane(index, dark) {
  const [x, y] = project(index, [0, 0]);
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(0.72, -0.416, 0, 1, 0, 0);
  const rect = (dx, inset = 0) => {
    ctx.beginPath();
    ctx.roundRect(
      -145 + dx + inset,
      -145 + inset,
      290 - 2 * inset,
      290 - 2 * inset,
      14 - inset / 2,
    );
  };
  // Light catches the bevels and the fine matrix etched into the glass.
  const edge = ctx.createLinearGradient(135, -145, -140, 155);
  for (const [s, c] of [
    [0, "#fff5d9"],
    [0.17, "#ff7e38"],
    [0.35, "#ff4406"],
    [0.66, "#ffab62"],
    [0.85, "#ff4600"],
    [1, "#ffc58b"],
  ])
    edge.addColorStop(s, c);
  rect(-7);
  ctx.fillStyle = dark ? "#ff440018" : "#ff86421f";
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let k = 1; k <= 6; k++) {
    ctx.translate(1, 0.42);
    rect(-7);
    ctx.strokeStyle = k === 3 ? "#ff620565" : "#ff58032d";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const glass = ctx.createLinearGradient(-145, -135, 130, 135);
  const colors = dark
    ? ["#ff5c155e", "#4c100a69", "#ff48001f", "#ff6d202b", "#74170465"]
    : ["#ff60067b", "#ffeba480", "#ffad5f50", "#ff510c40", "#ff64366a"];
  colors.forEach((c, i) => glass.addColorStop(i / 4, c));
  rect(0);
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.shadowBlur = 20;
  ctx.shadowColor = "#fc3b00";
  ctx.lineWidth = 2;
  ctx.strokeStyle = edge;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.save();
  ctx.clip();
  for (let u = -144; u <= 144; u += 4) {
    for (let v = -144; v <= 144; v += 4) {
      const rim = Math.max(Math.abs(u), Math.abs(v)) / 145;
      const beam = Math.exp(-((v * v + u * u * 0.7) / 3800));
      const opacity = 0.08 + Math.pow(rim, 6) * 0.4 + beam * 0.22;
      ctx.globalAlpha = clamp((random() * 0.85 + 0.3) * opacity);
      ctx.fillStyle =
        random() < 0.19 && dark ? "#ffd6a6" : dark ? "#ff7625" : "#ef4600";
      const size = random() > 0.95 ? 2.1 : 1.3;
      ctx.fillRect(u, v, size, size);
    }
  }
  ctx.globalAlpha = 1;
  for (let k = 0; k < 21000; k++) {
    ctx.fillStyle = random() < 0.54 ? "#ff7a221c" : "#ffd8b21a";
    ctx.fillRect(random() * 290 - 145, random() * 290 - 145, 1, 1);
  }
  const walls = labyrinth(index);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.translate(-2, 0);
  stroke(ctx, walls, 4, dark ? "#3909009e" : "#af370034");
  ctx.translate(2, 0);
  stroke(ctx, walls, 3, dark ? "#ff631989" : "#ee500052");
  stroke(ctx, walls, 1, dark ? "#ffba77ae" : "#a83d006e");
  ctx.restore();
  rect(0, 6);
  ctx.strokeStyle = "#ff924762";
  ctx.lineWidth = 0.75;
  ctx.stroke();
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      const a = s * 121,
        b = t * 121;
      line(a - 5, b, a + 5, b, "#ffb682");
      line(a, b - 4, a, b + 4, "#ffb682");
    }
  }
  ctx.restore();
}
function render() {
  const dark = document.documentElement.dataset.theme === "night";
  const guide = dark ? "#ffffff" : "#342a26";
  seed = 16;
  scouts.length = 0;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, W, H);
  for (let i = 24; i < W; i += 24) {
    for (let j = 12; j < H; j += 24) {
      ctx.fillStyle = guide + "30";
      ctx.fillRect(i, j, 1.1, 1.1);
    }
  }
  for (const x of [156, 375, 594]) {
    ctx.setLineDash([3, 5]);
    line(x, 0, x, H, guide + "33", 0.8);
    ctx.setLineDash([]);
    for (const y of [76, 528]) {
      line(x - 5, y, x + 5, y, guide + "88");
      line(x, y - 5, x, y + 5, guide + "88");
    }
  }
  for (const dy of [-205, -85, 85, 205]) {
    ctx.setLineDash([4, 5]);
    line(0, 302 + dy, W, 302 + dy, guide + "26", 0.8);
    ctx.setLineDash([]);
  }
  ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
  glow(ctx, [375, 302], 275, dark ? "#ff46007c" : "#ff560041");
  ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < 3; i++) plane(i, dark);
  ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
  // Feed a wide, scattered input into the first passage. The output
  // unbundles into straighter, evenly spaced channels.
  // Fine cross-light from the entire stream remains visible through the glass.
  glow(ctx, [375, 300], 224, dark ? "#ff4d0054" : "#ff600014");
  for (let i = 0; i < 108; i++) {
    const left = i % 2 === 0;
    const x = left ? random() * 150 : W - random() * 120;
    const y = 302 + (random() + random() - 1) * (left ? 180 : 116);
    const end = 290 + random() * 170;
    const track = ctx.createLinearGradient(x, 0, end, 0);
    track.addColorStop(0, "#ff520000");
    track.addColorStop(0.74, dark ? "#ff690980" : "#f0550036");
    track.addColorStop(1, "#ff620000");
    ctx.strokeStyle = track;
    ctx.lineWidth = random() * 0.7 + 0.25;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(
      left ? 235 : 550,
      y,
      left ? 240 : 490,
      302,
      end,
      302 + (y - 302) * 0.28,
    );
    ctx.stroke();
  }
  for (const [start, end] of gaps) {
    const [a, b] = start,
      [x, y] = end;
    const gradient = ctx.createLinearGradient(a, 0, x, 0);
    gradient.addColorStop(0, "#ff4a0020");
    gradient.addColorStop(0.5, dark ? "#ff882bbb" : "#ff560096");
    gradient.addColorStop(1, "#ff64002e");
    for (let j = 0; j < 55; j++) {
      const offset = random() + random() - 1;
      const dy = (a === 0 ? 145 : 22) * offset;
      const dy2 = (x === W ? 90 : 18) * offset;
      ctx.beginPath();
      ctx.moveTo(a, b + dy);
      ctx.bezierCurveTo(
        a + (x - a) * 0.53,
        b + dy,
        a + (x - a) * 0.47,
        y + dy2,
        x,
        y + dy2,
      );
      ctx.lineWidth = 0.3 + random() * 0.65;
      ctx.strokeStyle = gradient;
      ctx.stroke();
    }
  }
  for (let i = 0; i < 4800; i++) {
    const x = random() * W;
    const d = Math.abs(x - 378) / 378;
    const y = 302 + (random() + random() + random() - 1.5) * (52 + d * 167);
    const size = 0.6 + random() ** 6 * 3.85;
    ctx.globalAlpha = (0.1 + random() * 0.8) * (0.46 + d);
    ctx.fillStyle = dark && random() > 0.82 ? "#ffba72" : accent;
    if (random() < 0.18) ctx.fillRect(x, y, size * (random() * 7 + 2), 0.8);
    else ctx.fillRect(x, y, size, size);
  }
  ctx.globalAlpha = 1;
  for (const p of ports) glow(ctx, p, 76, dark ? "#ff5100ac" : "#ff600069");
  ctx.globalCompositeOperation = "source-over";
  ctx.lineJoin = ctx.lineCap = "round";
  stroke(ctx, inside.path, 8, dark ? "#78230888" : "#fb932b66");
  ctx.shadowColor = "#ff5000";
  ctx.shadowBlur = 14;
  stroke(ctx, inside.path, 4.6, dark ? "#ff5c00" : "#ff6319");
  stroke(ctx, inside.path, 1.65, dark ? "#ffbe70" : "#fff3ca");
  ctx.shadowBlur = 0;
  for (const point of ports) {
    const [x, y] = point;
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(0.72, -0.416, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fillStyle = dark ? "#983007" : "#fe7918";
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "#ffcf90";
    ctx.stroke();
    ctx.restore();
  }
}

const layers = routes.map((turns, i) => turns.map((p) => project(i, p)));
const ports = layers.flatMap((points) => [points[0], points.at(-1)]);
const points = [[0, ports[0][1]], ...layers.flat(), [W, ports.at(-1)[1]]];
const gaps = [
  [points[0], ports[0]],
  [ports[1], ports[2]],
  [ports[3], ports[4]],
  [ports[5], points.at(-1)],
];
// Measure in screen space so a packet travels at the same speed on a
// slanted corridor, a vertical run and a crossing between panes.
function track(nodes) {
  const path = new Path2D(),
    distances = [0];
  path.moveTo(...nodes[0]);
  for (let i = 1; i < nodes.length; i++) {
    const [x, y] = nodes[i],
      [u, v] = nodes[i - 1];
    path.lineTo(x, y);
    distances.push(distances[i - 1] + Math.hypot(x - u, y - v));
  }
  const length = distances.at(-1);
  function at(distance) {
    let i = 1;
    while (i < nodes.length - 1 && distance > distances[i]) i++;
    const t = clamp(
      (distance - distances[i - 1]) / (distances[i] - distances[i - 1]),
    );
    return nodes[i - 1].map((n, axis) => n + (nodes[i][axis] - n) * t);
  }
  return { path, distances, length, at };
}
const { path: thread, distances, length: routeLength, at } = track(points);
const inside = track(points.slice(1, -1));
const scouts = [];
render();
const packets = Array.from({ length: 110 }, () => [
  random() * routeLength,
  random() * 2 - 1,
  random() * 42 + 90,
  random() * 2 + 0.8,
]);
live.scale(2, 2);
live.lineJoin = live.lineCap = "round";
function draw(time) {
  live.clearRect(0, 0, W, H);
  const dark = document.documentElement.dataset.theme === "night";
  const loop = (time / 8.8 + 0.48) % 1;
  const period = routeLength + 96;
  const head = loop * period;
  const trail = 330;
  for (const { start, track } of scouts) {
    const d = (head - start) * 1.48;
    if (d <= 0 || d > track.length + 60) continue;
    live.save();
    live.globalAlpha = clamp((track.length + 60 - d) / 65);
    live.setLineDash([Math.min(d, 62), track.length + 100]);
    live.lineDashOffset = -Math.max(0, d - 62);
    stroke(live, track.path, 4, "#ff73085a");
    stroke(live, track.path, 1.6, dark ? "#ffdb89" : "#cd3900");
    const p = track.at(d);
    glow(live, p, 12, "#ff8d0099");
    live.fillStyle = dark ? "#ffefaf" : "#c73400";
    live.fillRect(p[0] - 1.6, p[1] - 1.6, 3.2, 3.2);
    live.restore();
  }
  live.save();
  // A full period includes the small gap outside the frame. Wrap the
  // trailing dash as the next packet enters, without cutting off its tail.
  live.setLineDash([trail, period - trail]);
  live.lineDashOffset = trail - head;
  stroke(live, thread, 5, "#ffae4159");
  stroke(live, thread, 2.7, dark ? "#fff5bf" : "#b63200");
  live.restore();
  for (const [start, offset, speed, size] of packets) {
    const d = (start + time * speed) % routeLength;
    const [x, y] = at(d);
    const [a, b] = at(Math.max(0, d - size * 4));
    const spread =
      2 +
      130 * clamp((ports[0][0] - x) / 182) ** 1.5 +
      88 * clamp((x - ports[5][0]) / 190) ** 1.5;
    live.beginPath();
    live.moveTo(a, b + offset * spread);
    live.lineTo(x, y + offset * spread);
    live.strokeStyle = dark ? "#ffc36799" : "#ba390090";
    live.lineWidth = 1.3;
    live.stroke();
    live.fillStyle = dark ? "#fffbd9" : "#bd3500";
    live.fillRect(x - size / 2, y + offset * spread - size / 2, size, size);
  }
  const lead = head < routeLength ? at(head) : null;
  if (lead) glow(live, lead, 34, "#ff9000ff");
  for (const port of ports) {
    const d = head - distances[points.indexOf(port)];
    const power = clamp(1 - Math.abs(d - 55) / 145);
    const [x, y] = port;
    glow(live, port, 15 + power * 34, dark ? "#ff9500b5" : "#ff8f2455");
    if (power > 0) {
      live.save();
      live.translate(x, y);
      live.transform(0.72, -0.416, 0, 1, 0, 0);
      live.beginPath();
      live.arc(0, 0, 9 + 8 * clamp(d / 175), 0, 2 * Math.PI);
      live.globalAlpha = power;
      live.lineWidth = 2;
      live.strokeStyle = dark ? "#fffcca" : "#ca3300";
      live.stroke();
      live.restore();
    }
    live.fillStyle = dark ? "#fff8ce" : "#fff9ef";
    live.fillRect(x - 2 - power, y - 2 - power, 4 + 2 * power, 4 + 2 * power);
  }
  if (lead) {
    live.fillStyle = "#fff";
    live.beginPath();
    live.arc(...lead, 4, 0, 2 * Math.PI);
    live.fill();
  }
}
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let visible = false,
  elapsed = 0,
  frame;
function play() {
  cancelAnimationFrame(frame);
  if (reduce.matches) elapsed = 0;
  draw(elapsed);
  if (reduce.matches || !visible || document.hidden) return;
  const start = performance.now() / 1000 - elapsed;
  function tick(now) {
    elapsed = now / 1000 - start;
    draw(elapsed);
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}
new MutationObserver(() => {
  render();
  play();
}).observe(document.documentElement, { attributeFilter: ["data-theme"] });
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  play();
}).observe(base);
reduce.addEventListener("change", play);
document.addEventListener("visibilitychange", play);
play();
