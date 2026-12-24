// AEROFORGE — app shell: fleet, render modes, picking, exploded view, section cut, part inspector,
// part search, guided tours, the Test me quiz, engineering labs and the mission event log.

import * as THREE from 'three';
import { Stage, solidBounds } from './engine/stage.js';
import { RenderModes, MODES } from './engine/modes.js';
import { Picker } from './engine/picking.js';
import { Callouts } from './engine/callouts.js';
import { applyExplode, explodeOffset } from './engine/assembly.js';
import { clock, smoother, planClear } from './engine/flight.js';
import { triangleCount } from './engine/geometry.js';
import { INFERNO_CSS } from './engine/effects.js';
import { LOOKS } from './engine/environment.js';
import { TourPlayer } from './learn/tour.js';
import { loadTours, TOURS } from './learn/tours.js';
import { QuizPlayer } from './learn/quiz.js';
import { SectionCut, AXES, AXIS_ORDER } from './engine/section.js';
import { PartSearch } from './ui/search.js';
import { SYSTEMS, systemColor } from './engine/systems.js';
import { QUALITY, FX, setEffect } from './engine/stage.js';
import { Film } from './engine/film.js';
import { setTextureDetail } from './engine/surface.js';
import { EventLog } from './ui/log.js';
import { el, fmt, segmented } from './ui/dom.js';
import { FLEET } from './fleet.js';

const MODE_LABEL = { studio: 'Studio', xray: 'X-ray', blueprint: 'Blueprint', systems: 'Systems', thermal: 'Thermal', pressure: 'Pressure' };
const SEE_THROUGH = new Set(['xray', 'blueprint', 'systems']);   // modes where clicks pass through skins
const SECTION_NOSE = { turbofan: 'intake', hubble: 'aperture', satellite: 'forward end' };   // what a station cut measures from

const $ = (id) => document.getElementById(id);
const boot = $('boot');
const bootLog = $('boot-log');
let bootStep = 0;
const bootLine = (text) => {
  bootLog.append(el('li', { text }));
  const bar = document.getElementById('boot-progress');
  if (bar) bar.style.width = `${Math.min(100, (++bootStep / 8) * 100)}%`;
};
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

async function start() {
  bootLine('Loading typefaces');
  try {
    await Promise.race([
      Promise.all([document.fonts.load('250 112px "Archivo"'), document.fonts.load('400 15px "Public Sans"'), document.fonts.ready]),
      new Promise((r) => setTimeout(r, 1800)),
    ]);
  } catch { /* fall back to system faces */ }

  bootLine('Starting render core');
  let stage;
  try {
    stage = new Stage($('gl'));
  } catch (err) {
    boot.classList.add('is-error');
    bootLine('WebGL is not available in this browser, so the 3-D bay cannot start. Try a current Chrome, Edge, Firefox or Safari with hardware acceleration on.');
    console.error(err);
    return;
  }
  const modes = new RenderModes(stage);
  const section = new SectionCut(stage, modes);
  // console handle for tinkering: __aeroforge.stage, .modes, .FLEET, .app
  window.__aeroforge = { stage, modes, FLEET, section, get app() { try { return app; } catch { return undefined; } } };   // undefined until boot has made it
  const log = new EventLog($('log'));
  // Ultra and 4K paint the large skins and stencils at twice the resolution for 4K close-ups
  // (FX.crisp, ?crisp=0: the close-up sharpening shaders of the skins and decals, see engine/surface.js)
  const paintedDetail = stage.quality === '4k' || stage.quality === 'ultra' ? 2 : 1;      // fixed for the session: maps are painted once
  setTextureDetail(paintedDetail, { crisp: FX.crisp });

  for (const f of FLEET) {
    bootLine(`Building ${f.id === 'turbofan' ? 'turbofan rotor stages' : f.id} geometry`);
    await nextFrame();
    try {
      const { build, lab } = await f.load();
      f.lab = lab;
      f.vehicle = build();
      f.vehicle.explodeLift = f.lift;
      f.tris = triangleCount(f.vehicle.root);
    } catch (err) {
      f.failed = true;
      console.error(`AEROFORGE: the ${f.id} could not be loaded and is left out of the fleet`, err);
    }
  }
  for (let i = FLEET.length - 1; i >= 0; i--) if (FLEET[i].failed) FLEET.splice(i, 1);
  if (!FLEET.length) {
    boot.classList.add('is-error');
    bootLine('No vehicle could be loaded. The browser console has the details.');
    return;
  }
  await loadTours(FLEET.map((f) => f.id));

  const app = {
    current: null, entry: null, lab: null, mode: 'studio', explode: 0, explodeTarget: 0,
    labels: false, autoRotate: !stage.reducedMotion, selected: null, hovered: null, orbit: false, isolated: false, tab: 'lab', filming: false,
  };
  let film = null;   // the Film-mode camera program, made once the tour and quiz exist (it yields to both)

  // ------------------------------------------------------------------ DOM refs
  const fleetList = $('fleet-list');
  const hudDesig = $('hud-desig'), hudName = $('hud-name'), hudRole = $('hud-role');
  const hero = $('hero'), heroTagline = $('hud-tagline'), heroStats = $('hero-stats');
  const modeGroup = $('modes');
  const explodeInput = $('explode');
  const explodeOut = $('explode-out');
  const labelsBtn = $('labels'), spinBtn = $('spin'), resetBtn = $('reset-view');
  const legend = $('legend');
  const partCard = $('part-card');
  const labRoot = $('lab-root'), labTitle = $('tab-lab-btn');
  const specsRoot = $('specs-root');
  const orbitNote = $('orbit-note');

  // ------------------------------------------------------------------ fleet rail
  fleetList.style.setProperty('--fleet-n', FLEET.length);
  for (const f of FLEET) {
    const v = f.vehicle;
    const b = el('button', { type: 'button', class: 'fleet-item', 'aria-pressed': 'false', 'data-id': f.id, 'aria-keyshortcuts': f.key },
      el('span', { class: 'fi-top' }, el('span', { class: 'fi-key', title: `Keyboard shortcut ${f.key}`, text: `0${f.key}` }), el('span', { class: 'fi-desig', text: v.designation })),
      el('span', { class: 'fi-name', text: v.name }),
      el('span', { class: 'fi-role', text: v.role }));
    b.addEventListener('click', () => select(f.id));
    fleetList.append(el('li', {}, b));
    f.button = b;
  }

  // ------------------------------------------------------------------ modes
  for (const m of MODES) {
    const b = el('button', { type: 'button', role: 'radio', class: 'seg-btn', 'aria-checked': String(m === 'studio'), 'data-mode': m, text: MODE_LABEL[m] });
    b.addEventListener('click', () => setMode(m));
    modeGroup.append(b);
  }
  function setMode(m, { quiet = false } = {}) {
    if (app.orbit) return;
    if (m === 'pressure' && !app.current?.aero) m = 'studio';
    app.mode = m;
    for (const b of modeGroup.children) b.setAttribute('aria-checked', String(b.dataset.mode === m));
    modes.apply(app.current, m, app.selected);
    legend.hidden = m !== 'thermal' && m !== 'pressure' && m !== 'systems';
    updateLegend();
    updateViewShift();
    if (!quiet) log.push('VIEW', `${MODE_LABEL[m]} render mode`);
  }
  function updateLegend() {
    const v = app.current;
    if (!v) return;
    legend.classList.toggle('is-systems', app.mode === 'systems');
    if (app.mode === 'systems') {
      $('legend-title').textContent = 'Systems';
      const list = $('legend-systems');
      list.replaceChildren(...systemsOf(v).filter((x) => !x.skinOnly).map(({ name, parts }) => {
        const b = el('button', { type: 'button', class: 'legend-sys', 'aria-pressed': String(app.sysFocus === name), title: SYSTEMS[name]?.blurb || name },
          el('span', { class: 'sys-dot', style: `background:${systemColor(name)}` }), el('span', { text: name }), el('span', { class: 'legend-n', text: parts.length }));
        b.addEventListener('click', () => focusSystem(app.sysFocus === name ? null : name));
        return el('li', {}, b);
      }));
      return;
    }
    if (app.mode === 'pressure') {
      $('legend-title').textContent = 'Pressure coefficient Cp';
      $('legend-bar').style.background = 'linear-gradient(90deg, #0a1f6b, #2a5fdc 38%, #c7c9cc 64%, #dc3d29)';
      $('legend-lo').textContent = '−1.6 suction';
      $('legend-hi').textContent = '+0.9 compression';
      return;
    }
    const [lo, hi] = v.thermalRange;
    $('legend-title').textContent = 'Surface temperature';
    $('legend-bar').style.background = `linear-gradient(90deg, ${INFERNO_CSS})`;
    $('legend-lo').textContent = `${lo} K`;
    $('legend-hi').textContent = `${hi.toLocaleString('en-US')} K`;
  }
  function syncModeButtons() {
    for (const b of modeGroup.children) b.hidden = b.dataset.mode === 'pressure' && !app.current?.aero;
  }

  // ------------------------------------------------------------------ environment sets & quality
  const lookGroup = $('looks');
  app.looks = {};
  function renderLooks() {
    const f = app.entry;
    lookGroup.replaceChildren(...f.looks.map((k) => {
      const text = (k === 'orbit' && f.orbit?.label) || LOOKS[k].label;
      const b = el('button', { type: 'button', role: 'radio', class: 'seg-btn', 'aria-checked': String(k === app.look), 'data-look': k, text });
      b.addEventListener('click', () => setLook(k));
      return b;
    }));
  }
  function setLook(k, { remember = true } = {}) {
    if (app.orbit || !LOOKS[k]) return;
    app.look = k;
    if (remember) app.looks[app.entry.id] = k;
    stage.env.applyLook(k);
    app.current.setLook?.(k);
    polarLimit();
    modes.apply(app.current, app.mode, app.selected);
    for (const b of lookGroup.children) b.setAttribute('aria-checked', String(b.dataset.look === k));
    stage.frameVehicle(app.current);
  }
  let groundLook = null;
  function setFlightLook(on) {
    if (on) { groundLook = app.look === 'sky' ? groundLook : app.look; setLook('sky', { remember: false }); }
    else setLook(groundLook && groundLook !== 'sky' ? groundLook : app.entry.looks[0], { remember: false });
  }
  const qualitySel = $('quality');
  for (const [k, q] of Object.entries(QUALITY)) qualitySel.append(el('option', { value: k, text: q.label }));
  qualitySel.value = stage.quality;
  qualitySel.addEventListener('change', () => { stage.setQuality(qualitySel.value); log.push('VIEW', `Render quality: ${QUALITY[qualitySel.value].label}`); });
  let detailNoted = false;
  stage.onQualityChange = (k, manual, up, info = {}) => {
    qualitySel.value = k;
    // the skins and markings were painted at boot for the preset saved then: say once that Ultra / 4K need a reload for theirs
    if (paintedDetail < 2 && (k === '4k' || k === 'ultra') && !detailNoted) {
      detailNoted = true;
      log.push('VIEW', `${QUALITY[k].label} paints sharper skin and marking textures at start-up: reload the page to get them (this session keeps the ones it started with)`, 'warn');
    }
    if (manual) return;
    if (info.reverted) log.push('VIEW', `4K supersampling would cut the frame rate from ${Math.round(info.base)} to ${Math.round(info.got)} fps, so graphics stay at ${QUALITY[k].label}`, 'ok');
    else if (info.trial) log.push('VIEW', `Trying ${QUALITY[k].label} supersampling: Ultra runs at ${Math.round(info.base)} fps, so this GPU may have headroom`, 'ok');
    else if (up) log.push('VIEW', `Graphics raised to ${QUALITY[k].label}`, 'ok');
    else log.push('VIEW', `Graphics lowered to ${QUALITY[k].label} to keep the frame rate up`, 'warn');
  };

  // ------------------------------------------------------------------ tools
  explodeInput.addEventListener('input', () => { app.explodePlay = null; app.play = null; app.explodeTarget = +explodeInput.value / 100; explodeOut.textContent = `${explodeInput.value} %`; syncPlay(); });
  const explodePlayBtn = $('explode-play');
  const syncPlay = () => { const open = app.explodeTarget > 0.5; explodePlayBtn.setAttribute('aria-label', open ? 'Put it back together' : 'Take it apart'); explodePlayBtn.classList.toggle('is-open', open); };
  /** Run the exploded view from where it is to x at the pace of a sequence (whole span: EXPLODE_TIME s). */
  const EXPLODE_TIME = 7;
  const playExplode = (x) => {
    if (stage.reducedMotion) { setExplode(x); return; }
    app.explodeTarget = x; app.explodePlay = x; app.play = null;
    syncPlay();
  };
  explodePlayBtn.addEventListener('click', () => playExplode(app.explodeTarget > 0.5 ? 0 : 1));
  /** World boxes of every part at exploded-view factor x, from their rest boxes (measured once) and their offsets. */
  const partBoxes = (v, x) => {
    const keep = v.root.position.y;
    if (!v._restBoxes) {
      applyExplode(v.parts, 0); v.root.position.y = v._baseY;
      v._restBoxes = v.parts.map((p) => ({ info: p.userData.part, box: solidBounds(p) })).filter((q) => !q.box.isEmpty());
      applyExplode(v.parts, app.explode); v.root.position.y = keep; v.root.updateMatrixWorld(true);
    }
    const o = stage.camera.position.clone();
    return v._restBoxes.map(({ info, box }) => { explodeOffset(info, x, o.set(0, 0, 0)); o.y += v.explodeLift * x; return box.clone().translate(o.multiplyScalar(v._fitScale)); });
  };
  /** World box around everything the parts pass through on the way from whole to apart. */
  const spanOf = (v) => {
    if (!v._span) { v._span = solidBounds(v.root).makeEmpty(); for (let i = 0; i <= 8; i++) for (const b of partBoxes(v, i / 8)) v._span.union(b); }
    return v._span;
  };
  const cameraFree = () => !(tour.active || quiz.active || film?.active || app.orbit || app.selected);
  /** How far the title copy has cleared (0 … 1). */
  const setApartness = (k) => { app.apart = k; document.body.classList.toggle('is-apart', k > 0.15 && !tour.active && !quiz.active); };
  const azel = (d) => ({ az: Math.atan2(d.x, d.z), el: Math.asin(Math.min(1, Math.max(-1, d.y))) });
  /** Plan the camera's move for a played sequence: to the best view of the insides, or back to the hero view. */
  const planPlay = (v, x0, x1) => {
    const cam = stage.camera, tgt = stage.controls.target, opening = x1 > x0, d0 = cam.position.clone().sub(tgt), dist = d0.length() || 1;
    d0.divideScalar(dist);
    const shift0 = [stage._shift || 0, stage._shiftY || 0];
    stage.tween = null;                                    // (a fly-in still under way hands over to this one)
    if (opening && x0 < 0.001) { const f = stage.fitBoxes(partBoxes(v, 0), d0); app._home = { margin: dist / f.dist, off: tgt.clone().sub(f.target) }; }
    setApartness(opening ? 1 : 0);
    updateViewShift();                                     // (sets the frame the move ends in; the shift itself is flown below)
    const shift1 = stage._shiftTarget.slice(), { tanH, tanV } = stage.frameTan();
    const d1 = v.apart?.view ? d0.clone().set(...(opening ? v.apart.view : v.view.dir)).normalize() : d0.clone();
    // it ends on the open parts filling the frame, or whole again: in the hero framing, or as it was before it opened
    let end;
    if (!opening && x1 < 0.001 && v.apart?.view) end = stage.heroPose(v, partBoxes(v, 0).reduce((b, q) => b.union(q)));
    else {
      const f = stage.fitBoxes(partBoxes(v, x1), d1), home = opening || x1 > 0.001 ? null : app._home;
      if (home) f.target.add(home.off);
      end = { target: f.target, dist: f.dist * (home ? home.margin : 1.02), dir: d1 };
    }
    const pose = planClear({ target: tgt.clone(), dist, ...azel(d0) }, { target: end.target, dist: Math.min(end.dist, stage.controls.maxDistance * 0.98), ...azel(end.dir) },
      opening, (p) => partBoxes(v, x0 + (x1 - x0) * clock(p)), tanH, tanV);
    return { pose, shift0, shift1, spin: 0 };
  };
  /** Put the camera where the flight has it at time p. */
  const fly = (f, p, dt) => {
    // the turntable's slow turn eases out as the flight takes over and back in as it lands
    if (app.autoRotate) f.spin -= ((Math.PI * 2) / 60) * stage.controls.autoRotateSpeed * dt * (1 - Math.sin(Math.PI * p));
    const q = f.pose(p), az = q.az + f.spin, c = Math.cos(q.el), tgt = stage.controls.target;
    tgt.set(q.target.x, q.target.y, q.target.z);
    stage.camera.position.set(tgt.x + Math.sin(az) * c * q.dist, tgt.y + Math.sin(q.el) * q.dist, tgt.z + Math.cos(az) * c * q.dist);
    stage.setViewShift(f.shift0[0] + (f.shift1[0] - f.shift0[0]) * q.ease, f.shift0[1] + (f.shift1[1] - f.shift0[1]) * q.ease, true);
  };
  /** With the slider the camera keeps its direction and relative zoom, sliding between the whole and the open framing. */
  const followExplode = (v, x0, x1) => {
    setApartness(smoother((x1 - 0.02) / 0.4));
    if (!cameraFree() || stage.tween) { updateViewShift(); return; }
    const cam = stage.camera, tgt = stage.controls.target, dir = cam.position.clone().sub(tgt), dist = dir.length() || 1;
    dir.divideScalar(dist);
    const fit = (x) => { const a = stage.fitBoxes(partBoxes(v, 0), dir), b = stage.fitBoxes(partBoxes(v, 1), dir), k = x * (2 - x); return { target: a.target.lerp(b.target, k), dist: a.dist + (b.dist - a.dist) * k }; };
    const a = fit(x0);
    updateViewShift();
    const b = fit(x1);
    tgt.add(b.target.sub(a.target));
    cam.position.copy(tgt).addScaledVector(dir, Math.min((dist / a.dist) * b.dist, stage.controls.maxDistance * 0.98));
  };
  /** Anyone who takes hold of the view keeps it: the parts play on, the camera stops flying. */
  stage.controls.addEventListener('start', () => { if (app.play?.flight) app.play.flight = null; });
  const setExplode = (x, { instant = false } = {}) => {
    app.explodeTarget = x; app.explodePlay = null; app.play = null; syncPlay();
    if (instant && app.current) {
      app.apart = 0; document.body.classList.remove('is-apart');
      app.explode = x;
      applyExplode(app.current.parts, x);
      app.current.root.position.y = app.current._baseY + app.current.explodeLift * x * app.current._fitScale;
    }
    explodeInput.value = String(Math.round(x * 100));
    explodeOut.textContent = `${explodeInput.value} %`;
  };
  const pressed = (b, v) => b.setAttribute('aria-pressed', String(v));
  pressed(labelsBtn, app.labels);
  labelsBtn.addEventListener('click', () => { app.labels = !app.labels; pressed(labelsBtn, app.labels); callouts.setVisible(app.labels && !app.orbit); });
  const setAutoRotate = (v) => { app.autoRotate = v; pressed(spinBtn, v); };
  spinBtn.addEventListener('click', () => setAutoRotate(!app.autoRotate));
  setAutoRotate(app.autoRotate);
  resetBtn.addEventListener('click', () => { if (app.orbit) orbitApi?.frame?.(); else stage.frameVehicle(app.current); });

  // ------------------------------------------------------------------ tabs
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const navLinks = [...document.querySelectorAll('.nav-link')];
  function setTab(name) {
    app.tab = name;
    syncNav();
    for (const t of tabs) {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    }
  }
  tabs.forEach((t) => t.addEventListener('click', () => setTab(t.dataset.tab)));
  tabs.forEach((t, i) => t.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.focus(); setTab(n.dataset.tab);
    }
  }));

  // ------------------------------------------------------------------ dossier (slide-in engineering panel)
  const dossier = $('dossier');
  const narrow = () => window.matchMedia('(max-width: 900px)').matches;
  const dossierOpen = () => document.body.classList.contains('has-dossier');
  function syncNav() {
    for (const n of navLinks) n.setAttribute('aria-current', String(dossierOpen() && n.dataset.nav === app.tab));
  }
  function setDossier(open, tab) {
    const wasOpen = dossierOpen();
    if (tab) setTab(tab);
    document.body.classList.toggle('has-dossier', open);
    try { localStorage.setItem('aeroforge.dossier', open ? '1' : '0'); } catch { /* storage blocked */ }
    const changed = dossierOpen() !== wasOpen;
    syncNav();
    updateViewShift();
    if (changed && app.current) reframe();
  }
  for (const n of navLinks) {
    n.addEventListener('click', () => setDossier(!(dossierOpen() && app.tab === n.dataset.nav), n.dataset.nav));
  }
  $('open-lab').addEventListener('click', () => setDossier(true, 'lab'));
  $('dossier-close').addEventListener('click', () => setDossier(false));
  $('brand').addEventListener('click', (e) => { e.preventDefault(); select(FLEET[0].id); });

  // The render keeps the subject clear of whatever covers the window: the hero copy (or tour
  // card) on the left and the dossier on the right. On phones the content flows below instead.
  function updateViewShift() {
    if (narrow()) { stage.setViewShift(0); stage.frameCover = 0; stage.frameCoverY = 0; return; }
    const w = Math.max(1, stage.container.clientWidth), h = Math.max(1, stage.container.clientHeight);
    if (app.filming) { stage.setViewShift(0, 0); stage.frameCover = 0; stage.frameCoverY = 68 / h; return; }   // Film hides the chrome: the whole frame is the shot
    const right = dossierOpen() ? dossier.offsetWidth / w : 0;
    const left = tour.active || quiz.active ? 0.15 : (dossierOpen() ? (app.orbit ? 0.13 : 0.07) : 0.14) * (1 - (app.apart || 0));
    // The colour legend (Systems / Thermal / Pressure) narrows the free view's framing but does not
    // shift it: shifting would push the subject under the hero copy. Tour steps frame themselves
    // around the legend, so it does not count there.
    const key = !tour.active && !quiz.active && !dossierOpen() && !legend.hidden && legend.offsetWidth ? (legend.offsetWidth + 38) / w : 0;
    // nav bar above; fleet index and view tools below
    const top = 68 / h, bottom = 156 / h;
    stage.setViewShift(left - right / 2, (bottom - top) / 2);
    stage.frameCover = Math.min(0.6, right + key + left * 1.6);
    stage.frameCoverY = top + bottom;
  }
  const reframe = () => {
    if (!tour.active && !quiz.active && !app.orbit && !film?.active && !app.current?.state?.launching) stage.frameVehicle(app.current);
  };
  window.addEventListener('resize', () => updateViewShift());

  // ------------------------------------------------------------------ picking & callouts
  const callouts = new Callouts((part) => selectPart(part));
  // labels keep clear of whatever interface panels are showing
  const calloutPanels = ['.nav', '#hero', '.view-bar', '#part-card', '#tour', '#quiz', '#search', '#legend', '.hud-tools', '.fleet', '#dossier'];
  callouts.obstacles = () => {
    const box = stage.labels.domElement.getBoundingClientRect();
    const out = [];
    for (const sel of calloutPanels) {
      const e = document.querySelector(sel);
      if (!e || e.hidden) continue;
      const cs = getComputedStyle(e), r = e.getBoundingClientRect();
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05 || !r.width || !r.height) continue;
      out.push([r.left - box.left, r.top - box.top, r.right - box.left, r.bottom - box.top]);
    }
    return out;
  };
  const hoverTip = el('div', { class: 'hover-tip', role: 'tooltip', hidden: true });
  document.body.append(hoverTip);
  const placeTip = (e) => {
    if (hoverTip.hidden || !e) return;
    const x = Math.min(e.clientX + 16, window.innerWidth - hoverTip.offsetWidth - 8);
    hoverTip.style.transform = `translate(${x}px, ${e.clientY + 18}px)`;
  };
  function showHoverTip(part) {
    const ev = picker?.last;
    if (!part || app.orbit || quiz.active || !ev || ev.pointerType === 'touch') { hoverTip.hidden = true; return; }   // no names given away mid-quiz
    const info = part.userData.part;
    hoverTip.replaceChildren(
      el('span', { class: 'sys-dot', style: `background:${systemColor(info.system)}` }),
      el('span', { class: 'ht-name', text: info.count > 1 ? `${info.name} ×${info.count}` : info.name }),
      el('span', { class: 'ht-sys', text: info.system }));
    hoverTip.hidden = false;
    placeTip(ev);
  }
  stage.renderer.domElement.addEventListener('pointermove', placeTip);
  stage.renderer.domElement.addEventListener('pointerdown', () => { hoverTip.hidden = true; });
  const picker = new Picker(stage, {
    getRoot: () => (app.orbit ? null : app.current?.root),
    enabled: () => !app.orbit,
    onHover: (part) => { app.hovered = part; refreshOutline(); showHoverTip(part); },
    accept: (part) => !(SEE_THROUGH.has(app.mode) && part.userData.part.skin) && (!modes.focus || modes.focus.has(part)),
    keeps: (point) => section.keeps(point),              // a section cut: clicks land on what is drawn
    onSelect: (part) => (quiz.active ? quiz.onPick(part) : selectPart(part)),
  });
  function refreshOutline() {
    stage.setOutlined([app.selected, app.hovered].filter(Boolean));
  }

  function partTemp(part) {
    const v = app.current, info = part.userData.part;
    return v.temperatureOf ? v.temperatureOf(info) : info.temp;
  }

  function selectPart(part) {
    if (app.isolated && part !== app.selected) isolate(false);
    app.selected = part;
    refreshOutline();
    callouts.setSelected(part);
    if (app.mode === 'xray' || app.mode === 'blueprint') modes.apply(app.current, app.mode, part);
    for (const row of specsRoot.querySelectorAll('.part-row')) row.setAttribute('aria-current', String(row.dataset.pid === part?.userData.part.id));
    renderPartCard();
    if (part) log.push(app.current.designation, `Inspecting ${part.userData.part.name}`);
  }

  function renderPartCard() {
    const part = app.selected;
    if (!part) { partCard.hidden = true; return; }
    const info = part.userData.part;
    const T = partTemp(part);
    partCard.replaceChildren(
      el('div', { class: 'pc-head' },
        el('span', { class: 'pc-sys' }, el('span', { class: 'sys-dot', style: `background:${systemColor(info.system)}` }), el('span', { text: info.system })),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close part details', onclick: () => { isolate(false); selectPart(null); } }, '×')),
      el('h3', { class: 'pc-name', text: info.name }),
      el('p', { class: 'pc-desc', text: info.desc }),
      el('dl', { class: 'pc-facts' },
        el('div', {}, el('dt', { text: 'Material' }), el('dd', { text: info.material })),
        el('div', {}, el('dt', { text: 'Mass' }), el('dd', { text: massText(info), title: info.massSource || 'Estimated from public dimensions, materials and comparable components' })),
        info.count ? el('div', {}, el('dt', { text: 'Quantity' }), el('dd', { text: fmt.n(info.count) })) : null,
        el('div', {}, el('dt', { text: app.mode === 'thermal' ? 'Temperature (live)' : 'Temperature' }), el('dd', { text: `${fmt.n(T)} K · ${fmt.n(T - 273.15)} °C` }))),
      el('div', { class: 'btn-row' },
        el('button', { type: 'button', class: 'btn btn-secondary', onclick: () => focusPart(part), text: 'Focus' }),
        el('button', { type: 'button', class: 'btn btn-secondary', 'aria-pressed': String(app.isolated), onclick: () => isolate(!app.isolated), text: app.isolated ? 'Show all parts' : 'Isolate' })),
    );
    partCard.hidden = false;
  }

  function focusPart(part) {
    const box = solidBounds(part);
    if (box.isEmpty()) return;
    const sph = box.getBoundingSphere(new THREE.Sphere());
    const dir = stage.camera.position.clone().sub(stage.controls.target).normalize();
    const dist = Math.max(2.2, sph.radius / Math.sin((stage.camera.fov * Math.PI) / 360) * 1.25);
    stage.flyTo(sph.center.clone().addScaledVector(dir, dist), sph.center, 1.0);
  }

  function isolate(on) {
    app.isolated = on && !!app.selected;
    for (const p of app.current.parts) p.visible = !app.isolated || p === app.selected;
    renderPartCard();
  }

  // ------------------------------------------------------------------ guided tours
  const tourBtn = $('tour-start');
  const tour = new TourPlayer($('tour'), {
    stage, modes, callouts,
    getVehicle: () => app.current,
    getLab: () => app.lab,
    setMode, setExplode,
    log: (src, msg, level) => log.push(src, msg, level),
    onStart: () => {
      if (quiz.active) quiz.stop({ silent: true });
      film?.stop('tour');
      selectPart(null); setAutoRotate(false); document.body.classList.add('is-touring');
      app.sysFocus = null;
      callouts.setVisible(true);
      tourBtn.textContent = 'Exit tour';
      updateViewShift();
    },
    onStop: () => {
      document.body.classList.remove('is-touring'); tourBtn.textContent = 'Start guided tour';
      callouts.setVisible(app.labels && !app.orbit);
      updateViewShift();
    },
  });
  tourBtn.addEventListener('click', () => (tour.active ? tour.stop() : tour.start(app.entry.id)));

  // ------------------------------------------------------------------ test me (quiz)
  /** Tour-style framing: the camera looks at these objects from a direction, filling the free frame. */
  function frameParts(objs, dirArr, fill = 1) {
    const box = new THREE.Box3();
    (app.current.root.parent || app.current.root).updateMatrixWorld(true);
    for (const o of objs) box.union(solidBounds(o));
    if (box.isEmpty()) return;
    const sph = box.getBoundingSphere(new THREE.Sphere());
    const dir = new THREE.Vector3(...dirArr).normalize();
    const { tanV, tanH } = stage.frameTan();
    const dist = Math.max(3, (sph.radius / Math.min(tanV, tanH)) * fill * 1.05);
    stage.flyTo(sph.center.clone().addScaledVector(dir, Math.min(dist, stage.controls.maxDistance * 0.92)), sph.center, 1.3);
  }
  const quizBtn = $('quiz-start');
  const quiz = new QuizPlayer($('quiz'), {
    getVehicle: () => app.current,
    getId: () => app.entry.id,
    steps: (id) => TOURS[id] || [],
    otherSteps: (id) => Object.keys(TOURS).filter((k) => k !== id).flatMap((k) => TOURS[k] || []),
    isExterior: (g) => picker.visibleFromOutside(g, app.current.root),
    setMode: (m, o) => setMode(m, o),
    focusPart,
    frame: () => stage.frameVehicle(app.current),
    highlight: (g) => { stage.setOutlined(g ? [g] : []); modes.apply(app.current, app.mode, g); },
    keep: (groups) => modes.setFocus(app.current, groups),
    spotlight: (step) => {
      const v = app.current;
      const focus = (step?.focus || []).map((n) => v.parts.find((p) => p.userData.part.name === n)).filter(Boolean);
      setMode(step?.mode || 'studio', { quiet: true });
      modes.setFocus(v, focus.length ? focus : null);
      frameParts(focus.length ? focus : [v.root], step?.view?.dir || v.view.dir, step?.view?.fill || 1);
    },
    snapshot: () => ({ mode: app.mode, explode: app.explodeTarget, pos: stage.camera.position.clone(), target: stage.controls.target.clone(), autoRotate: app.autoRotate, muted: !!callouts.muted }),
    restore: (s) => {
      if (!s) return;
      setMode(s.mode, { quiet: true });
      setExplode(s.explode);
      callouts.setMuted(s.muted);
      setAutoRotate(s.autoRotate);
      refreshOutline();
      stage.flyTo(s.pos, s.target, 1.2);
    },
    systemColor,
    log: (src, msg, level) => log.push(src, msg, level),
    onStart: () => {
      film?.stop('quiz');
      selectPart(null); isolate(false); setAutoRotate(false); setExplode(0);
      app.sysFocus = null; callouts.setFilter(null); callouts.setMuted(true);   // labels would give the answers away
      hoverTip.hidden = true;
      search.close();
      document.body.classList.add('is-quizzing');
      quizBtn.textContent = 'Exit test';
      updateViewShift();
    },
    onStop: () => {
      document.body.classList.remove('is-quizzing');
      quizBtn.textContent = 'Test me';
      updateLegend();
      updateViewShift();
    },
  });
  const startQuiz = () => { if (app.orbit) return; if (tour.active) tour.stop({ silent: true }); quiz.start(); };
  quizBtn.addEventListener('click', () => (quiz.active ? quiz.stop() : startQuiz()));

  // ------------------------------------------------------------------ film mode (cinematic camera)
  const filmBtn = $('film'), filmGroup = $('film-group'), filmHint = $('film-hint');
  let hintTimer = null;
  film = new Film(stage, {
    boundsOf: (o) => { const b = solidBounds(o); return b.isEmpty() ? null : { min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] }; },
    subject: () => {
      const v = app.current;
      if (!v || app.orbit || tour.active || quiz.active || v.state?.launching) return null;
      return { id: app.entry.id, root: v.root, parts: v.parts, view: v.view, floor: !!LOOKS[app.look]?.floor, unitMetres: 1 / (v._fitScale || 1) };
    },
    settings: FX,
    onNote: (what) => { if (what === 'dof-dropped') log.push('VIEW', 'Film: depth of field switched off to hold the frame rate (Graphics → High, or untick it in the Film menu)', 'warn'); },
    onStart: () => {
      document.body.classList.add('is-filming');
      pressed(filmBtn, true);
      hoverTip.hidden = true;
      search.close();
      filmHint.hidden = false;
      filmHint.classList.remove('is-faded');
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => filmHint.classList.add('is-faded'), 5000);
      log.push('VIEW', 'Film · a slow camera program around the vehicle; drag, scroll or press F to take it back', 'ok');
    },
    onStop: (reason) => {
      app.filming = false;
      document.body.classList.remove('is-filming');
      pressed(filmBtn, false);
      filmHint.hidden = true;
      clearTimeout(hintTimer);
      updateViewShift();
      if (reason === 'user' && app.current && !app.orbit) stage.frameVehicle(app.current);
      if (reason === 'user' || reason === 'input') log.push('VIEW', 'Film off · camera back to you');
    },
  });
  function toggleFilm() {
    if (film.active) { film.stop('user'); return; }
    if (!FX.film) return;
    app.filming = true;
    updateViewShift();                         // the program frames for the whole window, so compute that first
    if (!film.start()) { app.filming = false; updateViewShift(); }
  }
  if (!FX.film) filmGroup.hidden = true;
  filmBtn.addEventListener('click', toggleFilm);
  for (const box of filmGroup.querySelectorAll('input[data-fx]')) {
    box.checked = !!FX[box.dataset.fx];
    box.addEventListener('change', () => { setEffect(box.dataset.fx, box.checked); log.push('VIEW', `Film: ${box.parentElement.textContent.trim()} ${box.checked ? 'on' : 'off'}`); });
  }
  // the flight sun (volumetric sky only)
  const sunBox = $('film-sun'), sunEl = $('sun-el'), sunAz = $('sun-az');
  if (!stage.env.sky.isVolumetricSky) sunBox.hidden = true;
  else {
    const show = () => {
      const s = stage.env.flightSun;
      sunEl.value = String(Math.round(s.elevation)); sunAz.value = String(Math.round(s.azimuth / 5) * 5 % 360);
      $('sun-el-out').textContent = `${Math.round(s.elevation)}°`; $('sun-az-out').textContent = `${Math.round(s.azimuth)}°`;
    };
    show();
    sunEl.addEventListener('input', () => { stage.env.setFlightSun({ elevation: +sunEl.value }); show(); });
    sunAz.addEventListener('input', () => { stage.env.setFlightSun({ azimuth: +sunAz.value }); show(); });
    const said = () => { const s = stage.env.flightSun; log.push('VIEW', `Flight sun ${Math.round(s.elevation)}° above the horizon, ${Math.round(s.azimuth)}° from the nose`); };
    sunEl.addEventListener('change', said); sunAz.addEventListener('change', said);
  }
  if (!stage.bokeh) { const d = filmGroup.querySelector('input[data-fx="dof"]'); if (d) { d.disabled = true; d.parentElement.title = 'Depth of field needs the High, Ultra or 4K graphics preset'; } }
  stage.onQualityChange = ((prev) => (k, manual, up, info) => {
    prev?.(k, manual, up, info);
    const d = filmGroup.querySelector('input[data-fx="dof"]');
    if (d) d.disabled = !stage.bokeh;
  })(stage.onQualityChange);

  // ------------------------------------------------------------------ section cut
  const secToggle = $('section'), secTools = $('section-tools'), secCut = $('section-cut'), secOut = $('section-out');
  const secAxis = segmented({ label: 'Cutting axis', options: AXIS_ORDER.map((k) => [k, AXES[k].label]), value: section.axis, onChange: (k) => { section.setAxis(k); log.push('VIEW', `Section cut along the ${AXES[k].label.toLowerCase()} · ${section.label()}`); } });
  secAxis.el.classList.add('seg-axis');
  $('section-axis').replaceWith(secAxis.el);
  secCut.addEventListener('input', () => section.setFraction(+secCut.value / 100));
  $('section-flip').addEventListener('click', () => { section.flip(); log.push('VIEW', `Section cut flipped · ${section.label()}`); });
  section.onChange = (sc) => { secOut.textContent = sc.box ? sc.label() : '—'; };
  function setSection(on, { quiet = false } = {}) {
    on = !!on && !app.orbit;
    if (on === section.enabled) return;
    section.setEnabled(on);
    pressed(secToggle, on);
    secTools.hidden = !on;
    document.body.classList.toggle('has-section', on);
    modes.apply(app.current, app.mode, app.selected);   // hands every mesh's material the cut (modes.js)
    if (!quiet) log.push('VIEW', on ? `Section cut on · ${AXES[section.axis].label.toLowerCase()} ${section.label()}` : 'Section cut off');
  }
  secToggle.addEventListener('click', () => setSection(!section.enabled));

  // ------------------------------------------------------------------ part search
  const search = new PartSearch($('search'), {
    getParts: () => app.current?.parts || [],
    systemColor,
    onHover: (g) => { app.hovered = g; refreshOutline(); },
    onPick: (g) => {
      // an interior part is shown in X-ray so it can be seen; a see-through mode already on is kept
      if (!SEE_THROUGH.has(app.mode) && !picker.visibleFromOutside(g, app.current.root)) setMode('xray');
      selectPart(g);
      focusPart(g);
    },
    onOpen: () => document.body.classList.add('is-searching'),
    onClose: () => { document.body.classList.remove('is-searching'); app.hovered = null; refreshOutline(); },
  });
  $('search-open').addEventListener('click', () => { if (!quiz.active && !app.orbit) search.toggle(); });
  Object.assign(window.__aeroforge, { quiz, search, picker, get film() { return film; } });

  // ------------------------------------------------------------------ inspector: specs & parts
  const massText = (info) => (info.mass == null ? '—' : info.massSource ? `${fmt.n(info.mass)} kg` : `≈ ${fmt.n(info.mass)} kg (estimate)`);

  /** Systems present on a vehicle, largest first, with their parts. */
  function systemsOf(v) {
    const map = new Map();
    for (const p of v.parts) {
      const sys = p.userData.part.system;
      if (!map.has(sys)) map.set(sys, []);
      map.get(sys).push(p);
    }
    return [...map].map(([name, parts]) => ({ name, parts, skinOnly: parts.every((p) => p.userData.part.skin) }))
      .sort((a, b) => b.parts.length - a.parts.length);
  }

  /** Spotlight one subsystem: everything else is ghosted and the camera frames what is left. */
  function focusSystem(name) {
    const v = app.current;
    if (!v || tour.active || quiz.active) return;
    app.sysFocus = name;
    const parts = name ? v.parts.filter((p) => p.userData.part.system === name) : null;
    modes.setFocus(v, parts);
    callouts.setFilter(parts ? new Set(parts) : null);
    for (const b of specsRoot.querySelectorAll('.sys-chip')) b.setAttribute('aria-pressed', String((b.dataset.sys || null) === (name || null)));
    updateLegend();
    if (parts) {
      const box = new THREE.Box3();
      for (const p of parts) box.union(solidBounds(p));
      if (!box.isEmpty()) {
        const sph = box.getBoundingSphere(new THREE.Sphere());
        const dir = stage.camera.position.clone().sub(stage.controls.target).normalize();
        const { tanV, tanH } = stage.frameTan();
        const dist = Math.max(2.5, (sph.radius / Math.min(tanV, tanH)) * 1.05);
        stage.flyTo(sph.center.clone().addScaledVector(dir, dist), sph.center, 1.1);
      }
      log.push(v.designation, `Spotlight: ${name} · ${parts.length} parts`);
    } else stage.frameVehicle(v);
  }

  function renderSpecs(v) {
    const groups = systemsOf(v);
    const totalMass = v.parts.reduce((a, p) => a + (p.userData.part.mass || 0), 0);
    const chip = (name, n) => {
      const b = el('button', { type: 'button', class: 'sys-chip', 'aria-pressed': String((app.sysFocus || null) === (name || null)), 'data-sys': name || '', title: name ? SYSTEMS[name]?.blurb || name : 'Show every system' },
        name ? el('span', { class: 'sys-dot', style: `background:${systemColor(name)}` }) : null,
        el('span', { text: name || 'All systems' }), el('span', { class: 'chip-n', text: n }));
      if (!name) b.removeAttribute('data-sys');
      b.addEventListener('click', () => focusSystem(name && app.sysFocus !== name ? name : null));
      return b;
    };
    const search = el('input', { type: 'search', id: 'part-search', class: 'part-search', placeholder: 'Find a part, system or material', 'aria-label': 'Find a part' });
    const list = el('div', { class: 'part-list' }, groups.map(({ name, parts }) => el('details', { class: 'part-group', open: groups.length <= 6 ? true : null },
      el('summary', { class: 'part-sys' }, el('span', { class: 'sys-dot', style: `background:${systemColor(name)}` }), el('span', { text: name }), el('span', { class: 'pg-count', text: parts.length })),
      el('ul', {}, parts.map((p) => {
        const info = p.userData.part;
        const b = el('button', { type: 'button', class: 'part-row', 'data-pid': info.id, 'aria-current': 'false' },
          el('span', { class: 'pr-name', text: info.count > 1 ? `${info.name} ×${info.count}` : info.name }),
          el('span', { class: 'pr-mass', text: info.mass ? `${info.massSource ? '' : '≈ '}${fmt.n(info.mass)} kg` : '' }));
        b.addEventListener('click', () => { selectPart(p); focusPart(p); });
        b.addEventListener('pointerenter', () => { app.hovered = p; refreshOutline(); });
        b.addEventListener('pointerleave', () => { app.hovered = null; refreshOutline(); });
        return el('li', { 'data-q': `${info.name} ${info.system} ${info.material}`.toLowerCase() }, b);
      })))));
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      for (const g of list.children) {
        let any = false;
        for (const li of g.querySelectorAll('li')) { const hit = !q || li.dataset.q.includes(q); li.hidden = !hit; any ||= hit; }
        g.hidden = !any;
        if (q && any) g.open = true;
      }
    });
    specsRoot.replaceChildren(...[
      el('p', { class: 'spec-tagline', text: v.tagline }),
      el('p', { class: 'spec-summary', text: v.summary }),
      v.sources ? el('p', { class: 'spec-sources', text: `Sources: ${v.sources}` }) : null,
      el('dl', { class: 'spec-grid' }, v.specs.map(([k, val]) => el('div', {}, el('dt', { text: k }), el('dd', { text: val })))),
      el('h3', { class: 'lab-h', text: `Components · ${v.parts.length} parts in ${groups.length} systems · ≈ ${fmt.n(totalMass)} kg listed` }),
      el('div', { class: 'sys-chips', role: 'group', 'aria-label': 'Spotlight a system' }, chip(null, v.parts.length), groups.map(({ name, parts }) => chip(name, parts.length))),
      search,
      list,
      el('p', { class: 'lab-note', text: 'Masses marked ≈ are engineering estimates from published dimensions and materials; manufacturers do not publish component masses.' }),
    ].filter(Boolean));
  }

  // In space (the orbit look, or the satellite lab's orbit mode) there is no floor, so the camera
  // may go below the vehicle; elsewhere it stays above the floor.
  function polarLimit() {
    stage.controls.maxPolarAngle = app.orbit || app.look === 'orbit' ? Math.PI - 0.01 : Math.PI * 0.495;
  }

  // ------------------------------------------------------------------ orbit mode (satellite lab)
  let orbitApi = null;
  function setOrbitMode(on) {
    app.orbit = on;
    stage.holder.visible = !on;
    stage.setHangarVisible(!on);
    polarLimit();
    stage.controls.minDistance = on ? 3 : 2;
    callouts.setVisible(app.labels && !on);
    if (on) { setSection(false, { quiet: true }); search.close(); }
    orbitNote.hidden = !on;
    document.body.classList.toggle('is-orbit', on);
    updateViewShift();
    if (on) {
      if (app.mode !== 'studio') modes.apply(app.current, 'studio', null);
      stage.env.setSpaceView(true);
      selectPart(null);
    } else {
      stage.env.setSpaceView(false);
      modes.apply(app.current, app.mode, app.selected);
      stage.frameVehicle(app.current);
    }
  }
  function cloneForOrbit() {
    const m = app.mode;
    if (m !== 'studio') modes.apply(app.current, 'studio');
    const c = app.current.body.clone(true);
    if (m !== 'studio' && !app.orbit) modes.apply(app.current, m);
    c.position.set(0, 0, 0);
    c.traverse((o) => { o.castShadow = false; for (const k of Object.keys(o.userData)) if (k === 'edges') delete o.userData[k]; });
    const labels = [];
    c.traverse((o) => { if (o.isCSS2DObject) labels.push(o); });
    for (const o of labels) o.parent.remove(o);
    return c;
  }

  // ------------------------------------------------------------------ select vehicle
  function select(id) {
    const f = FLEET.find((x) => x.id === id) || FLEET[0];
    if (app.entry === f) return;
    if (tour.active) tour.stop({ silent: true });
    if (quiz.active) quiz.stop({ silent: true });
    film?.stop('select');
    search.reset();
    app.lab?.dispose();
    if (app.orbit) setOrbitMode(false);
    if (app.current) { isolate(false); for (const p of app.current.parts) p.visible = true; }
    app.selected = null; app.hovered = null; refreshOutline(); partCard.hidden = true;
    app.sysFocus = null; modes.setFocus(app.current, null); callouts.setFilter(null);
    app.entry = f;
    const v = f.vehicle;
    app.current = v;
    groundLook = null;
    app.look = app.looks[f.id] || f.looks[0];
    stage.env.setOrbitView(f.orbit || null);
    stage.env.setVehicleLighting(v.lighting);
    stage.env.applyLook(app.look);
    v.setLook?.(app.look);
    polarLimit();
    renderLooks();
    stage.setVehicle(v, { reveal: true });
    if (v.inside) stage.prewarm(v.root);
    if (v._baseY == null) v._baseY = v.root.position.y;
    v.spread = () => (app.explode > 0.02 && !tour.active ? partBoxes(v, app.explode) : null);
    section.attach(v, app.explode, { vertical: f.id === 'rocket', nose: SECTION_NOSE[f.id] || 'nose' });
    syncModeButtons();
    if (app.mode === 'pressure' && !v.aero) setMode('studio', { quiet: true });
    modes.apply(v, app.mode);
    applyExplode(v.parts, app.explode);
    callouts.attach(v);
    callouts.setVisible(app.labels);
    for (const x of FLEET) x.button.setAttribute('aria-pressed', String(x === f));
    hudDesig.textContent = v.designation;
    hudName.textContent = v.name;
    hudRole.textContent = v.role;
    heroTagline.textContent = v.tagline;
    heroStats.replaceChildren(...(v.heroStats || f.stats || []).map(([val, unit, label]) => el('div', { class: 'hero-stat' },
      el('dt', { text: label }), el('dd', {}, val, unit ? el('span', { class: 'stat-unit', text: unit }) : null))));
    $('dossier-desig').textContent = `${v.designation} · ${f.labName}`;
    $('dossier-name').textContent = v.name;
    hero.classList.remove('is-entering');
    void hero.offsetWidth;            // restart the entrance animation
    hero.classList.add('is-entering');
    labTitle.textContent = f.labName;
    tourBtn.hidden = !tour.has(f.id);
    renderSpecs(v);
    updateLegend();
    labRoot.replaceChildren();
    app.lab = f.lab(labRoot, {
      vehicle: v, stage, modes,
      log: (src, msg, level) => log.push(src, msg, level),
      refreshThermal: () => { modes.refreshThermal(app.current); if (app.selected && !partCard.hidden) renderPartCard(); },
      setExplode, setAutoRotate,
      refit: () => stage.frameVehicle(v),
      setFlightLook,
      setLook,
      setOrbitMode, cloneForOrbit,
      muteCallouts: (m) => callouts.setMuted(m),
    });
    orbitApi = f.id === 'satellite' ? { frame: () => stage.frameVehicle(v) } : null;
    $('tris').textContent = fmt.n(f.tris);
    try { history.replaceState(null, '', `#${f.id}`); } catch { /* sandboxed */ }
    log.push('SYS', `${v.designation} ${v.name} on deck · ${v.parts.length} parts · ${fmt.n(f.tris)} triangles`, 'ok');
  }

  // ------------------------------------------------------------------ full screen
  // In a 16:9 full-screen window the 4K preset draws exactly 3840 × 2160.
  const fullBtn = $('fullscreen');
  const toggleFull = () => {
    const req = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    req?.catch?.(() => log.push('VIEW', 'Full screen is not available in this view; open the page in its own browser tab', 'warn'));
  };
  if (document.fullscreenEnabled) {
    fullBtn.hidden = false;
    fullBtn.addEventListener('click', toggleFull);
    document.addEventListener('fullscreenchange', () => {
      const on = !!document.fullscreenElement;
      fullBtn.setAttribute('aria-pressed', String(on));
      fullBtn.textContent = on ? 'Exit full screen' : 'Full screen';
    });
  }

  // ------------------------------------------------------------------ keyboard
  window.addEventListener('keydown', (e) => {
    if (e.target.closest?.('input[type="text"], input[type="search"], textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (quiz.active && e.key === 'Escape') { quiz.stop(); return; }
    if (film.active) {
      if (e.key === 'Escape') { film.stop('user'); return; }
      if (e.key.toLowerCase() !== 'f') film.stop('input');     // any other key hands the camera back, then does its job
    }
    if (tour.active) {
      if (e.key === 'ArrowRight') { tour.next(); e.preventDefault(); return; }
      if (e.key === 'ArrowLeft') { tour.prev(); e.preventDefault(); return; }
      if (e.key === 'Escape') { tour.stop(); return; }
    }
    if (e.target.closest?.('input[type="range"]') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) return;
    const f = FLEET.find((x) => x.key === e.key);
    if (f) { select(f.id); return; }
    const k = e.key.toLowerCase();
    if (k === 'm') setMode(MODES[(MODES.indexOf(app.mode) + 1) % MODES.length]);
    else if (k === 'x') playExplode(app.explodeTarget > 0.5 ? 0 : 1);
    else if (k === 'l') labelsBtn.click();
    else if (k === 'r') resetBtn.click();
    else if (k === 'f') { if (e.shiftKey) { if (document.fullscreenEnabled) toggleFull(); } else toggleFilm(); }
    else if (k === 't') { if (quiz.active) quiz.stop(); else startQuiz(); }
    else if (k === 'c') setSection(!section.enabled);
    else if (e.key === '/') { if (!quiz.active && !app.orbit) { search.show(); e.preventDefault(); } }
    else if (e.key === 'Escape') {
      if (search.open) search.close();
      else if (app.selected) { isolate(false); selectPart(null); } else if (dossierOpen() && !narrow()) setDossier(false);
    }
  });

  // ------------------------------------------------------------------ frame loop
  let clockAcc = 1;
  let calloutAcc = 0;
  let tourStep = null, tourFocus = null;
  stage.onFrame((dt, t) => {
    const v = app.current;
    if (!v) return;
    if (app.explodePlay != null || Math.abs(app.explode - app.explodeTarget) > 1e-4) {
      const x0 = app.explode;
      if (app.explodePlay != null) {
        // played: a steady clock that runs up and down gently, each part easing in its own window. The frame time is
        // smoothed, so one late frame does not make every part jump.
        const x1 = app.explodePlay;
        if (!app.play || app.play.x1 !== x1) {
          app.play = { x0, x1, p: 0, dt: Math.min(dt, 1 / 30), time: Math.max(1.2, EXPLODE_TIME * Math.abs(x1 - x0)), flight: null };
          if (cameraFree()) app.play.flight = planPlay(v, x0, x1);
        }
        const P = app.play;
        P.dt += (Math.min(dt, 0.1) - P.dt) * 0.12;
        P.p = Math.min(1, P.p + P.dt / P.time);
        app.explode = P.x0 + (P.x1 - P.x0) * clock(P.p);
        explodeInput.value = String(Math.round(app.explode * 100)); explodeOut.textContent = `${explodeInput.value} %`;
      } else app.explode += (app.explodeTarget - x0) * (1 - Math.exp(-dt * (stage.reducedMotion ? 60 : 7)));
      if (app.explodePlay != null ? app.play.p >= 1 : Math.abs(app.explode - app.explodeTarget) < 1e-3) { app.explode = app.explodeTarget; app.explodePlay = null; }
      applyExplode(v.parts, app.explode);
      v.root.position.y = v._baseY + v.explodeLift * app.explode * v._fitScale;
      if (!app.play) followExplode(v, x0, app.explode);
      else {
        if (!cameraFree() && app.play.flight) { app.play.flight = null; updateViewShift(); }
        if (app.play.flight) fly(app.play.flight, app.play.p, app.play.dt);
        else setApartness(app.play.x1 > 0.5 ? 1 : 0);
        if (app.explodePlay == null) app.play = null;
      }
    }
    // shadows: one fit for the whole sequence, and in step with the parts on every frame while they move
    stage.setMoving(app.explodePlay != null || Math.abs(app.explode - app.explodeTarget) > 1e-4, app.explode > 0 || app.explodeTarget > 0 ? spanOf(v) : null);
    v.update?.(dt, t);
    modes.tick(t);
    tour.update(dt);
    app.lab?.update(dt, t);
    stage.controls.autoRotate = app.autoRotate && !stage.tween && !film.active && !(v.state?.launching);
    // tour close-ups pull focus to the step's parts (the lens is otherwise only used by Film mode)
    if (tour.active && FX.dof && FX.tourDof && stage.bokeh) {
      const step = tour.steps?.[tour.i];
      if (step !== tourStep) {
        tourStep = step; tourFocus = null;
        const focus = (step?.focus || []).map((n) => v.parts.find((p) => p.userData.part.name === n)).filter(Boolean);
        if (focus.length) {
          const box = new THREE.Box3();
          for (const p of focus) box.union(solidBounds(p));
          if (!box.isEmpty()) tourFocus = box.getBoundingSphere(new THREE.Sphere());
        }
      }
      if (tourFocus) stage.setFocus(stage.camera.position.distanceTo(tourFocus.center), 2.4, { unitMetres: 1 / (v._fitScale || 1) });
      else stage.setFocus(null);
    } else if (tourStep) { tourStep = null; tourFocus = null; if (!film.active) stage.setFocus(null); }
    calloutAcc += dt;
    // labels on, or a tour step showing its parts; every frame while the camera flies or the view eases
    stage.env.setApart(app.explode);
    // parts sealed inside a whole, opaque vehicle are not drawn (by layer, so bounds and picking logic never notice)
    if (v.inside) {
      const seal = app.explode < 0.002 && (app.mode === 'studio' || app.mode === 'thermal' || app.mode === 'pressure') && !section.enabled && !app.selected && !app.isolated && !tour.active && !quiz.active;
      if (seal !== v._sealed) { v._sealed = seal; for (const p of v.parts) if (v.inside.test(p.name)) p.traverse((o) => { if (o.isMesh && !o.userData.inner) o.layers.set(seal ? 31 : 0); }); }
      // the insides of the skins: also off in the see-through views of the whole aircraft, where they only add clutter
      const lined = seal || (app.explode < 0.002 && SEE_THROUGH.has(app.mode));
      if (lined !== v._lined) { v._lined = lined; for (const p of v.parts) p.traverse((o) => { if (o.userData.inner) { o.layers.set(lined ? 31 : 0); if (o.userData.edges) o.userData.edges.layers.set(lined ? 31 : 0); } }); }
    }
    if (callouts.setApart(!!v.apart && app.explode > 0.86 && !tour.active && !quiz.active && !film?.active && !app.orbit && !app.selected && !narrow())) calloutAcc = 1;
    if ((callouts.visible || callouts.apart) && (calloutAcc > 0.1 || stage.tween || stage.shifting || app.play)) {
      const box = stage.labels.domElement;
      // a label shown for the first time is measured once it renders: lay out again next frame
      calloutAcc = callouts.layout(stage.camera, box.clientWidth, box.clientHeight) ? 1 : 0;
    }
    clockAcc += dt;
    if (clockAcc > 0.5) {
      clockAcc = 0;
      $('utc').textContent = new Date().toISOString().slice(11, 19);
      const fps = Math.round(stage.fps);
      $('fps').textContent = fps;
      const { width, height } = stage.renderSize;
      const mp = (width * height) / 1e6;
      $('res').textContent = `${width} × ${height}`;
      $('mp').textContent = `${mp.toFixed(1)} MP`;
      const gpu = stage.gpuMs != null ? ` The GPU spends ${stage.gpuMs.toFixed(1)} ms on each frame.` : '';
      $('perf').title = `Drawing ${mp.toFixed(1)} million pixels per frame${mp >= 8.2 ? ', the pixel count of 4K (3840 × 2160 = 8.3 MP) in the shape of your window' : ''}.${gpu} `
        + 'Frames are paced to the display: a frame that misses one refresh waits for the next, so the rate steps down in whole divisions (240 → 120 → 80 fps on a 240 Hz display). '
        + 'Each refresh allows 4.2 ms at 240 Hz, 6.9 ms at 144 Hz, 8.3 ms at 120 Hz and 16.7 ms at 60 Hz.';
    }
  });

  const initial = FLEET.find((f) => f.id === location.hash.slice(1)) ? location.hash.slice(1) : 'fighter';
  let reopen = false;
  try { reopen = localStorage.getItem('aeroforge.dossier') === '1'; } catch { /* storage blocked */ }
  if (reopen && !narrow()) document.body.classList.add('has-dossier');
  updateViewShift();
  select(initial);
  // deep links also work after load (pasted or edited URL, back/forward)
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (FLEET.some((f) => f.id === id)) select(id);
  });
  setTab('lab');
  log.push('SYS', 'AEROFORGE online · render core, physics and labs nominal', 'ok');
  boot.classList.add('is-done');
  setTimeout(() => { boot.hidden = true; }, 900);
}

start();
