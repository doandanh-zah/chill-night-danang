// Leaves scatter moon/sky light even on faces turned away from a street lamp.
// A small diffuse fill preserves faceted detail without adding lights, turning
// vegetation emissive, or coupling natural moonlight to the city power switch.
export function foliageMaterial(world) {
  const mat = world.mat({ color: 0x1f3a1c, roughness: 1, flatShading: true });
  const baseCompile = mat.onBeforeCompile;
  const skyFill = { value: 0.14 };
  mat.userData.foliageSkyFill = skyFill;
  mat.onBeforeCompile = shader => {
    baseCompile(shader);
    shader.uniforms.uFoliageSkyFill = skyFill;
    shader.fragmentShader = 'uniform float uFoliageSkyFill;\n' + shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * uFoliageSkyFill;',
    );
  };
  mat.customProgramCacheKey = () => 'lightmap-height-v3-foliage-sky-v1';
  return mat;
}
