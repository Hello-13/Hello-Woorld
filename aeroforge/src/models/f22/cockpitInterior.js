// F-22A cockpit interior: tub, consoles and their control panels, the instrument panel with its six colour
// displays, HUD, pedals, side-stick and throttles. Built in cockpit.js's block coordinates (see COCKPIT_SHIFT).
// The panel layout follows published photographs: ICP and two up-front displays under the HUD, the 8 in primary
// display in the middle, a secondary either side and one low between the knees. Symbology is generic.

import * as THREE from 'three';
import { Kit, plateYZ, turned, chamferBox, screw } from '../../engine/kit.js';
import { F } from './materials.js';
import { plateXY } from './hardware.js';

const HALF_PI = Math.PI / 2;

// ------------------------------------------------------------------------------- display pages
const screens = new Map();
function screenMaterial(key, w, h, draw) {
  if (screens.has(key)) return screens.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#020607'; g.fillRect(0, 0, w, h);
  g.lineCap = 'round'; g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  const m = new THREE.MeshStandardMaterial({ color: 0x050708, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.95, roughness: 0.18, metalness: 0 });
  m.name = `f22.screen.${key}`;
  screens.set(key, m);
  return m;
}
const GREEN = '#58e08a', CYAN = '#5cc8ea', AMBER = '#f0b040', RED = '#ff5a48', DIM = '#1f5a44', WHITE = '#dfe8e4';
const line = (g, pts, col, lw = 2, close) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); g.stroke(); };
const text = (g, s, x, y, col, px = 20, al = 'center') => { g.fillStyle = col; g.font = `500 ${px}px "IBM Plex Mono", ui-monospace, monospace`; g.textAlign = al; g.fillText(s, x, y); };
const bezelText = (g, w, h, top, bot) => { top.forEach((s, i) => text(g, s, (w * (i + 0.5)) / top.length, 18, WHITE, 17)); bot.forEach((s, i) => text(g, s, (w * (i + 0.5)) / bot.length, h - 16, WHITE, 17)); };

const PAGES = {
  // primary: god's-eye tactical plot, own-ship low centre, range rings, route, friendly circles and hostile triangles
  tactical: (g, w, h) => {
    const x = w / 2, y = h * 0.68;
    for (const r of [0.18, 0.36, 0.54]) { g.strokeStyle = DIM; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * w, 0, 7); g.stroke(); }
    for (let a = 0; a < 36; a++) { const t = (a / 36) * Math.PI * 2, r0 = 0.54 * w, r1 = r0 - (a % 3 ? 8 : 16); line(g, [[x + r0 * Math.cos(t), y + r0 * Math.sin(t)], [x + r1 * Math.cos(t), y + r1 * Math.sin(t)]], DIM); }
    line(g, [[x, y], [x + 60, y - 170], [x - 50, y - 330], [x + 120, y - 430]], CYAN, 3);
    for (const [px, py] of [[60, -170], [-50, -330]]) { g.fillStyle = '#020607'; g.strokeStyle = CYAN; g.beginPath(); g.arc(x + px, y + py, 9, 0, 7); g.fill(); g.stroke(); }
    line(g, [[x - 200, y - 300], [x, y], [x + 200, y - 300]], '#17455a', 2);
    for (const [px, py, a] of [[-120, 60, 0], [130, 70, 0], [-210, -80, 0.2]]) { g.strokeStyle = GREEN; g.lineWidth = 3; g.beginPath(); g.arc(x + px, y + py, 11, 0, 7); g.stroke(); line(g, [[x + px, y + py - 11], [x + px + a * 60, y + py - 36]], GREEN, 3); }
    for (const [px, py] of [[90, -330], [150, -350], [-140, -290]]) { const X = x + px, Y = y + py; g.fillStyle = RED; g.beginPath(); g.moveTo(X, Y - 13); g.lineTo(X + 12, Y + 9); g.lineTo(X - 12, Y + 9); g.fill(); line(g, [[X, Y + 9], [X - 8, Y + 40]], RED, 3); }
    line(g, [[x, y - 17], [x + 11, y + 13], [x, y + 6], [x - 11, y + 13]], WHITE, 3, true);
    text(g, '40', x + 0.36 * w * 0.72, y - 0.36 * w * 0.72, GREEN, 18); text(g, 'HDG 274', 64, 52, GREEN, 18); text(g, 'RNG 80', w - 58, 52, GREEN, 18);
    bezelText(g, w, h, ['SIT', 'MAP', 'NAV', 'TGT', 'DCL'], ['FCR', 'EW', 'CNI', 'SMS', 'MENU']);
  },
  // left: stores — the bays from above
  stores: (g, w, h) => {
    line(g, [[w / 2, 40], [w * 0.56, 130], [w * 0.62, 210], [w * 0.93, 330], [w * 0.93, 370], [w * 0.64, 390], [w * 0.7, 470], [w * 0.55, 470], [w / 2, 440], [w * 0.45, 470], [w * 0.3, 470], [w * 0.36, 390], [w * 0.07, 370], [w * 0.07, 330], [w * 0.38, 210], [w * 0.44, 130]], DIM, 3, true);
    for (let i = 0; i < 6; i++) { const X = w / 2 + (i - 2.5) * 27; line(g, [[X, 250], [X, 345]], i === 3 ? AMBER : GREEN, 7); line(g, [[X - 7, 340], [X + 7, 340]], i === 3 ? AMBER : GREEN, 3); }
    for (const s of [-1, 1]) { const X = w / 2 + s * 105; line(g, [[X, 262], [X, 335]], CYAN, 6); text(g, '9X', X, 356, CYAN, 16); }
    text(g, '120C', w / 2, 372, GREEN, 18); text(g, 'GUN 480', 70, 70, GREEN, 18); text(g, 'ARM', w - 52, 70, AMBER, 20);
    bezelText(g, w, h, ['A-A', 'A-G', 'JETT', 'BIT'], ['SIM', 'BAY', 'GUN', 'MENU']);
  },
  // right: engines — twin gauges and bars
  engine: (g, w, h) => {
    for (const s of [0, 1]) {
      const x = w * (0.27 + 0.46 * s);
      for (const [y, v, lab, col] of [[150, 0.78, 'N2 %', GREEN], [330, 0.62, 'FTIT', CYAN]]) {
        g.strokeStyle = DIM; g.lineWidth = 12; g.beginPath(); g.arc(x, y, 62, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
        g.strokeStyle = col; g.beginPath(); g.arc(x, y, 62, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * v)); g.stroke();
        text(g, lab === 'FTIT' ? '742' : '81', x, y, WHITE, 30); text(g, lab, x, y + 40, col, 17);
      }
    }
    for (let i = 0; i < 6; i++) { g.fillStyle = DIM; g.fillRect(w * 0.12 + i * w * 0.135, 420, 30, 48); g.fillStyle = i === 4 ? AMBER : GREEN; const v = [0.7, 0.72, 0.5, 0.52, 0.86, 0.6][i]; g.fillRect(w * 0.12 + i * w * 0.135, 420 + 48 * (1 - v), 30, 48 * v); }
    bezelText(g, w, h, ['ENG', 'FUEL', 'HYD', 'ELEC'], ['ECS', 'FLCS', 'CHK', 'MENU']);
  },
  // low centre: checklist
  checklist: (g, w, h) => {
    text(g, 'BEFORE TAKEOFF', w / 2, 60, CYAN, 26);
    ['CANOPY .......... LOCK', 'SEAT ............. ARM', 'FLT CONTROLS ... CHECK', 'TRIM .......... T/O SET', 'STORES ......... SAFE', 'IFF .............. SET', 'LIGHTS ...... AS REQD', 'BRAKES ......... HOLD'].forEach((s, i) => { text(g, s, 44, 115 + i * 42, i < 5 ? GREEN : WHITE, 22, 'left'); if (i < 5) line(g, [[w - 52, 115 + i * 42], [w - 44, 124 + i * 42], [w - 28, 104 + i * 42]], GREEN, 4); });
    bezelText(g, w, h, ['PAGE', 'NORM', 'EMER', 'UTIL'], ['PREV', 'NEXT', 'RST', 'MENU']);
  },
  // up-front displays: cautions / CNI, and the standby attitude with fuel
  cni: (g, w, h) => { [['U1', '251.000'], ['V2', '121.500'], ['IFF', 'M3 4C'], ['TCN', '043X'], ['ILS', '109.3']].forEach(([a, b], i) => { text(g, a, 28, 42 + i * 48, CYAN, 28, 'left'); text(g, b, w - 24, 42 + i * 48, GREEN, 30, 'right'); }); },
  standby: (g, w, h) => {
    g.fillStyle = '#1b5f93'; g.fillRect(60, 20, w - 120, h / 2 - 20); g.fillStyle = '#6b4424'; g.fillRect(60, h / 2, w - 120, h / 2 - 20);
    line(g, [[60, h / 2], [w - 60, h / 2]], WHITE, 3);
    for (const k of [-2, -1, 1, 2]) line(g, [[w / 2 - (k % 2 ? 22 : 40), h / 2 + k * 28], [w / 2 + (k % 2 ? 22 : 40), h / 2 + k * 28]], WHITE, 2);
    line(g, [[w / 2 - 70, h / 2], [w / 2 - 25, h / 2], [w / 2, h / 2 + 16], [w / 2 + 25, h / 2], [w / 2 + 70, h / 2]], AMBER, 6);
    text(g, '350', 30, h / 2, GREEN, 24); text(g, '290', w - 30, h / 2, GREEN, 24); text(g, '18.2', w / 2, h - 34, WHITE, 24);
  },
};
export const screen = (page) => screenMaterial(page, page === 'cni' || page === 'standby' ? 360 : 512, page === 'cni' || page === 'standby' ? 270 : 512, PAGES[page]);

// ------------------------------------------------------------------------------- controls
/** Rotary knob on y = 0. */
const knob = (r = 0.008, h = 0.012) => turned([[0, r * 1.25], [0.002, r * 1.25], [0.002, r], [h, r * 0.86], [h, 0]], 18).rotateZ(HALF_PI);
/** Bat-handle toggle on y = 0. */
const toggle = (lean = 0.35) => turned([[0, 0.0045], [0.003, 0.0045], [0.003, 0.0018], [0.015, 0.0028], [0.017, 0.0015], [0.017, 0]], 10).rotateZ(HALF_PI + lean);

/** A console control panel, l × w on y = 0 (long side fore–aft): edge-lit plate, quarter-turn fasteners and a grid of
 *  controls, `spec` a list of rows of k (knob), K (large knob), t (toggle), b (lit button), g (guarded switch), '.' (blank). */
function controlPanel(k, x, y, z, rot, l, w, spec) {
  k.at(x, y, z, rot, () => {
    k.box('panelFace', l - 0.003, 0.006, w - 0.003, [0, 0.003, 0], null, 0.0012);
    k.bolts('steel', [[l / 2 - 0.007, 0.006, w / 2 - 0.007], [l / 2 - 0.007, 0.006, -w / 2 + 0.007], [-l / 2 + 0.007, 0.006, w / 2 - 0.007], [-l / 2 + 0.007, 0.006, -w / 2 + 0.007]], 0.003, 'y', screw);
    spec.forEach((row, i) => [...row].forEach((c, j) => {
      const p = [l / 2 - (l * (i + 0.5)) / spec.length, 0.006, -w / 2 + (w * (j + 0.5)) / row.length];
      if (c === 'k') k.add('black', knob(), p);
      if (c === 'K') { k.add('black', knob(0.0125, 0.016), p); k.box('label', 0.0025, 0.0008, 0.010, [p[0] + 0.004, 0.0222, p[2]], [0, HALF_PI, 0], 0.0002); }
      if (c === 't') { k.add('steel', toggle(((i + j) % 2 ? 1 : -1) * 0.35), p); }
      if (c === 'b') { k.box('black', 0.015, 0.006, 0.015, [p[0], 0.008, p[2]], null, 0.001); k.box((i * 3 + j) % 5 ? 'displayAmber' : 'lampGreen', 0.0115, 0.0015, 0.0115, [p[0], 0.0114, p[2]], null, 0.0004); }
      if (c === 'g') { k.box('red', 0.026, 0.009, 0.012, [p[0], 0.011, p[2]], [0, 0, 0.12], 0.002); }
      // engraved legend under each control
      if (c !== '.') k.box('label', 0.0022, 0.0003, 0.012, [p[0] - 0.0135, 0.0061, p[2]], null, 0.0001);
    }));
  });
}

export function buildInterior(ctx) {
  const { P, X, slopedBox, sillB, PANEL_S, PANEL_TILT, SEAT_S } = ctx;
  const K = (fn) => { const k = new Kit(F); fn(k); return k.meshes(); };

  // ---------------------------------------------------------------- tub
  P('Cockpit tub & floor', {
    system: 'Crew systems', material: 'Machined aluminium pressure floor on beams, stiffened sides, insulation blankets', mass: 85,
    explode: [0, 0.85, 0],
    desc: 'The pressurised single-seat cockpit between the forward and aft pressure bulkheads, with the nose-gear well under its floor; pressure and conditioned air come from the environmental control system. The floor carries cabin pressure (about a third of an atmosphere at altitude), so it stands on closely spaced beams.',
  }, K((k) => {
    const fx = X(5.67);
    k.box('panelFace', 2.44, 0.004, 0.9, [fx, -0.031, 0], null, 0.001); k.box('primer', 2.44, 0.004, 0.9, [fx, -0.0352, 0], null, 0.001);
    for (let i = 0; i <= 12; i++) k.box('primer', 0.01, 0.034, 0.9, [X(4.47 + i * 0.2), -0.053, 0], null, 0.001);
    for (const z of [-0.3, -0.1, 0.1, 0.3]) k.box('primer', 2.42, 0.026, 0.006, [fx, -0.05, z], null, 0.001);
    k.box('black', 0.52, 0.004, 0.34, [X(5.02), -0.029, 0], null, 0.001);                                  // heel plate
    for (let i = 0; i < 9; i++) k.box('steel', 0.006, 0.003, 0.3, [X(4.82 + i * 0.05), -0.0265, 0], null, 0.0008);
    for (const s of [1, -1]) {
      k.add('primer', slopedBox(4.66, 6.81, -0.03, sillB(4.66) - 0.05, -0.03, sillB(6.5) - 0.05, s * 0.481, 0.005));
      // side frames and two stringers, with quilted insulation between
      for (let i = 0; i < 9; i++) { const sb = 4.72 + i * 0.252, h = sillB(Math.min(sb, 6.5)) - 0.03; k.box('panelFace', 0.014, h, 0.022, [X(sb), h / 2 - 0.03, s * 0.468], null, 0.001); if (i < 8) for (let r = 0; r < 2; r++) k.box('blanket', 0.225, h * 0.44, 0.012, [X(sb + 0.126), h * (0.24 + 0.47 * r) - 0.02, s * 0.472], null, 0.005); }
      k.tube('harness', [[X(4.75), 0.04, s * 0.455], [X(5.4), 0.035, s * 0.455], [X(6.1), 0.05, s * 0.455], [X(6.75), 0.06, s * 0.45]], 0.009, 8);
      k.tube('fibre', [[X(4.75), 0.065, s * 0.455], [X(5.6), 0.06, s * 0.455], [X(6.75), 0.09, s * 0.45]], 0.005, 8);
    }
    // aft wall: pocketed web
    const pk = [];
    for (let r = 0; r < 3; r++) for (let c = -2; c <= 2; c++) pk.push([[c * 0.17 - 0.07, 0.0 + r * 0.16], [c * 0.17 + 0.07, 0.0 + r * 0.16], [c * 0.17 + 0.07, 0.13 + r * 0.16], [c * 0.17 - 0.07, 0.13 + r * 0.16]]);
    k.add('panelFace', plateYZ([[-0.45, -0.05], [0.45, -0.05], [0.45, 0.47], [-0.45, 0.47]], pk, 0.022, 0.001), [X(6.88), 0, 0]);
    k.box('panelFace', 0.004, 0.52, 0.9, [X(6.893), 0.21, 0], null, 0.001);
  }));

  // ---------------------------------------------------------------- consoles
  const LAYOUT = { '1': [[['kKt', 0.16], ['bbb', 0.13], ['tKt', 0.15], ['kkk', 0.12], ['gtg', 0.13], ['bKb', 0.15]]], '-1': [[['bbb', 0.12], ['tgt', 0.14], ['KtK', 0.17], ['ktk', 0.13], ['bbb', 0.12], ['tkt', 0.14]]] };
  for (const s of [1, -1]) {
    const yT = (sb) => Math.min(0.5, sillB(sb) - 0.23);
    P(`${s > 0 ? 'Right' : 'Left'} console`, {
      system: 'Crew systems', material: 'Composite console, edge-lit control panels on quarter-turn fasteners', mass: 18,
      explode: [0, 1.15, 0.75 * s],
      desc: s > 0
        ? 'Right-hand console: the side-stick at its forward end, with panels behind it for lights, oxygen and environmental controls. Each panel lifts out on four quarter-turn fasteners (panel layout representative).'
        : 'Left-hand console: the throttles at its forward end, with panels for engine start, fuel, the landing gear and the canopy. Each panel lifts out on four quarter-turn fasteners (panel layout representative).',
    }, K((k) => {
      k.add('panel', slopedBox(5.02, 6.22, -0.03, 0.285, -0.03, yT(6.22) - 0.005, s * 0.39, 0.13));
      k.box('panel', 1.2, 0.012, 0.008, [X(5.62), (0.285 + yT(6.22)) / 2 + 0.002, s * 0.327], [0, 0, -Math.atan2(yT(6.22) - 0.285, 1.2)], 0.002);
      // side panels: framed kick panels on quarter-turn screws (one louvred for cooling air), a scuff rail along the floor,
      // and on the hidden outboard side the box's stiffeners and wire loom
      const yS = (sb) => 0.285 + ((yT(6.22) - 0.29) * (sb - 5.02)) / 1.2;
      for (const [a, b, vent] of [[5.05, 5.42, 0], [5.44, 5.82, 1], [5.84, 6.19, 0]]) {
        const h0 = yS(a) - 0.022, h1 = yS(b) - 0.022, zi = s * 0.3235, out = plateXY([[X(a), 0.0], [X(b), 0.0], [X(b), h1], [X(a), h0]], [[[X(a) - 0.012, 0.012], [X(b) + 0.012, 0.012], [X(b) + 0.012, h1 - 0.012], [X(a) - 0.012, h0 - 0.012]]], 0.003, 0.0008);
        k.add('panelFace', out, [0, 0, zi]);
        k.bolts('steel', [[a + 0.006, 0.006], [b - 0.006, 0.006], [a + 0.006, h0 - 0.006], [b - 0.006, h1 - 0.006], [(a + b) / 2, 0.006], [(a + b) / 2, (h0 + h1) / 2 - 0.006], [a + 0.006, h0 / 2], [b - 0.006, h1 / 2]].map(([q, y]) => [X(q), y, zi - s * 0.0014]), 0.0032, s > 0 ? '-z' : 'z', screw);
        if (vent) for (let i = 0; i < 9; i++) k.box('black', 0.2, 0.007, 0.004, [X((a + b) / 2), 0.045 + i * 0.013, zi + s * 0.0005], [-s * 0.5, 0, 0], 0.001);
        else k.box('label', 0.05, 0.014, 0.0008, [X(b - 0.06), h1 * 0.72, zi], null, 0.0002);
      }
      k.box('steel', 1.18, 0.012, 0.003, [X(5.62), -0.018, s * 0.3235], null, 0.0008);
      for (let i = 0; i < 6; i++) { const q = 5.08 + i * 0.216, h = yS(q) - 0.01; k.box('panelFace', 0.012, h, 0.01, [X(q), h / 2, s * 0.457], null, 0.002); }
      k.box('panelFace', 1.18, 0.012, 0.01, [X(5.62), 0.12, s * 0.457], null, 0.002);
      k.tube('harness', [[X(5.06), 0.15, s * 0.46], [X(5.4), 0.145, s * 0.46], [X(5.8), 0.155, s * 0.46], [X(6.19), 0.15, s * 0.46]], 0.007, 8);
      const lean = -Math.atan2(yT(6.22) - 0.285, 1.2), y0 = (sb) => 0.285 + ((yT(6.22) - 0.29) * (sb - 5.02)) / 1.2;
      let sb = 5.44;
      for (const [row, len] of LAYOUT[s][0]) {
        if (sb + len > 6.2) break;
        controlPanel(k, X(sb + len / 2), y0(sb + len / 2) + 0.001, s * 0.39, [0, 0, lean], len, 0.12, len > 0.14 ? [row, [...row].reverse().join('')] : [row]);
        sb += len;
      }
      for (let i = 0; i < 3; i++) k.connector([X(5.3 + i * 0.3), 0.1, s * 0.325], 0.01, { rot: [0, s * HALF_PI, 0], cable: 0.02, wire: 'harness' });
    }));
  }

  // ---------------------------------------------------------------- instrument panel; frame with +x out toward the pilot, y up the face
  const onFace = (k, fn) => k.at(X(PANEL_S), 0.35, 0, [0, Math.PI, -PANEL_TILT], fn);
  const FACE = 0.03;
  const bezel = (k, y, z, w, h, sw, sh, keys) => {
    // bezel ring round a screen opening, keys along each edge, four screws
    k.add('panelFace', plateYZ([[z - w / 2, y - h / 2], [z + w / 2, y - h / 2], [z + w / 2, y + h / 2], [z - w / 2, y + h / 2]], [[[z - sw / 2, y - sh / 2], [z + sw / 2, y - sh / 2], [z + sw / 2, y + sh / 2], [z - sw / 2, y + sh / 2]]], 0.016, 0.002), [FACE + 0.008, 0, 0]);
    k.box('black', 0.075, h * 0.92, w * 0.92, [-0.045, y, z], null, 0.004);                                  // the unit's chassis behind the panel
    k.fins('anodised', h * 0.7, 0.008, w * 0.7, 9, [-0.082, y, z], [0, 0, HALF_PI]);
    if (keys) for (let i = 0; i < keys; i++) { const t = (i + 0.5) / keys - 0.5; for (const [yy, zz] of [[y + h / 2 - (h - sh) / 4, z + t * sw], [y - h / 2 + (h - sh) / 4, z + t * sw], [y + t * sh, z + w / 2 - (w - sw) / 4], [y + t * sh, z - w / 2 + (w - sw) / 4]]) k.box('boxLight', 0.006, 0.0085, 0.0085, [FACE + 0.018, yy, zz], null, 0.001); }
    k.bolts('steel', [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [FACE + 0.016, y + a * (h / 2 - 0.006), z + b * (w / 2 - 0.006)]), 0.0025, 'x', screw);
  };
  /** The lit face of a display: a plane at the panel face carrying its page (rows of [page, y, z, w, h]). */
  const faces = (list) => list.map(([page, y, z, w, h]) => {
    const g = new THREE.PlaneGeometry(w, h).rotateY(HALF_PI).translate(FACE + 0.006, y, z);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, Math.PI, -PANEL_TILT, 'YZX')).setPosition(X(PANEL_S), 0.35, 0));
    const m = new THREE.Mesh(g, screen(page)); m.castShadow = false; return m;
  });

  P('Instrument panel & glare shield', {
    system: 'Crew systems', material: 'Machined aluminium panel and tray, anti-glare coaming', mass: 30,
    explode: [0.6, 1.2, 0],
    desc: 'Carries the four multifunction displays and the integrated control panel. There are no round dials: the two up-front displays double as the standby flight instruments and fuel gauge. Each display is a sealed unit that slides out of the panel on its own rails.',
  }, K((k) => {
    onFace(k, () => {
      const cut = (y, z, w, h) => [[z - w / 2, y - h / 2], [z + w / 2, y - h / 2], [z + w / 2, y + h / 2], [z - w / 2, y + h / 2]];
      const wid = 0.33;
      k.add('panel', plateYZ([[-wid, -0.13], [-0.2, -0.21], [0.2, -0.21], [wid, -0.13], [wid, 0.17], [0.27, 0.21], [-0.27, 0.21], [-wid, 0.17]],
        [cut(-0.02, 0, 0.214, 0.214), cut(-0.04, 0.235, 0.172, 0.172), cut(-0.04, -0.235, 0.172, 0.172), cut(0.145, 0, 0.21, 0.08), cut(0.147, 0.17, 0.094, 0.07), cut(0.147, -0.17, 0.094, 0.07)], 0.014, 0.0015), [FACE - 0.007, 0, 0]);
      for (const z of [-0.12, 0.12]) k.box('machined', 0.16, 0.012, 0.012, [-0.06, -0.135, z], null, 0.002);
      for (const [y, z] of [[0.19, 0.24], [0.19, -0.24], [-0.12, 0.31], [-0.12, -0.31], [0.15, 0.31], [0.15, -0.31]]) k.bolts('steel', [[FACE, y, z]], 0.004, 'x', screw);
      for (const s of [1, -1]) { k.box('panelFace', 0.01, 0.06, 0.05, [FACE + 0.003, 0.09, s * 0.292], null, 0.002); k.add('black', knob(0.009, 0.014).rotateZ(-HALF_PI), [FACE + 0.008, 0.1, s * 0.292]); k.add('steel', toggle().rotateZ(-HALF_PI), [FACE + 0.008, 0.075, s * 0.292]); }
      // pedestal between the knees
      k.box('panel', 0.05, 0.2, 0.2, [0.0, -0.29, 0], null, 0.006);
    });
    // coaming: curved hood, matt, with a stitched rim
    const n = 14;
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n - 0.5) * 1.9, r = 0.345; k.box('leather', 0.35, 0.012, 0.052, [X(4.72), 0.565 - 0.09 * (1 - Math.cos(a)) , r * Math.sin(a)], [a * 0.52, 0, 0], 0.003); }
  }));

  P('Integrated control panel & up-front displays', {
    system: 'Crew systems', material: 'Keypad panel, two 3 × 4 in colour LCDs', mass: 6,
    explode: [0.95, 1.5, 0],
    desc: 'Under the HUD, the integrated control panel (ICP) is the keypad for communication, navigation and autopilot entries. The two 3 × 4 in up-front displays beside it show cautions, warnings and CNI data, and double as the standby flight instruments and fuel gauge.',
  }, [...K((k) => onFace(k, () => {
    k.box('panelFace', 0.045, 0.088, 0.218, [FACE + 0.006, 0.147, 0], null, 0.004);
    const glyph = 'bbbbb';
    for (let r = 0; r < 3; r++) for (let c = 0; c < glyph.length; c++) { const y = 0.121 + r * 0.021, z = -0.064 + c * 0.032; k.box('boxLight', 0.009, 0.015, 0.022, [FACE + 0.031, y, z], null, 0.002); k.box('label', 0.0006, 0.007, 0.007, [FACE + 0.0358, y, z], null, 0.0002); }
    for (const z of [-0.093, 0.093]) k.add('black', knob(0.009, 0.014).rotateZ(-HALF_PI), [FACE + 0.028, 0.147, z]);
    k.box('black', 0.002, 0.012, 0.12, [FACE + 0.0295, 0.184, 0], null, 0.0005);
    bezel(k, 0.147, 0.17, 0.122, 0.09, 0.094, 0.07, 0); bezel(k, 0.147, -0.17, 0.122, 0.09, 0.094, 0.07, 0);
  })), ...faces([['cni', 0.147, 0.17, 0.094, 0.07], ['standby', 0.147, -0.17, 0.094, 0.07]])]);

  P('Primary multifunction display', {
    system: 'Crew systems', material: '8 × 8 in colour active-matrix LCD in a sealed, conduction-cooled chassis', mass: 9,
    explode: [1.25, 1.2, 0],
    desc: 'The 8 × 8 in primary display under the ICP shows the fused tactical situation from every sensor: tracks, not raw radar returns, which is what sensor fusion means for the pilot. Friendly aircraft are drawn as circles, hostile ones as triangles, so shape carries the meaning as well as colour (page shown is representative).',
  }, [...K((k) => onFace(k, () => bezel(k, -0.02, 0, 0.246, 0.246, 0.203, 0.203, 5))), ...faces([['tactical', -0.02, 0, 0.203, 0.203]])]);

  P('Secondary multifunction displays', {
    system: 'Crew systems', material: 'Three 6.25 × 6.25 in colour LCDs', mass: 15, count: 3,
    explode: [1.25, 0.85, 0],
    desc: 'Three 6.25 × 6.25 in displays around the primary one (left, right, and low in the centre between the knees) show stores, engines and checklists; with the two up-front displays and the PMFD that makes six colour LCDs (pages shown are representative).',
  }, [...K((k) => onFace(k, () => { for (const [y, z] of [[-0.04, 0.235], [-0.04, -0.235], [-0.285, 0]]) bezel(k, y, z, 0.196, 0.196, 0.159, 0.159, 5); })),
    ...faces([['stores', -0.04, 0.235, 0.159, 0.159], ['engine', -0.04, -0.235, 0.159, 0.159], ['checklist', -0.285, 0, 0.159, 0.159]])]);

  P('Rudder pedals', {
    system: 'Crew systems', material: 'Aluminium pedals on adjustable rails, toe brakes', mass: 6,
    explode: [0.9, 0.65, 0],
    desc: 'Yaw and toe-brake inputs go to the vehicle-management computers as electrical signals; the pedals adjust fore and aft to the pilot’s leg length.',
  }, K((k) => {
    for (const s of [1, -1]) k.at(X(4.78), 0.08, s * 0.17, [0, 0, 0.35], () => {
      k.add('machined', plateYZ([[-0.048, -0.09], [0.048, -0.09], [0.052, 0.09], [0.035, 0.11], [-0.035, 0.11], [-0.052, 0.09]], [-0.05, 0, 0.05].map((y) => [[-0.03, y - 0.017], [0.03, y - 0.017], [0.03, y + 0.017], [-0.03, y + 0.017]]), 0.012, 0.0015));
      for (let i = 0; i < 7; i++) k.box('black', 0.005, 0.004, 0.084, [-0.008, -0.08 + i * 0.028, 0], null, 0.001);
      k.drum('steel', 0.008, 0.12, [0.012, -0.085, 0], [0, HALF_PI, 0]);
      for (const z of [-0.05, 0.05]) k.box('machined', 0.018, 0.15, 0.008, [0.03, -0.1, z], [0, 0, -0.4], 0.002);
      k.drum('steel', 0.007, 0.09, [0.05, 0.03, 0]);
    });
    for (const s of [1, -1]) { k.box('machined', 0.28, 0.016, 0.02, [X(4.74), -0.018, s * 0.17], null, 0.002); k.box('machined', 0.28, 0.006, 0.044, [X(4.74), -0.027, s * 0.17], null, 0.001); }
    k.drum('steel', 0.009, 0.36, [X(4.7), 0.0, 0], [0, HALF_PI, 0]);
    k.at(X(4.6), 0.0, 0, () => k.lru(0.12, 0.07, 0.09, { conns: 2, handles: 0, fins: null, cable: 0.02 }));     // position-sensor and adjuster unit
  }));

  // ---------------------------------------------------------------- hands on throttle and stick
  const sS = SEAT_S - 0.43;
  P('Side-stick controller', {
    system: 'Crew systems', material: 'Force-sensing grip with switches', mass: 3,
    explode: [0, 1.6, 0.4],
    desc: 'A right-hand side-stick that barely moves: it senses the pilot’s force and sends commands to the flight-control computers, with buttons for weapons and sensors under the fingers (hands on throttle and stick, HOTAS).',
  }, K((k) => k.at(X(sS), 0.29, 0.4, () => {
    k.box('panelFace', 0.12, 0.012, 0.1, [0, 0.006, 0], null, 0.003);
    k.add('black', turned([[0.01, 0.034], [0.018, 0.03], [0.022, 0.034], [0.03, 0.028], [0.034, 0.031], [0.044, 0.022], [0.05, 0.02]]).rotateZ(HALF_PI));
    // grip: stacked, forward-raked sections
    const sec = [[0.045, 0.02, 0.017], [0.07, 0.024, 0.019], [0.095, 0.022, 0.018], [0.12, 0.023, 0.019], [0.145, 0.026, 0.021], [0.17, 0.028, 0.024], [0.186, 0.022, 0.018]];
    k.add('black', gripGeometry(sec, 0.16));
    k.box('black', 0.05, 0.012, 0.055, [0.004, 0.056, 0.006], [0, 0, -0.12], 0.005);                          // hand rest
    k.add('red', knob(0.0055, 0.006), [-0.004 + 0.02, 0.187, 0.007]);
    k.add('steel', knob(0.007, 0.01), [0.004, 0.187, -0.008]);
    k.add('steel', knob(0.005, 0.007), [-0.012 + 0.004, 0.185, 0.01]);
    k.box('red', 0.008, 0.024, 0.008, [0.046, 0.14, 0], [0, 0, 0.25], 0.002);                                 // trigger
  })));
  const tS = SEAT_S - 0.32;
  P('Throttles', {
    system: 'Crew systems', material: 'Twin throttle grips in a detented quadrant', mass: 4,
    explode: [0, 1.6, -0.4],
    desc: 'Two throttles on the left console, one per F119. Pushing past the military-power detent lights the afterburners; radio, sensor and countermeasure switches sit under the fingers.',
  }, K((k) => k.at(X(tS), 0.29, -0.4, () => {
    k.box('panelFace', 0.3, 0.02, 0.125, [0, 0.01, 0], null, 0.004);
    for (const z of [-0.03, 0.03]) k.box('black', 0.24, 0.003, 0.008, [0, 0.0205, z], null, 0.0005);
    for (const s of [1, -1]) k.at(0.02, 0.02, s * 0.03, [0, 0, -0.25], () => {
      k.box('machined', 0.016, 0.08, 0.006, [0, 0.035, 0], null, 0.0015);
      k.at(0, 0.09, s * 0.004, () => { k.box('black', 0.07, 0.036, 0.05, [0, 0, 0], null, 0.012); k.box('black', 0.04, 0.02, 0.05, [0.03, -0.012, 0], [0, 0, -0.4], 0.007); });
      k.add('steel', knob(0.0055, 0.007), [0.014, 0.108, s * 0.012]); k.add('boxLight', knob(0.004, 0.006), [-0.014, 0.108, s * 0.01]);
      if (s < 0) { k.box('boxLight', 0.012, 0.006, 0.012, [0.0, 0.098, -0.03], null, 0.002); k.add('steel', knob(0.004, 0.006).rotateX(-HALF_PI), [0.02, 0.092, -0.029]); }
    });
  })));

  // ---------------------------------------------------------------- HUD
  P('Head-up display', {
    system: 'Crew systems', material: 'Projector unit under a holographic combiner glass, colour video camera', mass: 16,
    explode: [0.7, 1.75, 0],
    desc: 'A wide-field-of-view monochrome HUD that serves as a primary flight instrument: symbols focused at infinity are projected through a relay lens onto the combiner about 0.6 m in front of the pilot’s eye, so flight data and targets overlay the outside world.',
  }, [...K((k) => {
    k.box('box', 0.26, 0.085, 0.23, [X(4.83), 0.61, 0], null, 0.008);
    k.fins('box', 0.2, 0.012, 0.08, 9, [X(4.83), 0.61, 0.115], [HALF_PI, 0, 0]); k.fins('box', 0.2, 0.012, 0.08, 9, [X(4.83), 0.61, -0.115], [-HALF_PI, 0, 0]);
    k.connector([X(4.70), 0.6, 0.05], 0.011); k.connector([X(4.70), 0.6, -0.05], 0.011);
    k.add('box', turned([[0, 0.088], [0.012, 0.088], [0.016, 0.082], [0.016, 0.074], [0.006, 0.07], [0.006, 0]]).rotateZ(HALF_PI), [X(4.85), 0.652, 0]);
    k.add('lens', new THREE.SphereGeometry(0.11, 40, 10, 0, Math.PI * 2, 0, 0.69), [X(4.85), 0.576, 0]);
    // combiner mount: two machined arms and a thin frame
    for (const s of [1, -1]) {
      k.add('machined', plateYZ([[-0.03, 0], [0.03, 0], [0.012, 0.16], [-0.004, 0.2], [-0.014, 0.2], [-0.012, 0.1]], [[[-0.012, 0.02], [0.012, 0.02], [0.0, 0.09]]], 0.005, 0.001).rotateY(HALF_PI), [X(4.94), 0.655, s * 0.106], [0, 0, 0.32]);
      k.bolts('steel', [[X(4.93), 0.668, s * 0.109], [X(4.95), 0.668, s * 0.109]], 0.003, s > 0 ? 'z' : '-z');
    }
    k.box('black', 0.05, 0.03, 0.04, [X(4.78), 0.67, 0.075], null, 0.004); k.drum('lens', 0.01, 0.012, [X(4.752), 0.67, 0.075]);
  }), ...(() => {
    // the combiner is clear glass with a faint green coating; the symbols show only from the pilot's side
    const m = new THREE.Mesh(chamferBox(0.008, 0.2, 0.2, 0.002).rotateZ(0.5).translate(X(4.98), 0.78, 0), F.hud());
    const sym = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17).rotateY(-HALF_PI).translate(-0.0055, 0, 0).rotateZ(0.5).translate(X(4.98), 0.78, 0), F.hudSymbols());
    m.castShadow = sym.castShadow = false; m.renderOrder = 1; sym.renderOrder = 1.5;
    return [m, sym];
  })()]);
}

/** Loft a hand grip through elliptical sections [[y, rx, rz], …], raked forward by `rake`. */
function gripGeometry(sec, rake) {
  const n = 20, pos = [], idx = [];
  for (const [y, a, b] of sec) for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; pos.push(a * Math.cos(t) + (y - 0.045) * rake, y, b * Math.sin(t)); }
  const top = pos.length / 3, [ty] = sec[sec.length - 1];
  pos.push((ty - 0.045) * rake, ty + 0.004, 0);
  for (let j = 0; j < sec.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
  for (let i = 0; i < n; i++) idx.push((sec.length - 1) * n + i, top, (sec.length - 1) * n + ((i + 1) % n));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
