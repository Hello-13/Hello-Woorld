// How the F-22A comes apart. The order is the maintainer's: access doors and skins leave first; the titanium
// skeleton stays where it is, as the datum everything else is read against; the systems leave it in layers (fuel
// above, hydraulics and air below, wiring just over the frames); the engines drop out through their bay doors as in
// a real engine change, slide clear behind the tail and split module by module along the shaft; the nose unstacks
// forward from radome to racks; the seat rises on its rails and separates.
//
// Each rule: [name pattern, moves], a move being [t0, t1, x, y, z] in metres (x forward, y up, z toward the part's
// own side: mirrored on the left). The first matching rule wins.

/** Move groups shared by several rules. */
const NOSE = (x, y = 0, z = 0) => [[0.12, 0.5, x * 0.55, 0, 0], [0.42, 0.9, x * 0.45, y, z]];
const SKIN = (t, x, y, z = 0) => [[t, t + 0.34, x, y, z]];
// an engine drops out of its bay, runs aft behind the tail and comes back up to the shaft line; then its modules
// part along it by dx (and off it by y, z)
const ENGINE_AFT = -10.6;
const ENGINE = (dx, y = 0, z = 0) => [[0.18, 0.36, 0, -1.9, 0.25], [0.3, 0.62, ENGINE_AFT, 0, 0.65], [0.5, 0.68, 0, 1.75, 0], [0.62, 1.0, dx, 0, 0], [0.7, 1.0, 0, y, z]];
const SEAT = (x, y, z = 0) => [[0.2, 0.55, 0, 2.5, 0], [0.55, 0.95, x, y - 2.5, z]];
const WING = (x, y, z = 3.3) => [[0.1, 0.5, 0, 0, z], [0.4, 0.85, x, y, 0]];

const RULES = [
  // ---------------------------------------------------------------- nose, front to back
  [/^Radome/, [[0.0, 0.4, 3.2, 0, 0], [0.42, 0.95, 3.0, 0, 0]]],
  [/^AN\/APG-77 AESA/, NOSE(4.7)],
  [/^APG-77 array mount/, NOSE(3.95)],
  [/^Air-data probes/, NOSE(5.4)],
  [/^Radar bulkhead/, NOSE(3.0)],
  [/^APG-77 receiver/, NOSE(2.2)],
  [/^AN\/ALR-94 receiver/, NOSE(2.2, 1.05)],
  [/^Forward avionics racks/, NOSE(1.35)],
  [/^Common integrated/, NOSE(1.35, 1.35, 0.3)],
  [/^Inertial/, NOSE(1.35, 2.3)],
  [/^CNI suite/, NOSE(1.35, -1.0)],
  [/^Vehicle management/, NOSE(1.35, -1.7)],
  [/^Intra-flight/, NOSE(0.9, -0.6, 1.2)],
  // ---------------------------------------------------------------- crew station
  [/^Canopy$/, [[0.02, 0.5, -0.2, 3.2, 0], [0.45, 0.95, 0, 2.7, 0]]],
  [/^Canopy sill/, [[0.06, 0.5, -0.1, 2.9, 0], [0.45, 0.95, 0, 2.2, 0]]],
  [/^Canopy actuator/, [[0.2, 0.8, -1.0, 2.4, 0]]],
  [/^Pilot/, SEAT(0.35, 4.05)],
  [/^Seat headbox/, SEAT(-0.1, 3.45)],
  [/^ACES II/, SEAT(0, 2.85)],
  [/^Seat guide/, [[0.2, 0.55, 0, 1.6, 0], [0.55, 0.95, -0.95, 0.75, 0]]],
  [/^Rocket catapult/, SEAT(-0.5, 2.7)],
  [/^Seat survival/, SEAT(0.55, 2.55)],
  [/^Seat recovery/, SEAT(0, 2.85, -0.55)],
  [/^Ejection handle/, SEAT(0.95, 2.8)],
  [/^BRAG/, SEAT(0, 2.6, -1.1)],
  [/^Automatic backup/, SEAT(-0.5, 2.0, -1.2)],
  [/^Head-up/, [[0.25, 0.6, 0.5, 1.5, 0], [0.55, 0.95, 0.35, 0.85, 0]]],
  [/^Instrument panel/, [[0.25, 0.6, 0.5, 1.5, 0]]],
  [/^Integrated control/, [[0.25, 0.6, 0.5, 1.5, 0], [0.6, 0.95, -0.42, 0.12, 0]]],
  [/^Primary multi/, [[0.25, 0.6, 0.5, 1.5, 0], [0.6, 0.95, -0.5, 0.0, 0]]],
  [/^Secondary multi/, [[0.25, 0.6, 0.5, 1.5, 0], [0.6, 0.95, -0.32, -0.12, 0]]],
  [/^Landing-gear handle/, [[0.25, 0.6, 0.5, 1.5, 0], [0.6, 0.95, -0.3, -0.1, -0.35]]],
  [/^Rudder pedals/, [[0.3, 0.7, 0.75, 0.85, 0]]],
  [/^Right console/, [[0.25, 0.7, 0, 1.15, 0.95]]],
  [/^Left console/, [[0.25, 0.7, 0, 1.15, -0.95]]],
  [/^Side-stick/, [[0.25, 0.7, 0.1, 1.15, 0.95], [0.65, 0.95, 0.12, 0.4, 0]]],
  [/^Throttles/, [[0.25, 0.7, 0.1, 1.15, -0.95], [0.65, 0.95, 0.12, 0.4, 0]]],
  [/^Canopy & emergency/, [[0.25, 0.7, 0, 1.15, -0.95], [0.65, 0.95, 0, 0.3, -0.35]]],
  [/^Cockpit tub/, [[0.25, 0.65, 0, 0.95, 0]]],
  [/^Cockpit pressure reg/, [[0.3, 0.7, -0.2, 1.3, 0]]],
  [/^OBOGS/, [[0.3, 0.75, -0.1, 0.9, -1.0]]],
  // ---------------------------------------------------------------- skins
  [/^Forward fuselage skin/, SKIN(0.06, 0.3, -2.75)],
  [/^Forward avionics bay doors/, SKIN(0, 0.6, -3.9)],
  [/^Mid-fuselage upper skin/, SKIN(0.05, 0, 3.7)],
  [/^Aft fuselage upper skin/, SKIN(0.08, -0.55, 3.7)],
  [/^Intake trunk/, SKIN(0.08, 0, -3.3)],
  [/^Aft fuselage lower skin/, SKIN(0.11, -0.55, -3.3)],
  [/^Vertical tail/, [[0.03, 0.4, -0.2, 4.1, 0.25], [0.42, 0.9, -0.3, 1.1, 1.9]]],
  [/^Fin box/, [[0.03, 0.4, -0.2, 4.1, 0.25], [0.42, 0.9, -0.3, -0.2, 0.1]]],
  [/^Rudder \(/, [[0.03, 0.4, -0.2, 4.1, 0.25], [0.42, 0.9, -1.9, 1.1, 1.9]]],
  [/^Rudder actuator/, [[0.03, 0.4, -0.2, 4.1, 0.25], [0.42, 0.9, -1.3, -0.4, 0.2]]],
  [/^(Fuel-cooler exhaust|Inlet bypass door|Engine-bay upper|Air-refuelling door|APU inlet & exhaust doors|Gun-port)/, SKIN(0, 0, 4.7)],
  [/^(GPS antenna|IFDL|UHF|IFF)/, SKIN(0.04, 0, 4.3)],
  [/^Air-refuelling lights/, SKIN(0.02, 0, 4.4)],
  [/^Main bay door \(/, SKIN(0, 0, -4.3, 0.45)],
  [/^Side bay door \(/, SKIN(0.02, 0, -0.9, 2.3)],
  [/^Countermeasure bay door/, SKIN(0.02, 0, -0.9, 2.3)],
  [/^Main gear .*door \(/, SKIN(0, 0, -3.9, 1.5)],
  [/^Nose gear doors/, SKIN(0, 0.3, -3.8)],
  [/^Arresting hook door/, SKIN(0, -0.8, -4.0)],
  [/^Engine-change door/, SKIN(0, -0.55, -4.3, 0.5)],
  [/^AMAD & FADEC access/, SKIN(0, 0, -4.1)],
  [/^Caret inlet cowl/, [[0.08, 0.45, 1.3, -0.1, 0.9], [0.45, 0.9, 0.5, 0, 1.1]]],
  // ---------------------------------------------------------------- wings
  [/^Wing skin/, [[0.1, 0.5, 0, 0, 3.3], [0.3, 0.8, 0, 1.55, 0]]],
  [/^Wing tank/, WING(0, 0.75)],
  [/^Wing (titanium|RTM|ribs)/, WING(0, 0)],
  [/^Wing root/, WING(0, 0, 2.55)],
  [/^Wing store/, WING(0, -0.8)],
  [/^Leading-edge flap \(/, WING(1.35, 0, 3.75)],
  [/^Leading-edge flap drive/, WING(0.7, -0.35, 3.5)],
  [/^AN\/ALR-94 leading/, [[0.5, 0.9, 0.25, 0.3, 0]]],                 // (carried by the flap, so it adds to the flap's own move)
  [/^Flaperon \(/, WING(-1.0, 0, 3.3)],
  [/^Aileron/, WING(-1.0, 0, 3.75)],
  [/^Flaperon & aileron/, WING(-0.45, -0.45, 3.4)],
  // ---------------------------------------------------------------- tail
  [/^Stabilator \(/, [[0.1, 0.5, -0.6, 0, 1.9], [0.45, 0.9, -0.5, 0.75, 0.6]]],
  [/^Stabilator torque/, [[0.1, 0.5, -0.6, 0, 1.9], [0.45, 0.9, -0.5, 0, 0.4]]],
  [/^Stabilator actuator/, [[0.3, 0.8, -0.3, 0, 1.3]]],
  // ---------------------------------------------------------------- engines, front to back
  [/^F119 variable inlet/, ENGINE(4.1)],
  [/^F119 fan/, ENGINE(3.15)],
  [/^F119 HP compressor/, ENGINE(2.05)],
  [/^F119 annular/, ENGINE(1.2)],
  [/^F119 HP turbine/, ENGINE(0.62)],
  [/^F119 LP turbine/, ENGINE(0.18)],
  [/^F119 augmentor/, ENGINE(-0.65)],
  [/^Nozzle transition/, ENGINE(-1.35)],
  [/^Nozzle convergent/, ENGINE(-2.0)],
  [/^Nozzle divergent/, ENGINE(-2.65)],
  [/^Nozzle external/, ENGINE(-2.5, 0.95)],
  [/^Nozzle actuators/, ENGINE(-1.35, -0.95)],
  [/^F119 bypass duct/, ENGINE(1.6, 1.25)],
  [/^F119 outer case, lower/, ENGINE(1.6, -1.35)],
  [/^F119 shafts/, ENGINE(1.5, 0, 1.35)],
  [/^FADEC/, ENGINE(1.6, 0.2, 2.0)],
  [/^F119 harnesses/, ENGINE(1.6, -0.4, 1.9)],
  [/^Oil tank/, ENGINE(1.6, 2.1)],
  [/^Ignition/, ENGINE(1.0, -1.0, 1.7)],
  [/^F119 accessory/, ENGINE(1.6, -1.75)],
  [/^Engine fuel pump/, ENGINE(1.9, -2.1)],
  [/^Augmentor fuel/, ENGINE(0.1, -1.35)],
  [/^Power take-off/, ENGINE(3.0, -1.4)],
  [/^Engine mounts/, [[0.4, 0.8, 0, 0.75, 0]]],
  [/^Engine feed line/, [[0.4, 0.8, -0.2, -0.9, 0.3]]],
  // ---------------------------------------------------------------- inlets and side equipment, in the gap the wings leave
  [/^Inlet throat/, [[0.2, 0.6, 0.6, -0.1, 0.9], [0.5, 0.9, 0.2, 0, 0.6]]],
  [/^Inlet bleed plenum/, [[0.25, 0.7, 0.6, 0.65, 1.3]]],
  [/^Serpentine/, [[0.25, 0.75, 0.2, -0.1, 2.05]]],
  [/^Inlet bypass duct/, [[0.25, 0.75, 0.2, 0.75, 2.05]]],
  [/^Air-cooled fuel cooler/, [[0.25, 0.75, 0.3, 1.5, 1.0]]],
  [/^M61A2 20/, [[0.25, 0.7, 0.6, 0.9, 1.35]]],
  [/^M61A2 hyd/, [[0.25, 0.7, -0.1, 1.15, 1.4]]],
  [/^Linear linkless/, [[0.3, 0.75, -0.2, -1.7, 1.5]]],
  [/^Auxiliary power unit/, [[0.25, 0.7, 0.2, 0.8, -1.45]]],
  [/^APU inlet & exhaust ducts/, [[0.25, 0.7, 0.2, 1.35, -1.5]]],
  // ---------------------------------------------------------------- weapons, dropping out of their bays
  [/^Main weapons bay/, [[0.2, 0.6, 0, -1.35, 0]]],
  [/^Main bay door drive/, [[0.2, 0.6, 0, -1.35, 0.3]]],
  [/^LAU-142/, [[0.18, 0.6, 0, -1.95, 0.08]]],
  [/^AIM-120/, [[0.14, 0.6, 0, -2.45, 0.3]]],
  [/^AIM-9X/, [[0.14, 0.55, 0, -0.35, 1.75]]],
  [/^LAU-141\/A trapeze l/, [[0.18, 0.6, 0, -0.35, 1.2]]],
  [/^(LAU-141|Side bay door act)/, [[0.2, 0.65, 0, 0.2, 1.05]]],
  [/^Countermeasure disp/, [[0.18, 0.6, 0, -0.35, 1.5]]],
  [/^Stores management/, [[0.25, 0.7, 0.2, -1.6, 0]]],
  // ---------------------------------------------------------------- landing gear
  [/^Nose wheel/, [[0.2, 0.6, 0.25, -1.75, 0], [0.55, 0.9, 0.1, -0.3, 0]]],
  [/^Nose gear trunnion/, [[0.25, 0.65, 0.1, -0.5, 0]]],
  [/^Nose/, [[0.2, 0.6, 0.25, -1.6, 0]]],
  [/^Main wheel/, [[0.2, 0.6, 0, -1.7, 1.2], [0.55, 0.9, 0, 0, 0.6]]],
  [/^Main gear trunnion/, [[0.25, 0.65, 0, -0.7, 0.8]]],
  [/^Main gear/, [[0.2, 0.6, 0, -1.7, 1.2]]],
  [/^Taxi/, [[0.2, 0.6, 0.55, -1.6, 0]]],
  [/^Arresting hook$/, [[0.15, 0.6, -0.6, -2.0, 0]]],
  // ---------------------------------------------------------------- structure: the datum, eased apart only along the jet
  [/^Forward fuselage frames/, [[0.4, 0.9, 0.35, 0, 0]]],
  [/^Aft boom/, [[0.3, 0.8, -0.35, 0, 0.55]]],
  [/^Upper longerons/, [[0.35, 0.8, 0, 0.75, 0]]],
  [/^Keel/, [[0.35, 0.8, 0, -0.45, 0]]],
  [/^Main bay centre/, [[0.2, 0.6, 0, -1.35, 0]]],
  [/^Side bay & gear-well/, [[0.25, 0.7, 0, -0.75, 0]]],
  [/(frames|bulkheads)$/, []],
  // ---------------------------------------------------------------- layers above the skeleton: wiring, then fuel
  [/^(Fly-by-wire|Avionics data|Main wiring)/, [[0.35, 0.85, 0, 1.05, 0]]],
  [/^Wing & tail wiring/, [[0.35, 0.85, 0, 1.2, 0]]],
  [/^(Forward fuselage tank|F-1B|Centre fuselage tank|A-3 tank)/, [[0.22, 0.65, 0, 2.15, 0]]],
  [/^A-1 aft/, [[0.22, 0.65, 0, 1.55, 0.5]]],
  [/^(Fuel transfer|Feed-tank)/, [[0.3, 0.75, 0, 1.6, 0]]],
  [/^(Refuelling manifold|Air-refuelling receptacle)/, [[0.2, 0.7, 0, 2.95, 0]]],
  [/^Fuel quantity/, [[0.22, 0.7, 0, 2.85, 0]]],
  [/^(Engine-bay fire|Stored-energy)/, [[0.3, 0.75, 0, 1.5, 0]]],
  [/^SES air/, [[0.3, 0.75, -0.3, 1.8, 0]]],
  [/^Dry-bay/, [[0.3, 0.75, 0, 1.35, 0]]],
  // ---------------------------------------------------------------- layers below it: hydraulics, air and cooling
  [/^Hydraulic lines/, [[0.35, 0.85, 0, -1.0, 0]]],
  [/^(Landing-gear & brake|Weapons hydraulic)/, [[0.35, 0.85, 0, -1.2, 0]]],
  [/^(Airframe-mounted|Generator|Hydraulic pumps)/, [[0.25, 0.7, 0, -1.55, 1.15], [0.6, 0.95, 0, 0, 0.2]]],
  [/^(Hydraulic (res|acc)|Brake)/, [[0.25, 0.75, 0.2, -1.9, 0.5]]],
  [/^APU start/, [[0.3, 0.75, 0, -1.3, 0]]],
  [/^(Engine bleed|Bleed-air)/, [[0.3, 0.8, 0, -1.35, 0]]],
  [/^(ECS heat|Fuel–PAO)/, [[0.25, 0.7, 0.3, -1.45, 0.45]]],
  [/^Air-cycle/, [[0.25, 0.7, 0.55, -1.75, 0]]],
  [/^PAO pump/, [[0.25, 0.7, 0.75, -1.65, 0.6]]],
  [/^PAO cooling/, [[0.3, 0.8, 0.5, -0.95, 0.25]]],
  [/^Vapour/, [[0.25, 0.7, 0.4, -1.1, 1.0]]],
  [/^(Cockpit & avionics air|Fuel thermal)/, [[0.3, 0.8, 0.3, -1.2, 0]]],
  [/^(Battery|Forward power|Converter)/, [[0.25, 0.7, 0.25, -1.35, 0]]],
  [/^Aft power/, [[0.25, 0.7, 0, -1.4, 0]]],
  [/^(OBIGGS|Inert-gas)/, [[0.3, 0.8, 0.1, -1.55, 0]]],
  [/^Ground refuel/, [[0.25, 0.7, 0.2, -1.3, 1.3]]],
  // ---------------------------------------------------------------- lights and apertures ride with their skins
  [/^(Position lights|Formation|AN\/ALR-94 EW|Anti-collision|AN\/AAR-56|TACAN)/, [[0.3, 0.8, 0, 0.5, 0]]],
];

/** Every part's track. Parts no rule names keep their direction but leave in the middle of the sequence. */
export function choreograph(parts) {
  const left = [];
  for (const p of parts) {
    const i = p.userData.part, s = /\((left|loop 2)|\(CIP 2|system B|left AMAD|left main|left side/.test(p.name) ? -1 : 1;
    const r = RULES.find(([re]) => re.test(p.name));
    if (r) {
      const own = /(right|left|loop \d|CIP \d|system [AB])/.test(p.name);
      i.track = r[1].map(([a, b, x, y, z]) => [a, b, x, y, own ? z * s : z]);
      i.explode.set(0, 0, 0);
      for (const m of i.track) { i.explode.x += m[2]; i.explode.y += m[3]; i.explode.z += m[4]; }
    } else { left.push(p.name); i.track = [[0.25, 0.8, i.explode.x * 1.15, i.explode.y * 1.15, i.explode.z * 1.15]]; }
  }
  return left;
}

/** The open view: the camera's best side of it, and what each cluster is. */
export const APART = {
  view: [0.55, 0.5, 1.1],
  captions: [
    ['AN/APG-77 AESA array', 'APG-77 radar', '1,956 modules, each its own transmitter'],
    ['Common integrated processor (CIP 1)', 'Integrated processors', 'Every sensor fused into one picture'],
    ['Canopy', 'Canopy', 'One piece, with a radar-reflecting gold film'],
    ['ACES II ejection seat', 'ACES II seat', 'Works at zero height and zero speed'],
    ['Centre fuselage tank (F-2)', 'Fuel cells', '8,200 kg, all inside the skin'],
    ['Mid-fuselage titanium bulkheads', 'Titanium bulkheads', 'Carry the wing’s bending round the inlets', [0.3, 0.95, 0.75]],
    ['Wing ribs (right)', 'Wing box', 'Titanium and resin-moulded spars'],
    ['AIM-120C AMRAAM ×3 (right main bay)', 'Main weapons bay', 'Six AIM-120s, ejected downward'],
    ['Serpentine inlet duct (right)', 'Serpentine inlet', 'Hides the fan from radar', [0.85, 0.5, 0.8]],
    ['F119 fan (right)', 'F119 fan', 'Three stages, blades welded to their discs'],
    ['F119 annular combustor (right)', 'Floatwall combustor', 'Panels free to grow with the heat'],
    ['Nozzle divergent (vectoring) flaps (right)', 'Vectoring nozzle', 'Turns the thrust 20° up or down'],
  ],
};

/** Parts nothing can see while the aircraft is whole: sealed inside the skin, the engine cases and the closed bays.
 *  (Not the inlet ducts, the turbine and bypass duct up the nozzles, or the frames and spars the open wheel wells show:
 *  checked by drawing these parts in a flat colour from 71 views, some straight into every opening.) */
export const INSIDE = /^(F119 (HP|annular|shafts|outer|accessory|harness)|FADEC|Oil tank|Ignition|Engine (fuel|feed|mounts|bleed)|Augmentor fuel|Power take-off|Airframe-mounted|Generator|Hydraulic pumps|Common integrated|Forward avionics racks|CNI suite|Vehicle management|Inertial|Intra-flight|APG-77|AN\/APG-77|AN\/ALR-94 receiver|Radar bulkhead|Mid-fuselage aluminium|Engine-bay fire|Forward fuselage tank|F-1B|Centre fuselage tank|A-[13]|Wing (tank|titanium|ribs)|Fuel (transfer|quantity|thermal)|Feed-tank|Fuel–PAO|Air-cooled fuel|ECS heat|Air-cycle|PAO|Vapour|Battery|(Aft|Forward) power|Converter|Stored-energy|SES air|Auxiliary power|APU start|M61A2|Linear linkless|Avionics data|Main wiring|Fly-by-wire|OBOGS|Inert-gas|Dry-bay)/;
