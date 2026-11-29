// Drawing, and nothing else: the renderer reads a state and rebuilds the scene from it. It keeps no
// game state of its own beyond the last world version it uploaded, so the picture can never drift
// away from the simulation.

import { LOOK, PLAYER } from './config.js';
import { KINDS, BY_ID, AMBER, EMPTY } from './blocks.js';
import { hash3, mulberry32 } from './random.js';

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// A warm horizon under a violet zenith, with one low sun: cheap, eats no lights, and gives the
// screenshots a sky worth looking at.
const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uSunDir;
uniform vec3 uSun;
uniform float uWarm;
void main() {
  vec3 d = normalize(vDir);
  float t = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(t, 0.9));
  col += uWarm * (1.0 - t) * vec3(0.1, 0.04, 0.01);
  float sun = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSun * (pow(sun, 220.0) * 1.4 + pow(sun, 9.0) * 0.16);
  gl_FragColor = vec4(col, 1.0);
}`;

/** A three-step gradient for the toon materials: flat bands are what makes the blocks read as paper. */
function toonGradient() {
  const data = new Uint8Array([86, 156, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  // r149 treats a material or light colour as linear, so every sRGB hex below is converted once,
  // here, or the whole island washes out pale.
  const srgb = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  scene.fog = new THREE.Fog(srgb(LOOK.fog), 58, 175);

  const camera = new THREE.PerspectiveCamera(72, 1, 0.08, 400);
  camera.rotation.order = 'YXZ';

  // sky
  const skyUniforms = {
    uHorizon: { value: srgb(LOOK.horizon) },
    uZenith: { value: srgb(LOOK.zenith) },
    uSun: { value: srgb(LOOK.sun) },
    uSunDir: { value: new THREE.Vector3(0.62, 0.3, 0.72).normalize() },
    uWarm: { value: 1 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(240, 32, 20),
    new THREE.ShaderMaterial({ uniforms: skyUniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  sky.renderOrder = -10;
  scene.add(sky);

  // light: one directional lamp with a tight shadow frustum, plus a soft sky fill
  const sun = new THREE.DirectionalLight(srgb(0xfff0d2), 1.42);
  sun.position.set(19, 34, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 30;
  sun.shadow.camera.bottom = -30;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0015;
  sun.shadow.normalBias = 0.08;
  sun.target.position.set(0, 6, 0);
  scene.add(sun);
  scene.add(sun.target);
  scene.add(new THREE.HemisphereLight(srgb(0xa9c4ff), srgb(0x7a4d31), 0.38));
  scene.add(new THREE.AmbientLight(srgb(0xffd9b8), 0.1));

  // blocks: one InstancedMesh per kind, one shared box, one material per colour, rebuilt only when the
  // world's version changes
  const gradient = toonGradient();
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const blockGroup = new THREE.Group();
  scene.add(blockGroup);
  const layers = new Map();
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let drawnVersion = -1;

  function ensureLayer(id, needed) {
    let layer = layers.get(id);
    const cap = needed + 96;
    if (layer && layer.capacity >= cap) return layer;
    if (layer) {
      blockGroup.remove(layer.mesh);
      layer.mesh.dispose();
    }
    const kind = BY_ID.get(id) ?? { hex: 0xffffff };
    const color = srgb(kind.hex);
    const material = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradient });
    if (id === AMBER) {
      material.emissive = new THREE.Color(color).multiplyScalar(0.55);
      material.emissiveIntensity = 0.9;
    }
    layer = { mesh: new THREE.InstancedMesh(boxGeo, material, Math.max(32, cap)), capacity: Math.max(32, cap), base: color };
    layer.mesh.castShadow = true;
    layer.mesh.receiveShadow = true;
    layer.mesh.frustumCulled = false;
    layer.mesh.count = 0;
    layers.set(id, layer);
    blockGroup.add(layer.mesh);
    return layer;
  }

  function rebuildBlocks(world) {
    const counts = new Map();
    let total = 0;
    for (const id of world.blocks) {
      if (id === EMPTY) continue;
      counts.set(id, (counts.get(id) ?? 0) + 1);
      total++;
    }
    for (const [id, n] of counts) ensureLayer(id, n);
    for (const layer of layers.values()) layer.mesh.count = 0;

    for (let y = world.oy; y < world.oy + world.sy; y++) {
      for (let z = world.oz; z < world.oz + world.sz; z++) {
        for (let x = world.ox; x < world.ox + world.sx; x++) {
          const i = ((y - world.oy) * world.sz + (z - world.oz)) * world.sx + (x - world.ox);
          const id = world.blocks[i];
          if (id === EMPTY) continue;
          const layer = layers.get(id);
          if (!layer) continue;
          const slot = layer.mesh.count++;
          dummy.position.set(x + 0.5, y + 0.5, z + 0.5);
          dummy.updateMatrix();
          layer.mesh.setMatrixAt(slot, dummy.matrix);
          tint.copy(layer.base).multiplyScalar(0.9 + hash3(x, y, z, world.seed) * 0.18);
          layer.mesh.setColorAt(slot, tint);
        }
      }
    }
    for (const layer of layers.values()) {
      layer.mesh.instanceMatrix.needsUpdate = true;
      if (layer.mesh.instanceColor) layer.mesh.instanceColor.needsUpdate = true;
    }
    drawnVersion = world.version;
    blockGroup.visible = total > 0;
  }

  // Distant isles on the horizon: decoration only (no collision, not part of the world grid), drawn
  // from a seeded list so the sky is never empty and the isles read as part of something larger.
  (function distantIsles() {
    const rng = mulberry32(0x1571);
    const palette = [0x63a256, 0x6d7789, 0x9a5f3a, 0xd9cdb0];
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradient });
    const mesh = new THREE.InstancedMesh(geo, mat, 420);
    const m = new THREE.Object3D();
    const c = new THREE.Color();
    let i = 0;
    for (let cluster = 0; cluster < 7; cluster++) {
      const angle = (cluster / 7) * Math.PI * 2 + 0.35;
      const dist = 64 + rng() * 40;
      const cx = Math.cos(angle) * dist;
      const cz = Math.sin(angle) * dist;
      const cy = -18 + rng() * 46;
      const chunks = 16 + Math.floor(rng() * 14);
      for (let k = 0; k < chunks && i < 420; k++) {
        m.position.set(cx + (rng() - 0.5) * 24, cy + (rng() - 0.5) * 9, cz + (rng() - 0.5) * 24);
        m.scale.set(2 + rng() * 4, 1.4 + rng() * 3, 2 + rng() * 4);
        m.rotation.set(0, rng() * 0.6, 0);
        m.updateMatrix();
        mesh.setMatrixAt(i, m.matrix);
        c.setHex(palette[Math.floor(rng() * palette.length)]).convertSRGBToLinear().multiplyScalar(0.72);
        mesh.setColorAt(i, c);
        i += 1;
      }
    }
    mesh.count = i;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
  })();

  // the six shards: a bright octahedron with a soft halo, so they read from across the gap
  const shardGeo = new THREE.OctahedronGeometry(0.34, 0);
  const haloGeo = new THREE.OctahedronGeometry(0.34, 0);
  const shardMat = new THREE.MeshBasicMaterial({ color: srgb(0xffe3a8) });
  const haloMat = new THREE.MeshBasicMaterial({ color: srgb(0xffb347), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
  const shardMeshes = [];
  for (let i = 0; i < 6; i++) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(shardGeo, shardMat);
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.scale.setScalar(2.4);
    group.add(core, halo);
    group.visible = false;
    scene.add(group);
    shardMeshes.push(group);
  }

  // the crosshair's block outline
  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
    new THREE.LineBasicMaterial({ color: 0x2a231d, transparent: true, opacity: 0.85 }),
  );
  outline.visible = false;
  scene.add(outline);

  // the block in hand, bottom right of the view
  const handMat = new THREE.MeshToonMaterial({ color: srgb(0xa86b43), gradientMap: gradient });
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.085), handMat);
  hand.position.set(0.47, -0.31, -0.58);
  hand.rotation.set(0.3, 0.7, 0.15);
  camera.add(hand);

  // visible body: hands and feet that read as the player's own, animated with the stride and the
  // jump so a walk or a hop has something to look at in first person.
  const skinMat = new THREE.MeshToonMaterial({ color: srgb(0xc9a07a), gradientMap: gradient });
  const clothMat = new THREE.MeshToonMaterial({ color: srgb(0x4a5568), gradientMap: gradient });
  const armGeo = new THREE.BoxGeometry(0.07, 0.26, 0.07);
  const legGeo = new THREE.BoxGeometry(0.08, 0.30, 0.08);
  const footGeo = new THREE.BoxGeometry(0.11, 0.06, 0.17);

  const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.12), skinMat);
  leftHand.position.set(-0.47, -0.30, -0.58);
  leftHand.rotation.set(0.3, -0.7, -0.15);
  camera.add(leftHand);

  const leftArm = new THREE.Mesh(armGeo, clothMat);
  leftArm.position.set(-0.30, -0.14, -0.46);
  camera.add(leftArm);
  const rightArm = new THREE.Mesh(armGeo, clothMat);
  rightArm.position.set(0.30, -0.14, -0.46);
  camera.add(rightArm);

  const leftLeg = new THREE.Mesh(legGeo, clothMat);
  leftLeg.position.set(-0.15, -0.62, -0.55);
  camera.add(leftLeg);
  const rightLeg = new THREE.Mesh(legGeo, clothMat);
  rightLeg.position.set(0.15, -0.62, -0.55);
  camera.add(rightLeg);

  const leftFoot = new THREE.Mesh(footGeo, skinMat);
  leftFoot.position.set(-0.15, -0.79, -0.48);
  camera.add(leftFoot);
  const rightFoot = new THREE.Mesh(footGeo, skinMat);
  rightFoot.position.set(0.15, -0.79, -0.48);
  camera.add(rightFoot);

  const viewmodel = [hand, leftHand, leftArm, rightArm, leftLeg, rightLeg, leftFoot, rightFoot];
  // A break or place event is one frame long, so the hand's hit is held for a few frames here:
  // the swing falls from 1 to 0 and the hand rides it down and back (see the frame loop).
  let swing = 0;
  scene.add(camera);

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  /** The cinematic fly-around behind the title (and any shot that asks for its own pose). */
  function titleCamera(frame) {
    if (state.pose) {
      camera.position.set(state.pose.pos[0], state.pose.pos[1], state.pose.pos[2]);
      camera.lookAt(state.pose.look[0], state.pose.look[1], state.pose.look[2]);
      return;
    }
    const a = 0.55 + frame * 0.0009;
    camera.position.set(Math.sin(a) * 30, 9.5 + Math.sin(a * 0.7) * 1.6, Math.cos(a) * 30);
    camera.lookAt(0, 5.5, 0);
  }

  let state = null;

  function draw(nextState, frame) {
    state = nextState;
    if (state.world.version !== drawnVersion) rebuildBlocks(state.world);

    const p = state.player;
    const playing = state.phase === 'playing';
    if (state.phase === 'title') {
      titleCamera(frame);
      hand.visible = false;
    } else {
      // the held block belongs to the eye camera; a posed (cinematic) camera has no hands
      const viewmodelOn = playing && !state.pose;
      for (const m of viewmodel) m.visible = viewmodelOn;
      camera.position.set(p.x, p.y + PLAYER.eye, p.z);
      camera.rotation.set(p.pitch, p.yaw, 0);
      if (state.pose) {
        camera.position.set(state.pose.pos[0], state.pose.pos[1], state.pose.pos[2]);
        camera.lookAt(state.pose.look[0], state.pose.look[1], state.pose.look[2]);
      }
      // a little walk-bob, driven by the distance travelled (no clocks, no randomness)
      const bob = playing ? Math.sin(p.stride * 2.4) * 0.022 : 0;
      camera.position.y += bob;
      camera.position.x += Math.cos(p.stride * 1.2) * 0.012;
    }

    // shards bob on a phase of their own id, so they never move together
    for (const group of shardMeshes) group.visible = false;
    for (const shard of state.shards) {
      const group = shardMeshes[shard.id];
      if (!group || shard.taken) continue;
      group.visible = true;
      const phase = frame * 0.02 + shard.id * 1.7;
      group.position.set(shard.x, shard.y + Math.sin(phase) * 0.09, shard.z);
      group.rotation.y = phase * 0.5;
      group.rotation.x = Math.sin(phase * 0.7) * 0.25;
    }

    // the crosshair outline on whatever block is under it
    if (state.hover && playing) {
      outline.visible = true;
      outline.position.set(state.hover.x + 0.5, state.hover.y + 0.5, state.hover.z + 0.5);
    } else {
      outline.visible = false;
    }

    const kind = KINDS[((state.hotbar % KINDS.length) + KINDS.length) % KINDS.length];
    if (handMat.userData.hex !== kind.hex) {
      handMat.userData.hex = kind.hex;
      handMat.color.copy(srgb(kind.hex));
    }
    // the hand strikes: it drops and tips forward for a tenth of a second, like a pick on a brick
    const struck = (state.events || []).some((e) => e.type === 'break' || e.type === 'place');
    swing = struck ? 1 : Math.max(0, swing - 0.16);
    const hit = swing;
    hand.position.y = -0.33 - hit * 0.12 + (playing ? Math.sin(p.stride * 2.4) * 0.012 : 0);
    hand.position.z = -0.58 + hit * 0.05;
    hand.rotation.x = 0.3 + hit * 0.45;

    // animate the visible body with the stride and the jump
    if (playing && p) {
      const phase = p.stride * 2.4;
      const speed = Math.hypot(p.vx ?? 0, p.vz ?? 0);
      const walking = Boolean(p.onGround) && speed > 0.6;
      const airborne = !p.onGround;
      const swing = walking ? Math.sin(phase) : 0;
      // arms swing opposite to each other
      leftArm.rotation.x = (walking ? swing * 0.55 : 0) + (airborne ? -1.05 : 0);
      rightArm.rotation.x = (walking ? -swing * 0.55 : 0) + (airborne ? -1.05 : 0);
      leftArm.position.y = -0.14 + (walking ? Math.sin(phase) * 0.025 : 0);
      rightArm.position.y = -0.14 - (walking ? Math.sin(phase) * 0.025 : 0);
      leftHand.position.y = -0.30 + (walking ? Math.sin(phase) * 0.015 : (airborne ? -0.05 : 0));
      leftHand.position.z = -0.58 + (airborne ? 0.06 : 0);
      // legs: opposite phase to the arms, tucked when airborne
      leftLeg.rotation.x = walking ? -swing * 0.5 : (airborne ? 0.7 : 0);
      rightLeg.rotation.x = walking ? swing * 0.5 : (airborne ? 0.7 : 0);
      leftLeg.position.y = -0.62 + (walking ? Math.abs(Math.sin(phase)) * 0.04 : 0);
      rightLeg.position.y = -0.62 + (walking ? Math.abs(Math.cos(phase)) * 0.04 : 0);
      // feet follow the legs
      leftFoot.position.y = -0.79 + (walking ? Math.abs(Math.sin(phase)) * 0.04 : (airborne ? 0.12 : 0));
      rightFoot.position.y = -0.79 + (walking ? Math.abs(Math.cos(phase)) * 0.04 : (airborne ? 0.12 : 0));
      leftFoot.position.z = -0.48 + (walking ? swing * 0.06 : (airborne ? -0.12 : 0));
      rightFoot.position.z = -0.48 - (walking ? swing * 0.06 : (airborne ? -0.12 : 0));
    }

    sky.position.copy(camera.position);
    renderer.render(scene, camera);
  }

  return { resize, draw };
}
