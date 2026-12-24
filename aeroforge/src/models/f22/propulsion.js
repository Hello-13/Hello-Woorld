// F-22A propulsion: caret inlets with boundary-layer bleed, serpentine ducts, and two Pratt &
// Whitney F119-PW-100 engines broken into their modules (3-stage fan, 6-stage HP compressor,
// annular combustor, single-stage HP and LP turbines on counter-rotating spools, augmentor) with
// 2-D convergent–divergent pitch-vectoring nozzles.

import * as THREE from 'three';
import * as F119 from './f119.js';
import { mesh } from '../../engine/assembly.js';
import { M } from '../../engine/materials.js';
import { plumeMaterial, plumeMesh } from '../../engine/effects.js';
import { F } from './materials.js';
import * as FR from './frame.js';
import { merge, slab, hinge, toothedGrid, rectTube } from './util.js';
import { kitGroup, along, flapBack, engineControl, bleedPlenum } from './fittings.js';
import { raw, engineMounts, centrifugalPump, ductHoops, wallRibs } from './details.js';
import { ductLiner, ductFinish, lipNose } from './inlet.js';

const { X, lerp, EM } = FR;
const SM = FR.M;              // fuselage station map (FR.M; the name M is the shared materials here)

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const mirrorPts = (ring) => ring.map((p) => [p[0], p[1], -p[2]]).reverse();

const clamp01 = (v) => Math.min(1, Math.max(0, v));
/** Metric UVs laid flat on the plan view (or the side view), so a panel texture runs true along the flow. */
function planUV(g, side = false) {
  const P = g.attributes.position, uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) { uv[i * 2] = -P.getX(i); uv[i * 2 + 1] = side ? P.getY(i) : P.getZ(i); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export function buildPropulsion(ctx) {
  const { P, anim } = ctx;
  const D = FR.ductRings();
  const cowlRings = FR.COWL_TAUS.map((t) => FR.cowlRing(t));
  const iSplit = D.st.findIndex((s) => s != null && s >= SM(9.4));
  anim.turbine = M.turbineGlow().clone();
  anim.turbine.emissiveIntensity = 0;
  anim.glows = [];
  anim.plumes = [];

  for (const side of [1, -1]) {
    const R = side > 0 ? 'right' : 'left';
    const sideRings = (rings) => (side > 0 ? rings : rings.map(mirrorPts));
    const zc = FR.ENG_Z * side, yc = FR.ENG_Y;

    // ---------------------------------------------------------------- caret inlet cowl and lip
    const cowl = FR.gridSurface(sideRings(cowlRings), { closed: true });
    const lipBand = lipNose(side);
    const c = P(`Caret inlet cowl (${R})`, {
      system: 'Skin & fairings', skin: true, material: 'Composite cowl, RAM-lined lips', mass: 140,
      explode: [1.0, -0.55, 1.7 * side], callout: side > 0, anchor: [X(5.95), -0.3, 1.72 * side],
      desc: 'A fixed-geometry caret inlet: the top and outer lips are both swept, so each makes an oblique shock that slows supersonic air with little loss, and their edges line up with the wing and chines. A narrow slot at the inboard wall separates the inlet from the fuselage boundary layer.',
    }, mesh(merge([cowl, lipBand]), F.skin()));
    c.userData.part.thermalRole = 'leadingEdge';

    // ---------------------------------------------------------------- inlet duct, bleed and S-duct
    const bl = [];
    // bleed plenum behind the inboard wall (between the forebody side and the duct, clear of the forward-fuselage
    // frame at 6.2 and of the throat, whose inboard wall moves inboard behind it), with a short exit duct up into the
    // fuel coolers' cooling-air duct from the diverter, so the bled air leaves with the coolers' air through their
    // exhaust grille on the spine (the production bleed exit is not published; early aircraft had inlet bleed
    // doors, which T.O. 00-105E-9 says were eliminated from aircraft 02-028 on)
    const pl0 = FR.BLEED.s0, pl1 = FR.BLEED.s1, yPl = FR.BLEED.y, zPl = FR.bleedPlenumZ();
    bl.push(FR.pipe([[6.38, yPl + 0.18, side * zPl], [6.38, yPl + 0.215, side * (zPl + 0.015)], [6.38, yPl + 0.235, side * 0.762]], 0.03, 8, 24));   // (ending just inside the coolers' air duct)
    P(`Inlet throat & boundary-layer bleed (${R})`, {
      system: 'Propulsion', material: 'Composite duct, perforated titanium bleed panels', mass: 110,
      explode: [0.55, -0.35, 1.25 * side],
      desc: 'From the lip back to the throat the upper and inboard compression surfaces are perforated: slow, low-energy boundary-layer air is sucked off through thousands of small holes so the engine sees uniform flow. It is fixed bleed — there are no moving ramps in a caret inlet.',
    }, mesh(ductLiner(side, 0, iSplit), ductFinish(), { cast: false }));
    P(`Inlet bleed plenum & exit duct (${R})`, {
      system: 'Propulsion', material: 'Composite plenum and duct', mass: 14,
      explode: [0.9, 0.35, 1.5 * side],
      desc: 'The bleed air collects in a plenum behind the perforated wall, between the forebody side and the duct, and a short duct passes it into the fuel coolers\' cooling-air duct, so it leaves with their air through the exhaust grille on the spine behind the canopy (exit arrangement not published; routing approximate).',
    }, [mesh(merge(bl), F.ductDark()), kitGroup((k) => k.at(X((pl0 + pl1) / 2), yPl, side * zPl, () => bleedPlenum(k, pl1 - pl0, FR.BLEED.h, FR.BLEED.w, side, (pl0 + pl1) / 2 - 6.38)))]);
    {
      // fixed exit grilles on the spine behind the cockpit: the air-cooled fuel coolers' exhaust (T.O. 00-105E-9 top
      // panel map, "ACFC exhaust doors" #4236 right / #4235 left), a saw-toothed frame with slats across it
      const AC = FR.ACFC, s0 = AC.s0, s1 = AC.s1;
      const pt = (s, u) => { const z = side * lerp(AC.z0, AC.z1, u); return [X(s), FR.topAt(s, Math.abs(z)) + 0.003, z]; };
      const frame = slab(toothedGrid(pt, [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => lerp(s0, s1, f)), { width: AC.z1 - AC.z0 }), () => [0, -0.015, 0], new THREE.Vector3(0, 1, 0));
      // the louvre slots: dark strips laid on the door's outer face (flush: 5–9 mm over the skin, just proud of the door face so they read as slots), following the deck's
      // curve across the grille (the slats are set in the opening, not standing up out of the skin)
      const slats = [];
      for (let k = 1; k < 9; k++) {
        const s = lerp(s0 + 0.05, s1 - 0.05, k / 9);
        const za = AC.z0 + 0.03, zb = AC.z1 - 0.03;
        const row = (ds) => [...Array(9).keys()].map((i) => { const z = lerp(za, zb, i / 8); return [X(s + ds), FR.topAt(s + ds, z) + 0.009, side * z]; });
        slats.push(slab([row(-0.014), row(0.014)], () => [0, -0.004, 0], new THREE.Vector3(0, 1, 0)));
      }
      P(`Fuel-cooler exhaust grille (${R})`, {
        system: 'Skin & fairings', skin: true, material: 'Composite grille frame with angled slats, saw-tooth edges', mass: 4,
        explode: [0.3, 1.6, 1.5 * side],
        desc: 'Fixed grilles on the spine just behind the canopy let out the air that has passed through the air-cooled fuel coolers beneath them (T.O. 00-105E-9 calls them the ACFC exhaust doors); the model also leads the inlet bleed out here, which is an assumption. The T.O. notes that the inlet bleed doors of early aircraft were eliminated from aircraft 02-028 on.',
      }, [mesh(frame, F.door()), mesh(merge(slats), F.ductDark()), kitGroup((k) => {
        // under the frame: the raked vanes that turn the cooling air aft, between two side rails
        const zm = (AC.z0 + AC.z1) / 2, wv = AC.z1 - AC.z0 - 0.09;
        for (let j = 1; j < 14; j++) { const s = lerp(s0 + 0.09, s1 - 0.09, j / 14), y = FR.topAt(s, zm) - 0.024, roll = Math.atan2(FR.topAt(s, zm + 0.1) - FR.topAt(s, zm - 0.1), 0.2); k.at(X(s), y, side * zm, [-side * roll, 0, 0], () => k.box('laminateRib', 0.03, 0.003, wv, null, [0, 0, 0.6], 0.001)); }
      })]);
    }
    P(`Serpentine inlet duct (${R})`, {
      system: 'Propulsion', material: 'Composite duct with radar-absorbent lining', mass: 160,
      explode: [0, -0.15, 1.0 * side], callout: side > 0, anchor: [X(SM(10.6)), FR.ductSpan(SM(10.6), 0.6).hi, 0.6 * side],
      desc: 'From the caret inlet the duct climbs and swings inboard over the weapons bay, then turns back down and outboard onto the engine, about 6 m in all (Lockheed Martin gives its length as 6.35 diameters). The serpentine ducts keep the fan faces — normally the brightest radar reflectors on a jet — out of line of sight from any exterior view, and an absorbent lining soaks up energy that bounces in. The real duct shape is not published; the model\'s is solved so that no straight line from outside reaches its fan face.',
    }, mesh(ductLiner(side, iSplit, null,
      // open in the roof inside the inlet-bypass plenum's foot, so the spilled air has a way out of the duct (only
      // facets wholly inside the foot, so the foot stands on unbroken roof all round the opening)
      (q) => { const BP = FR.BYPASS; return !q.every((p) => { const sv = FR.SN - p[0], zv = Math.abs(p[2]), sp = FR.ductSpan(sv, zv); return sv > BP.s0 + 0.08 && sv < BP.s1 - 0.08 && zv > BP.z0 + 0.085 && zv < BP.z1 - 0.12 && sp && p[1] > (sp.lo + sp.hi) / 2; }); },
    ), ductFinish()));
    {
      // bypass (spill) doors on the upper fuselage over the ducts' crossover, either side of the refuelling receptacle:
      // three louvre panels each side (FR.BYPASS), each over a short plenum off the duct's roof
      const BP = FR.BYPASS, n = 3, gapZ = 0.02, wz = (BP.z1 - BP.z0 - (n - 1) * gapZ) / n;
      anim.bypass = anim.bypass || [];
      const pivots = [], plen = [];
      for (let k = 0; k < n; k++) {
        const za = BP.z0 + k * (wz + gapZ), zb = za + wz;
        const pt = (s, u) => { const z = side * lerp(za, zb, u); return [X(s), FR.topAt(s, Math.abs(z)) + 0.003, z]; };
        const door = slab(toothedGrid(pt, [BP.s0, (BP.s0 + BP.s1) / 2, BP.s1], { width: wz }), () => [0, -0.02, 0], new THREE.Vector3(0, 1, 0));
        const hd = hinge(mesh(door, F.door()), new THREE.Vector3(X(BP.s1), FR.topAt(BP.s1, za), side * za), new THREE.Vector3(X(BP.s1), FR.topAt(BP.s1, zb), side * zb), new THREE.Vector3(X(BP.s0), 0.6, side * (za + zb) / 2), new THREE.Vector3(0, 1, 0));
        anim.bypass.push(hd);
        pivots.push(hd.pivot);
      }
      P(`Inlet bypass door (${R})`, {
        system: 'Skin & fairings', skin: true, material: 'Composite louvre doors with saw-tooth edges, hydraulically actuated', mass: 9, count: 3,
        explode: [-0.2, 1.75, 1.2 * side],
        desc: 'When the engine needs less air than the fixed caret inlet captures, these louvre doors on the upper fuselage over the duct open to spill the surplus overboard, keeping the inlet shock system stable instead of letting it buzz (T.O. 00-105E-9 shows them either side of the refuelling receptacle). It matters at the Mach 1.5-plus the F-22 cruises at on dry power.',
      }, pivots);
      // plenum: a collar on the duct's roof under the doors, up to the door opening
      const roof = (sv, zz) => { const sp = FR.ductSpan(sv, zz); return sp ? sp.hi : FR.topAt(sv, zz) - 0.12; };
      const fs = [BP.s0 + 0.08, BP.s1 - 0.08], fz = [BP.z0 + 0.085, BP.z1 - 0.12], ms = [BP.s0 + 0.01, BP.s1 - 0.01], mz = [BP.z0 + 0.075, BP.z1 - 0.005];
      const loop = (sa, za, f) => {
        const out = [];
        for (let k = 0; k < 6; k++) out.push(f(lerp(sa[0], sa[1], k / 6), za[0]));
        for (let k = 0; k < 4; k++) out.push(f(sa[1], lerp(za[0], za[1], k / 4)));
        for (let k = 0; k < 6; k++) out.push(f(lerp(sa[1], sa[0], k / 6), za[1]));
        for (let k = 0; k < 4; k++) out.push(f(sa[0], lerp(za[1], za[0], k / 4)));
        return out;
      };
      const foot = loop(fs, fz, (sv, zz) => [X(sv), roof(sv, zz) + 0.002, side * zz]);
      // (the mouth meets the closed doors' underside, 2 cm under the skin, all round the door opening, so the plenum is
      // sealed to the doors; inboard it stops outboard of the upper longeron, which runs under the doors' inboard land)
      const mouth = loop(ms, mz, (sv, zz) => [X(sv), FR.topAt(sv, zz) - 0.019, side * zz]);
      plen.push(FR.gridSurface([foot, mouth], { closed: true, uv: 'n' }));
      // louvres across the port in the duct's roof, each blade tilted aft, and the plenum's bolted rims
      const slats = [], rims = [], NB = 11, pitch = (fs[1] - fs[0]) / NB;
      for (let b = 0; b < NB; b++) {
        const sv = fs[0] + (b + 0.5) * pitch, row = (ds, up) => [...Array(6).keys()].map((q) => { const zz = lerp(fz[0], fz[1], q / 5); return [X(sv + ds), roof(sv + ds, zz) + up, side * zz]; });
        slats.push(slab([row(-pitch * 0.56, 0.006), row(pitch * 0.56, 0.022)], () => [0, 0.003, 0]));
      }
      for (const [lp, dy] of [[foot, 0.004], [mouth, -0.004]]) { const c = new THREE.CatmullRomCurve3(lp.map((q) => new THREE.Vector3(q[0], q[1] + dy, q[2])), true, 'catmullrom', 0); rims.push(new THREE.TubeGeometry(c, 120, 0.005, 8, true)); }
      P(`Inlet bypass duct (${R})`, {
        system: 'Propulsion', material: 'Composite plenum off the top of the S-duct', mass: 10,
        explode: [-0.2, 1.25, 1.35 * side],
        desc: 'A short plenum taps the roof of the serpentine duct where it crosses over toward the engine and leads straight up to the bypass doors, so spilled air leaves before it reaches the engine (plenum shape approximate).',
      }, [mesh(merge(plen), F.duct()), mesh(merge(slats), F.wheelDark()), mesh(merge(rims), F.alu())]);
    }

    // ---------------------------------------------------------------- F119 fan
    const E = FR.F119;
    // the engine's modules are drawn in the engine's own frame (f119.js) and shared by both sides
    const tor = (r, t, s0, seg = 40) => new THREE.TorusGeometry(r, t, 6, seg).rotateY(Math.PI / 2).translate(X(s0), yc, zc);
    const placed = (meshes) => { const g = new THREE.Group(); g.position.set(0, yc, zc); for (const m of meshes) g.add(m); return g; };
    {
      const fan = P(`F119 fan (${R})`, {
        system: 'Propulsion', material: 'Hollow wide-chord titanium blades linear-friction-welded to their discs (blisks), Alloy C stators', mass: 480,
        explode: [1.3, 0.55, 0.45 * side], callout: side > 0, anchor: [X(EM(13.62)), yc + 0.4, zc],
        desc: 'Three shroudless fan stages driven by the single-stage LP turbine, each a blisk: hollow wide-chord titanium blades linear-friction-welded to their disc, with Alloy C stator rows between. The fan face is 38 in (0.97 m) across, and with a bypass ratio of 0.30 about 23 % of the air flows around the core (blade counts illustrative; the whole F119 weighs about 2,270 kg).',
      }, placed(F119.fan()));
      fan.userData.part.thermalRole = 'fan';
      fan.userData.part.xrayWeight = 0.45;
    }
    {
      const ig = P(`F119 variable inlet guide vanes (${R})`, {
        system: 'Propulsion', material: 'Burn-resistant titanium (Alloy C) vanes on spindles, unison ring and actuator', mass: 30,
        explode: [1.75, 0.3, 0.45 * side],
        desc: 'The first row of vanes is variable: a unison ring round the case, moved by a FADEC-controlled actuator, turns all 22 vanes together to set the angle at which air meets the first fan rotor, which widens the stall and surge margin (vane count illustrative).',
      }, placed(F119.igv()));
      ig.userData.part.thermalRole = 'fan';
      ig.userData.part.xrayWeight = 0.5;
    }
    {
      const cs = P(`F119 bypass duct & outer case (${R})`, {
        system: 'Propulsion', skin: true, material: 'Burn-resistant titanium (Alloy C) case, axially split for maintenance', mass: 150,
        explode: [0.7, 1.75, 0.95 * side],
        desc: 'The outer case is 48 in (1.22 m) across. Between it and the core cowl runs the bypass duct, which carries cool fan air past the hot core to the augmentor and nozzle. The case splits along its length, so modules can be changed without pulling the whole engine apart (drawn faint in X-ray so the core shows).',
      }, placed(F119.caseHalf(1)()));
      cs.userData.part.thermalRole = 'fan';
      cs.userData.part.xrayWeight = 0.5;
      const lo = P(`F119 outer case, lower half & plumbing (${R})`, {
        system: 'Propulsion', skin: true, material: 'Burn-resistant titanium (Alloy C) half-case, fuel, oil and hydraulic lines, harness', mass: 110,
        explode: [0.7, -1.75, 0.95 * side],
        desc: 'The lower half of the split case, with the engine’s plumbing on it. Pratt & Whitney laid the F119’s external units and lines on the underside in a single layer, so any of them can be changed without disturbing another, using a small kit of ordinary hand tools.',
      }, placed(F119.caseHalf(-1)()));
      lo.userData.part.thermalRole = 'fan';
      lo.userData.part.xrayWeight = 0.5;
    }
    {
      const hpc = P(`F119 HP compressor (${R})`, {
        system: 'Propulsion', material: 'Titanium and nickel blisks, burn-resistant Alloy C stators', mass: 300,
        explode: [0.6, 0.55, 0.55 * side],
        desc: 'Six stages (the F100 needed ten) raise the core pressure so that the whole engine reaches an overall pressure ratio of about 26:1. Its stators are a burn-resistant titanium alloy, because a titanium fire in a compressor can otherwise sustain itself.',
      }, placed(F119.hpc()));
      hpc.userData.part.thermalRole = 'compressor';
      hpc.userData.part.xrayWeight = 0.35;
    }
    {
      P(`F119 shafts & bearings (${R})`, {
        system: 'Propulsion', material: 'Steel / nickel shafts, M50 rolling-element bearings in oil-wetted sumps', mass: 120,
        explode: [0.3, -0.75, 0.4 * side],
        desc: 'Two concentric spools: a slim LP shaft runs inside the HP drum from the LP turbine to the fan, and the two turn in opposite directions. Five bearings (the one between the turbines is an intershaft bearing) sit in sealed sumps fed by the lube system (bearing count approximate).',
      }, placed(F119.shafts()));
    }
    {
      const comb = P(`F119 annular combustor (${R})`, {
        system: 'Propulsion', material: 'Floatwall liner of cooled high-cobalt alloy panels', mass: 140,
        explode: [0.1, 0.6, 0.6 * side],
        desc: 'A short annular combustor fed by a ring of fuel injectors from a manifold (count illustrative). Its Floatwall liner is made of separate, air-cooled panels with no welds, so thermal cycling cannot start cracks at weld seams; it burns cleanly with little smoke.',
      }, placed(F119.combustor()));
      comb.userData.part.thermalRole = 'combustor';
    }
    {
      const hpt = P(`F119 HP turbine (${R})`, {
        system: 'Propulsion', material: 'Single-crystal nickel superalloy blades, impingement cooled', mass: 170,
        explode: [-0.4, 0.6, 0.6 * side],
        desc: 'One stage of single-crystal blades drives the six-stage compressor. The gas reaching it is around 1,900 K (about 3,000 °F), hotter than the alloy can survive, so compressor air is blown through each hollow blade and out of tiny holes as a protective film.',
      }, placed(F119.hpt()));
      hpt.userData.part.thermalRole = 'turbine';
      hpt.userData.part.xrayWeight = 0.4;
    }
    {
      const lpt = P(`F119 LP turbine (${R})`, {
        system: 'Propulsion', material: 'Nickel superalloy', mass: 150,
        explode: [-0.8, 0.6, 0.6 * side],
        desc: 'A single LP stage turns the three-stage fan through the LP shaft. The two spools spin in opposite directions, which cancels much of their gyroscopic moment when the jet manoeuvres hard (the vanes between the turbines were kept).',
      }, placed(F119.lpt()));
      lpt.userData.part.thermalRole = 'turbine';
      lpt.userData.part.xrayWeight = 0.4;
    }
    {
      const aug = P(`F119 augmentor (${R})`, {
        system: 'Propulsion', material: 'Nickel / cobalt alloys, ceramic RAM-coated vanes, perforated cooling liner', mass: 380,
        explode: [-1.3, 0.55, 0.6 * side],
        desc: 'The three-zone afterburner lifts thrust from about 116 kN dry to the 156 kN class. Instead of spray bars and V-gutters, fuel is injected from thick curved vanes coated with radar-absorbent ceramic, which also hold the flame and block any view of the turbine (vane count illustrative); a perforated liner keeps bypass air between flame and casing.',
      }, placed(F119.augmentor()));
      aug.userData.part.thermalRole = 'augmentor';
      aug.userData.part.xrayWeight = 0.45;
      const glow = mesh(new THREE.CircleGeometry(0.45, 32).rotateY(-Math.PI / 2).translate(X(EM(17.2)), yc, zc), anim.turbine, { cast: false });
      glow.userData.fx = true;
      glow.visible = false;            // shown by update() only while the engines run
      aug.add(glow);
      anim.glows.push({ mesh: glow, part: aug });
    }
    // ---------------------------------------------------------------- 2-D vectoring nozzle
    // the nozzle ends at s 16.5 between the tail booms (NAWDC top and bottom views: chevron trailing edges at
    // 16.25–16.65), ahead of the stinger and the boom ends; its upper and lower external flaps start where the full
    // aft-fuselage section ends (S_BE) and close the top and bottom between the boom and the stinger
    {
      const sx = (s) => X(s);
      const NW = 0.5;                       // half width between the sidewalls
      const S_EXIT = EM(18.52), S_THR = EM(17.74), S_CONV = EM(17.5), S_EXT = FR.S_BE;
      // fixed: transition duct (round → rectangular) and sidewalls
      const tr = [];
      // (its top kept 2 cm under the aft deck, which slopes down over the nozzles)
      for (const [s, k, w, h] of [[EM(17.18), 2, 0.99, 0.99], [EM(17.28), 2.6, 0.99, 0.94], [EM(17.4), 3.6, 0.98, 0.8], [S_CONV, 6, 0.96, 0.66]]) tr.push(FR.superRing(sx(s), zc, yc, w, h, 28, k).map(([x, y, z]) => [x, Math.min(y, FR.topAt(FR.SN - x, Math.abs(z)) - 0.02), z]));
      const trans = FR.gridSurface(tr, { closed: true, uv: 'n' });
      const walls = [], seals = [], ribs = [];
      const w0 = EM(17.5), w1 = EM(18.45);
      // underside of the upper external flap over the wall, 5 mm clear (the deck itself ahead of the flap)
      const under = (s, z) => {
        const y0 = FR.upperB(S_EXT, Math.abs(z)) - 0.004, t = Math.min(1, (s - S_EXT) / (S_EXIT - S_EXT));
        return s <= S_EXT ? FR.topAt(s, Math.abs(z)) - 0.02 : lerp(y0, yc + 0.3, t) + 0.035 * Math.sin(Math.PI * t) * t - lerp(0.035, 0.014, t) - 0.005;
      };
      for (const dz of [-NW, NW]) {
        const grid = [];
        for (const s of [0, 0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88, 1].map((f) => lerp(w0, w1, f))) {
          const t = (s - w0) / (w1 - w0);
          // (the bottom mirrors the top about the nozzle's axis, so it stays inside the lower external flap too)
          const top = Math.min(yc + lerp(0.58, 0.32, t), under(s - 0.3 * t, zc + dz), under(s, zc + dz)), bot = Math.max(yc + lerp(-0.58, -0.31, t), 2 * yc - top);
          // (the wall ends in a notch at mid-height, where the beak beside the nozzle begins)
          grid.push([0, 0.25, 0.5, 0.75, 1].map((v) => [sx(s - 0.3 * t * (1 - Math.abs(2 * v - 1))), lerp(top, bot, v), zc + dz]));
        }
        const e = grid[grid.length - 1], q = e.map((p) => [FR.SN - p[0] + 0.004, p[1], p[2] - Math.sign(dz) * 0.018]);
        seals.push(FR.pipe([q[0], q[1], q[2]], 0.009, 6, 4), FR.pipe([q[2], q[3], q[4]], 0.009, 6, 4));
        ribs.push(wallRibs(grid, Math.sign(dz)).geo);
        walls.push(slab(grid, () => [0, 0, dz > 0 ? -0.04 : 0.04], new THREE.Vector3(0, 0, Math.sign(dz))));
      }
      // fixed convergent flaps set the throat; the divergent (vectoring) flaps swing about the throat;
      // the external flaps hinge at their front edges and follow.
      const fw = NW - 0.04;
      const flapPts = (sgn, s0, s1, y0, y1, cut) => toothedGrid((s, u) => [sx(s), yc + sgn * lerp(y0, y1, (s - s0) / (s1 - s0)), zc + lerp(-fw, fw, u)],
        cut ? [s0, lerp(s0, s1, 0.33), lerp(s0, s1, 0.66), s1] : [s0, s1], { width: 2 * fw, fore: false, aft: cut, cut: true });
      const conv = (sgn) => slab(flapPts(sgn, S_CONV, S_THR, 0.32, 0.21, false), () => [0, sgn * 0.035, 0]);
      // Each flap ends in one large chevron, its edges swept like the planform's, not in a row of small teeth
      // (photographs of the jet from behind). TE(u): station of the trailing edge across the flap
      const TE = (u, tip = S_EXIT + 0.1) => tip - 0.86 * NW * Math.abs(2 * u - 1);
      const US = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1], TS = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1];
      const divY = (s) => lerp(0.21, 0.262, (s - S_THR) / (S_EXIT - S_THR));
      const div = (sgn) => { const g = slab(TS.map((t) => US.map((u) => { const s = lerp(S_THR, TE(u, S_EXIT + 0.075), t); return [sx(s), yc + sgn * divY(s), zc + lerp(-fw, fw, u)]; })), (p) => [0, sgn * lerp(0.05, 0.02, clamp01((FR.SN - p[0] - S_THR) / 0.9)), 0], new THREE.Vector3(0, -sgn, 0)); return planUV(g); };
      const throat = new THREE.Vector3(sx(S_THR), yc, zc);
      const pivot = new THREE.Group();
      pivot.position.copy(throat);
      const inner = new THREE.Group();
      inner.position.copy(throat).multiplyScalar(-1);
      pivot.add(inner);
      inner.add(mesh(merge([div(1), div(-1)]), F.nozzleHot()));
      // the flaps' cold sides: shallow machined pockets between ribs, hinge knuckles along the leading edge
      const cold = (g, sgn, sa, ya, sb, yb, o) => g.add(kitGroup((k) => along(k, new THREE.Vector3(sx(sa), yc + sgn * ya, zc), new THREE.Vector3(sx(sb), yc + sgn * yb, zc), new THREE.Vector3(0, sgn, 0), () => flapBack(k, 'nozzleRib', Math.hypot(sb - sa, yb - ya), 2 * fw, 0.006, o))));
      for (const sgn of [1, -1]) cold(inner, sgn, S_THR, 0.26, S_EXIT + 0.06, divY(S_EXIT + 0.06) + 0.0205, { nl: 12, nx: 6, hinge: [0.02], r: 0.013, taper: 1 - (0.86 * NW) / (S_EXIT + 0.06 - S_THR) });
      // plume (effect)
      const pm = plumeMaterial({ core: 0xfff3d6, outer: 0xff6a20, diamonds: 1.2 });
      const plume = plumeMesh(0.3, 0.12, 6.5, pm);
      plume.rotation.z = -Math.PI / 2;
      plume.scale.set(1, 1, 1.5);
      plume.position.set(sx(S_EXIT + 0.03), yc, zc);
      const core = plumeMesh(0.2, 0.05, 3.2, plumeMaterial({ core: 0xffffff, outer: 0x9fb8ff, diamonds: 2 }));
      core.rotation.z = -Math.PI / 2;
      core.scale.set(1, 1, 1.45);
      core.position.copy(plume.position);
      inner.add(plume, core);
      anim.plumes.push(pm, core.material);
      // external flaps: the upper one starts on the aft deck (its leading edge follows the deck's own curve), the
      // lower one on the flat bottom; both close to the divergent flaps' trailing edges
      const ext = (sgn) => {
        const yLE = (z) => (sgn > 0 ? FR.upperB(S_EXT, Math.abs(z)) - 0.004 : -FR.bD(S_EXT) + 0.004);
        const yTE = yc + sgn * 0.3;
        const front = new THREE.Vector3(sx(S_EXT), yLE(zc), zc);
        const p = new THREE.Group();
        p.position.copy(front);
        const g = new THREE.Group();
        g.position.copy(front).multiplyScalar(-1);
        p.add(g);
        const grid = TS.map((k) => US.map((u) => {
          const s = lerp(S_EXT, TE(u), k), t = (s - S_EXT) / (S_EXIT - S_EXT), z = zc + lerp(-NW - 0.002, NW + 0.002, u);
          return [sx(s), lerp(yLE(z), yTE, t) + sgn * 0.035 * Math.sin(Math.PI * Math.min(1, t)) * t, z];
        }));
        g.add(mesh(slab(grid, (p, r) => [0, -sgn * lerp(0.035, 0.014, r / (TS.length - 1)), 0], new THREE.Vector3(0, sgn, 0)), F.wing()));
        // shallow ribs on the inner face, drawn from the flap's own surface
        const on = (k, u, d) => { const q = S_EXT + (TE(u) - S_EXT) * k, t = (q - S_EXT) / (S_EXIT - S_EXT), z = zc + lerp(-NW - 0.002, NW + 0.002, u); return [sx(q), lerp(yLE(z), yTE, t) + sgn * (0.035 * Math.sin(Math.PI * Math.min(1, t)) * t - lerp(0.035, 0.014, k) + 0.003 - d), z]; };
        const rib = [], K = [0.03, 0.15, 0.27, 0.39, 0.51, 0.63], U = [0.06, 0.17, 0.28, 0.39, 0.5, 0.61, 0.72, 0.83, 0.94];
        for (const u of U) rib.push(slab([0, 0.008].map((d) => K.map((k) => on(k, u, d))), () => [0, 0, 0.004]));
        for (const k of K) rib.push(slab([0, 0.008].map((d) => U.map((u) => on(k, u, d))), () => [0.004, 0, 0]));
        g.add(mesh(merge(rib), F.laminateRib()));
        return p;
      };
      const extU = ext(1), extL = ext(-1);
      anim.tvc.push({ pivot, extU, extL });
      const tp = P(`Nozzle transition duct & sidewalls (${R})`, {
        system: 'Propulsion', material: 'Burn-resistant titanium (Alloy C) and nickel alloy, ceramic-coated hot walls', mass: 170,
        explode: [-2.2, 0.75, 0.85 * side],
        desc: 'The fixed part of the 2-D nozzle: a transition duct that turns the round augmentor exit into a rectangle, and flat sidewalls 1.0 m apart that carry the flap hinges. The nozzle ends between the tail booms, which, with the flat sides and the rectangular exit, shield the hot turbine from view.',
      }, [mesh(trans, F.nozzleIn()), raw(ductHoops(tr, (p) => FR.topAt(FR.SN - p.x, Math.abs(p.z)) - 0.007), F.nozzleRib()), raw(merge(ribs), F.nozzleRib()), mesh(planUV(merge(walls), true), F.nozzleWall()), mesh(merge(seals), F.black())]);
      tp.userData.part.thermalRole = 'nozzle';
      const convBack = new THREE.Group();
      for (const sgn of [1, -1]) cold(convBack, sgn, S_CONV, 0.355, S_THR, 0.245, { nl: 12, nx: 4, hinge: [0.03, 0.97], r: 0.011 });
      const cv = P(`Nozzle convergent flaps (${R})`, {
        system: 'Propulsion', material: 'Cooled nickel-alloy flaps', mass: 70,
        explode: [-2.45, -0.75, 0.85 * side],
        desc: 'Upper and lower convergent flaps squeeze the flow down to the throat, the narrowest point, where it reaches the speed of sound. The throat area is fully variable: it opens up for afterburner, when the hotter, larger-volume gas needs more room.',
      }, [mesh(planUV(merge([conv(1), conv(-1)])), F.nozzleHot()), convBack]);
      cv.userData.part.thermalRole = 'nozzle';
      const dv = P(`Nozzle divergent (vectoring) flaps (${R})`, {
        system: 'Propulsion', material: 'Burn-resistant titanium (Alloy C) and nickel flaps, chevron trailing edges', mass: 150,
        explode: [-3.1, 0.3, 0.85 * side], callout: side > 0, anchor: [X(S_EXIT - 0.2), yc + 0.27, zc],
        desc: 'Two wedge-shaped divergent flaps let the supersonic jet expand after the throat, and swing it ±20° in pitch to give pitch control even when the tail has too little airflow to bite. They also flatten the plume so it mixes and cools faster, cutting the infrared signature.',
      }, pivot);
      dv.userData.part.thermalRole = 'nozzle';
      const ex = P(`Nozzle external flaps (${R})`, {
        system: 'Propulsion', material: 'Composite / titanium outer flaps, chevron trailing edges', mass: 60,
        explode: [-2.8, 0.95, 1.05 * side],
        desc: 'The long outer flaps above and below hinge at their front edges, where the aft deck and the belly end, and follow the divergent flaps, keeping the outer mould line smooth; each trailing edge is one large chevron whose sides match the planform angles.',
      }, [extU, extL]);
      ex.userData.part.thermalRole = 'nozzle';
      // nozzle actuators: two above and two below, between the convergent flaps and the external flaps,
      // each with a supply and return line from the engine
      // Each lies in the wedge between the convergent / divergent flaps and the external flap, along the middle of
      // that gap, so it stays under the external flap's skin (closed, the gap is 5 cm deep at the actuator's head).
      const acts = [], lines = [];
      const extIn = (sgn, s, z) => {                       // inner face of the external flap, height above the axis
        const yLE = sgn > 0 ? FR.upperB(S_EXT, Math.abs(z)) - 0.004 : -FR.bD(S_EXT) + 0.004, t = (s - S_EXT) / (S_EXIT - S_EXT);
        return sgn * (lerp(yLE, yc + sgn * 0.3, t) + sgn * 0.035 * Math.sin(Math.PI * Math.min(1, t)) * t - yc) - 0.035;
      };
      const flapOut = (s) => (s < S_CONV ? 0.355 : s < S_THR ? lerp(0.32, 0.21, (s - S_CONV) / (S_THR - S_CONV)) + 0.035 : lerp(0.21, 0.25, (s - S_THR) / (S_EXIT - S_THR)) + 0.035);
      const a0 = EM(17.815) - 0.135, a1 = a0 + 0.27, r1 = EM(18.0) + 0.08;
      const up = new THREE.Vector3(0, 1, 0);
      const between = (p, q, r0, r1b, seg) => {
        const d = new THREE.Vector3().subVectors(q, p), L = d.length();
        return new THREE.CylinderGeometry(r1b, r0, L, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
      };
      for (const dz of [-0.28, 0.28]) {
        for (const sgn of [1, -1]) {
          const z = zc + dz, mid = (s) => (extIn(sgn, s, z) + flapOut(s)) / 2;
          const yA = mid(a0), yR = mid(r1), yAt = (s) => yA + ((yR - yA) * (s - a0)) / (r1 - a0);
          const pA = new THREE.Vector3(sx(a0), yc + sgn * yAt(a0), z), pB = new THREE.Vector3(sx(a1), yc + sgn * yAt(a1), z), pR = new THREE.Vector3(sx(r1), yc + sgn * yAt(r1), z);
          acts.push(between(pA, pB, 0.02, 0.018, 10), between(pB, pR, 0.009, 0.009, 8));
          // (kept 3 cm inside the deck, the belly and the external flap all the way)
          const cap = (s, zz) => (s < S_EXT ? (sgn > 0 ? FR.upperB(s, Math.abs(zz)) - yc : FR.bD(s) + yc) - 0.03 : extIn(sgn, s, zz) - 0.015);
          const lp = [[EM(15.0), 0.573, dz * 0.6], [EM(16.4), 0.55, dz * 0.8], [EM(16.9), 0.525, dz * 0.9], [EM(17.3), 0.5, dz], [(EM(17.3) + a0) / 2, (0.5 + yA) / 2, dz], [a0 - 0.02, yA + 0.005, dz]];
          lines.push(FR.pipe(lp.map(([s, h, d]) => [s, yc + sgn * Math.min(h, cap(s, zc + d)), zc + d]), 0.008, 5, 30));
        }
      }
      P(`Nozzle actuators (${R})`, {
        system: 'Propulsion', material: 'Linear actuators with supply and return lines along the augmentor case (working fluid not published)', mass: 50, count: 4,
        explode: [-2.2, -0.45, 1.25 * side],
        desc: 'Four linear actuators move the flaps together to set throat and exit areas, and differentially to vector the jet, on FADEC command. Lines along the augmentor case bring their working fluid from the engine; whether the F119 uses fuel or hydraulic fluid for this is not published, so treat the plumbing as approximate.',
      }, [mesh(merge(acts), F.hyd()), mesh(merge(lines), F.pipe())]);
    }
    // ---------------------------------------------------------------- gearbox, AMAD, engine fuel, lube, ignition, mounts
    // Under the front of each engine (T.O. 00-105E-9 bottom panel map: AMAD bay screens at ≈ 11.3–11.7 and the air
    // turbine starter's exhaust screens at ≈ 12.0–12.4, inboard of the main-gear wells): the airframe-mounted
    // accessory drive (FR.AMAD) with the generator on its front face and the starter and hydraulic pumps on its aft
    // face, and behind it the engine's own gearbox, joined to it by the power take-off shaft
    {
      const AM = FR.AMAD, az = AM.z * side, ay = AM.y;
      // engine-mounted gearbox under the fan case's aft end, driven by a radial tower shaft from the HP spool
      const G0 = 12.2, G1 = 12.7, gy = -0.79, gm = (G0 + G1) / 2;
      const g = [];
      g.push(new THREE.BoxGeometry(G1 - G0, 0.11, 0.34).translate(X(gm), gy, zc));
      g.push(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 12).translate(X(12.36), gy + 0.11, zc));             // tower-shaft housing up into the case
      for (const s of [12.3, 12.58]) g.push(new THREE.CylinderGeometry(0.042, 0.042, 0.05, 12).rotateX(Math.PI / 2).translate(X(s), gy, zc - side * 0.19));   // drive pads on the inboard face
      g.push(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14).rotateZ(Math.PI / 2).translate(X(G0 - 0.02), gy - 0.02, zc));   // PTO pad on the front face
      P(`F119 accessory gearbox (${R})`, {
        system: 'Propulsion', material: 'Aluminium / magnesium gear case, steel gears, mounted under the fan case', mass: 55,
        explode: [0.2, -0.95, 0.55 * side],
        desc: 'The engine-mounted gearbox takes power off the HP spool through a radial tower shaft and drives the engine\'s own fuel, augmentor and lube pumps; a power take-off pad on its front face drives the shaft forward to the airframe gearbox.',
      }, mesh(merge(g), F.boxLight()));
      // power take-off shaft forward to the AMAD, with flexible diaphragm couplings at both ends
      const pA = new THREE.Vector3(X(G0 - 0.04), gy - 0.02, zc), pB = new THREE.Vector3(X(AM.s1 + 0.02), ay - 0.01, az);
      const sh = [FR.pipe([[G0 - 0.04, pA.y, pA.z], [(G0 + AM.s1) / 2, (pA.y + pB.y) / 2, (pA.z + pB.z) / 2], [AM.s1 + 0.02, pB.y, pB.z]], 0.026, 10, 4)];
      for (const q of [pA, pB]) sh.push(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 14).rotateZ(Math.PI / 2).translate(q.x, q.y, q.z));
      P(`Power take-off shaft (${R})`, {
        system: 'Propulsion', material: 'Steel shaft with flexible diaphragm couplings', mass: 6,
        explode: [0.45, -1.35, 0.95 * side],
        desc: 'A short, fast-turning shaft carries engine power out of the engine to the airframe-mounted accessory drive just ahead of it; its flexible couplings let the engine grow and move on its mounts without loading the gearboxes. During a start, power flows the other way along it to spin the engine up.',
      }, mesh(merge(sh), F.steel()));
      const am = [new THREE.BoxGeometry(AM.s1 - AM.s0, AM.h, AM.w).translate(X((AM.s0 + AM.s1) / 2), ay, az)];
      for (const s of [AM.s0 + 0.03, AM.s1 - 0.03]) am.push(new THREE.BoxGeometry(0.05, AM.h + 0.03, AM.w + 0.03).translate(X(s), ay, az));   // mounting faces
      am.push(FR.cylX((AM.s0 + AM.s1) / 2, ay + AM.h / 2 + 0.03, az, 0.1, 0.03, 0.03, 10));                      // oil filler / breather
      // air turbine starter on the aft face, inboard, its exhaust down to the screens in the belly
      const st = [FR.cylX(AM.s1 + 0.11, ay - 0.01, az - side * 0.15, 0.22, 0.07, 0.065, 14)];
      st.push(FR.pipe([[AM.s1 + 0.2, ay - 0.04, az - side * 0.15], [AM.s1 + 0.27, ay - 0.08, az - side * 0.15], [AM.s1 + 0.3, -FR.bD(AM.s1 + 0.3) + 0.03, az - side * 0.15]], 0.045, 10, 6));
      P(`Airframe-mounted accessory drive (${R})`, {
        system: 'Propulsion', material: 'AMAD: aluminium gear case, steel gears, own lube system; air turbine starter on its aft face', mass: 45,
        explode: [0.3, -0.55, 1.55 * side],
        desc: 'The AMAD is the airframe gearbox under the front of the engine: it turns this side\'s 270 V DC generator (forward face) and the engine-driven hydraulic pumps (aft face), and its air turbine starter, blown by the APU, spins the engine for a start; the T.O. shows its cooling screens and the starter\'s exhaust screens in the belly. If one fails, that side loses hydraulic and electrical power; every F-22 AMAD is validated on a single depot test stand at Hill AFB.',
      }, [mesh(merge(am), F.boxLight()), mesh(merge(st), F.tiDull())]);

      const f = [];
      // on the gearbox's front face, either side of the PTO pad
      f.push(new THREE.BoxGeometry(0.12, 0.1, 0.12).translate(X(G0 - 0.06), gy - 0.005, zc + side * 0.12));       // main fuel pump
      f.push(new THREE.BoxGeometry(0.12, 0.1, 0.11).translate(X(G0 - 0.06), gy - 0.005, zc - side * 0.12));      // fuel metering unit
      f.push(FR.pipe([[G0 - 0.06, gy + 0.05, zc - side * 0.12], [G0 + 0.1, -0.715, zc - side * 0.2], [12.85, -0.66, zc - side * 0.22], [EM(14.72), yc - 0.48, zc - side * 0.14], [EM(14.79), yc - 0.3, zc - side * 0.03]], 0.016, 6, 24));
      P(`Engine fuel pump & metering unit (${R})`, {
        system: 'Propulsion', material: 'Gear-driven high-pressure pump, FADEC-controlled metering unit', mass: 40,
        explode: [0.9, -1.15, 0.65 * side],
        desc: 'On the front of the engine gearbox: the main fuel pump raises the fuel delivered by the airframe boost pumps to injection pressure, and the metering unit, set by the FADEC, meters it to the combustor\'s fuel manifold. The same fuel first cools the engine oil.',
      }, mesh(merge(f), F.boxLight()));
      const a = [];
      a.push(FR.pipe([[G1 + 0.22, gy, zc], [13.2, yc - 0.635, zc + side * 0.05], [EM(15.55), yc - 0.6, zc + side * 0.05], [EM(15.75), yc - 0.56, zc]], 0.018, 6, 20));
      a.push(tor(0.556, 0.012, EM(15.75), 40));                                                  // zone manifold in the case / liner gap
      for (let k = 0; k < 3; k++) { const ang = Math.PI + (k - 1) * 0.5; a.push(FR.pipe([[EM(15.75), yc + Math.cos(ang) * 0.556, zc + Math.sin(ang) * 0.556 * side], [EM(15.8), yc + Math.cos(ang) * 0.48, zc + Math.sin(ang) * 0.48 * side]], 0.01, 5, 2)); }
      P(`Augmentor fuel pump & zone manifolds (${R})`, {
        system: 'Propulsion', material: 'Centrifugal augmentor pump, three-zone fuel manifolds', mass: 30,
        explode: [-0.7, -1.2, 0.8 * side],
        desc: 'A separate pump on the back of the engine gearbox supplies the afterburner, whose demand is several times the dry flow. Fuel goes to three zones lit in sequence as the throttle moves through the afterburner range, feeding the injectors inside the curved augmentor vanes.',
      }, [mesh(merge(a), F.pipe()), kitGroup((k) => k.at(X(G1 + 0.11), gy, zc, [0, Math.PI, 0], () => centrifugalPump(k, 0.22, 0.065)))]);
      const o = [];
      // (the tank sits just behind the fan face, ahead of the wiring runs that cross over the engine at s 12.15–12.3)
      // (outside the bay's fire-detector loop round the fan case, outboard of the data buses that run aft over the
      // engine's inboard top, ahead of the engine-bay frame; a slim 4.5 L capsule)
      const oy = yc + 0.625, oz = zc - side * 0.28, sT = EM(13.95) - 0.33;
      o.push(new THREE.CapsuleGeometry(0.055, 0.40, 4, 12).rotateZ(Math.PI / 2).translate(X(sT), oy, oz));
      o.push(new THREE.BoxGeometry(0.12, 0.08, 0.1).translate(X(EM(13.62)), oy - 0.06, oz + side * 0.04));      // lube pump / filter
      o.push(FR.pipe([[EM(13.7), oy - 0.04, oz], [EM(13.55), yc + 0.32, zc - side * 0.18], [EM(13.5), yc + 0.12, zc - side * 0.07]], 0.012, 5));
      o.push(FR.pipe([[sT + 0.12, oy - 0.04, oz], [EM(14.6), yc + 0.5, zc - side * 0.3], [EM(15.2), yc + 0.44, zc - side * 0.2], [EM(15.38), yc + 0.2, zc - side * 0.08]], 0.012, 5));
      P(`Oil tank & lube system (${R})`, {
        system: 'Propulsion', material: 'Aluminium oil tank, lube and scavenge pumps, fuel-cooled oil cooler', mass: 25,
        explode: [0.4, 1.25, -0.5 * side],
        desc: 'A self-contained lubrication system: a tank on the upper fan case, a pump and filter, and lines to the bearing sumps; scavenge pumps return the oil through a cooler that dumps its heat into the fuel (T.O. 00-105E-9: about 6 US gal of oil per jet; position approximate).',
      }, mesh(merge(o), F.boxLight()));
      const ig = [];
      const ex = [EM(14.5), yc - 0.42, zc + side * 0.3];                         // on the case's lower outboard side, inside the bay's fire-loop envelope
      ig.push(new THREE.BoxGeometry(0.22, 0.1, 0.12).translate(X(ex[0]), ex[1], ex[2]));
      for (const ang of [-2.2, -1.2]) {
        const py = yc + Math.cos(ang) * 0.34, pz = zc + Math.sin(ang) * 0.34 * -side;
        ig.push(FR.pipe([[ex[0] + 0.1, ex[1], ex[2]], [EM(14.85), yc + Math.cos(ang) * 0.5, zc + Math.sin(ang) * 0.5 * -side], [EM(14.95), py, pz]], 0.008, 5));
        ig.push(FR.cylX(EM(14.95), py, pz, 0.05, 0.014, 0.014, 6));
      }
      P(`Ignition exciters & igniters (${R})`, {
        system: 'Propulsion', material: 'Capacitor-discharge exciter, shielded leads, two igniter plugs', mass: 8,
        explode: [0.0, -1.45, 0.75 * side],
        desc: 'A high-energy capacitor-discharge exciter fires two igniter plugs in the combustor for starting and relight; the FADEC switches them on automatically if it senses a flame-out.',
      }, mesh(merge(ig), F.copper()));

      // mounts: forward trunnions either side of the fan case on the engine-bay frame (FR.ENGINE_MOUNTS: on its aft face at the
      // wing's mid titanium spar station, behind the main well), inboard into the keel web and outboard into the titanium boom; an aft
      // link at the augmentor up to the rear engine-bay frame lets the hot engine grow in length
      const EMT = FR.ENGINE_MOUNTS;
      const sF = EMT.fwd, sA = EMT.aft;
      const ra = FR.mono(FR.F119_AUG.map(([r, s]) => [s, r]), sA), a45 = Math.PI / 4;
      const pa = [sA, yc + ra * Math.cos(a45) + 0.005, zc + side * ra * Math.sin(a45)];
      P(`Engine mounts (${R})`, {
        system: 'Propulsion', material: 'Steel trunnions and links, titanium fittings', mass: 35,
        explode: [0.2, 1.0, 0.7 * side],
        desc: 'Trunnions either side of the fan case take thrust and vertical loads into the engine-bay structure — the keel web inboard and the titanium boom outboard — and an aft link at the augmentor, up to the rear engine-bay frame, lets the hot engine grow in length as it heats up. The engine drops out downward for change (arrangement approximate).',
      }, engineMounts(side, { sF, sA, y: yc, zc, rCase: E.rCase, boomZ: EMT.boomZ, keelZ: 0.022, aft0: V3(X(pa[0]), pa[1], pa[2]), aft1: V3(X(sA), EMT.aftY + 0.02, zc + side * 0.3) }));
      // dual-channel FADEC on the lower outboard side of the case, with its harness up the side and along the case
      const th = side > 0 ? 0.542 : Math.PI - 0.542;
      const fy = yc - 0.33, fz = zc + side * 0.55;
      const fd = [];
      fd.push(FR.pipe([[EM(14.55), fy + 0.06, fz], [EM(14.4), yc - 0.12, zc + side * 0.61], [EM(14.0), yc, zc + side * 0.61]], 0.012, 5));
      // colour-coded harnesses along the case from the FADEC, and the engine's own sensors
      {
        const hz = zc + side * 0.61, hz2 = zc + side * 0.56;
        const blue = [FR.pipe([[EM(14.55), fy + 0.02, fz], [EM(14.35), yc - 0.14, hz], [EM(13.9), yc - 0.13, hz], [EM(13.45), yc - 0.12, hz]], 0.011, 6, 16)];
        const orange = [FR.pipe([[EM(14.95), fy, fz], [EM(15.2), yc - 0.38, hz2], [EM(15.6), yc - 0.36, zc + side * 0.53]], 0.011, 6, 12)];
        const green = [FR.pipe([[EM(14.6), fy - 0.05, fz], [EM(14.45), yc - 0.5, zc + side * 0.42], [EM(14.3), yc - 0.6, zc + side * 0.18], [12.5, gy + 0.06, zc + side * 0.12]], 0.01, 6, 12)];
        const sens = [];
        // fan-inlet temperature / pressure probes (T2 / P2) through the case at the fan face
        for (const a of [0.6, 2.4]) sens.push(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6).translate(0, 0.45, 0).rotateX(a * side).translate(X(EM(13.39)), yc, zc));
        // N1 / N2 speed pickups on the gearbox
        for (const dz of [-0.2, 0.2]) sens.push(new THREE.CylinderGeometry(0.014, 0.014, 0.06, 8).rotateX(Math.PI / 2).translate(X(12.45), gy, zc + dz));
        // turbine-exhaust thermocouples: a ring of probes and their harness at the LP turbine exit
        sens.push(tor(0.555, 0.008, EM(15.6), 40));
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; sens.push(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 5).translate(0, 0.46, 0).rotateX(a).translate(X(EM(15.6)), yc, zc)); }
        P(`F119 harnesses & sensors (${R})`, {
          system: 'Propulsion', material: 'Colour-coded shielded harnesses, thermocouples, pressure and speed sensors', mass: 14, xrayWeight: 0.6,
          explode: [0.5, -0.25, 1.35 * side],
          desc: 'Harnesses from the FADEC to the fan-inlet temperature and pressure probes, the N1 / N2 speed pickups on the gearbox, the ring of turbine-exhaust thermocouples, igniters and actuators. They are colour-coded, part of a design that lets the F119 be serviced with just five hand tools.',
        }, [mesh(merge(blue), F.wireBlue()), mesh(merge(orange), F.wireOrange()), mesh(merge(green), F.wireGreen()), mesh(merge(sens), F.probe())]);
      }
      P(`FADEC engine control (${R})`, {
        system: 'Propulsion', material: 'Dual-redundant digital engine controller (Hamilton Standard), fuel cooled', mass: 18,
        explode: [0.0, 0.5, 1.15 * side],
        desc: 'Full-authority digital engine control: two independent channels schedule fuel flow, variable vanes, nozzle area and vectoring, and talk directly to the vehicle-management computers, which makes the F119 stall-resistant and tolerant of slamming the throttles.',
      }, [kitGroup((k) => k.at(X(EM(14.75)), fy, fz, [th, 0, 0], () => engineControl(k, 0.4, 0.2, 0.08))), mesh(merge(fd), F.black())]);
    }
  }
}
