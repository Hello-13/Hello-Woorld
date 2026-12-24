// Shader-level fixes applied to every built-in lit material, installed once before anything
// compiles.
//
// Specular antialiasing. A glossy curved surface (a canopy, a polished spinner) reflects each
// light as a highlight smaller than a pixel. Whether a pixel centre lands on it changes from frame
// to frame as the view moves, so the highlight blinks on and off, and bloom spreads each blink.
// Following Tokuyoshi & Kaplanyan, "Improved Geometric Specular Antialiasing" (2019), the GGX
// lobe is widened by the variance of the shading normal across the pixel's footprint: the
// highlight then covers whole pixels and slides smoothly instead of flashing. Its effect shrinks
// as resolution grows, because the normal changes less from one pixel to the next.
//
// Highlight clamp. A GGX peak on a near-mirror reaches tens of thousands of times the scene's
// white, far past anything tone mapping can show. Each sample is limited to HDR_LIMIT (keeping
// its hue) before multisampling averages it, so one bright sample cannot dominate a pixel and
// bloom does not turn a single glint into a flash. Emissive lights and lamps stay far below it.
//
// Undefined relief. three's bump mapping normalises the surface's change across the pixel. On a
// sliver seen through a seam that change can be zero, and 0 / 0 makes the whole sample NaN, which
// passes the clamp (every comparison with NaN is false), survives multisampling as an enormous
// value and floods the frame through bloom. Such a sample keeps its unperturbed normal, and the
// clamp drops any sample that is still not a number.

import * as THREE from 'three';

export const HDR_LIMIT = 64;

// variance of a box pixel filter (0.25) and the maximum added roughness² (0.18), from the paper
const SAA = /* glsl */`
float specularAAKernel( const in vec3 n ) {
	vec3 du = dFdx( n ), dv = dFdy( n );
	return min( 2.0 * 0.25 * ( dot( du, du ) + dot( dv, dv ) ), 0.18 );
}
// perceptual roughness with its GGX alpha² widened by the kernel
float specularAARoughness( const in float roughness, const in float kernel ) {
	return min( sqrt( sqrt( pow4( max( roughness, 0.0525 ) ) + kernel ) ), 1.0 );
}
`;

// three's published build strips comments and blank lines from its chunks, so statements are
// matched with flexible whitespace rather than as exact text
const stmt = (code) => new RegExp(code.trim().split(/\s+/).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'));

function patch(name, find, replace) {
  const src = THREE.ShaderChunk[name];
  const re = stmt(find);
  if (!re.test(src)) {
    console.warn(`AEROFORGE shading: ShaderChunk.${name} has changed; a patch was not applied`);
    return;
  }
  THREE.ShaderChunk[name] = src.replace(re, replace);
}

let installed = false;

export function installShading() {
  if (installed) return;
  installed = true;

  // fragment-only chunk (derivatives do not exist in vertex shaders), included before main()
  THREE.ShaderChunk.lights_physical_pars_fragment = SAA + THREE.ShaderChunk.lights_physical_pars_fragment;

  // the shading normal after normal mapping, so fine bump detail is filtered too
  patch('lights_physical_fragment', 'material.roughness = max( roughnessFactor, 0.0525 );',
    'material.roughness = specularAARoughness( roughnessFactor, specularAAKernel( normal ) );');
  patch('lights_physical_fragment', 'material.roughness += geometryRoughness;', '');
  patch('lights_physical_fragment', 'material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );',
    'material.clearcoatRoughness = specularAARoughness( material.clearcoatRoughness, specularAAKernel( clearcoatNormal ) );');
  patch('lights_physical_fragment', 'material.clearcoatRoughness += geometryRoughness;', '');

  patch('bumpmap_pars_fragment', 'vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );', 'vec3 vSigmaX = safeUnit( dFdx( surf_pos.xyz ) );');
  patch('bumpmap_pars_fragment', 'vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );', 'vec3 vSigmaY = safeUnit( dFdy( surf_pos.xyz ) );');
  patch('bumpmap_pars_fragment', 'return normalize( abs( fDet ) * surf_norm - vGrad );',
    'vec3 bumped = abs( fDet ) * surf_norm - vGrad;\n\t\treturn dot( bumped, bumped ) > 1e-12 ? normalize( bumped ) : surf_norm;');
  patch('bumpmap_pars_fragment', 'vec3 perturbNormalArb(',
    'vec3 safeUnit( const in vec3 v ) { float l = length( v ); return l > 0.0 ? v / l : vec3( 0.0 ); }\n\tvec3 perturbNormalArb(');

  patch('opaque_fragment',
    'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
    /* glsl */`if ( ! ( dot( abs( outgoingLight ), vec3( 1.0 ) ) < 1e8 ) ) outgoingLight = vec3( 0.0 );
gl_FragColor = vec4( outgoingLight * min( 1.0, ${HDR_LIMIT.toFixed(1)} / max( max( outgoingLight.r, outgoingLight.g ), max( outgoingLight.b, 1e-4 ) ) ), diffuseColor.a );`);
}
