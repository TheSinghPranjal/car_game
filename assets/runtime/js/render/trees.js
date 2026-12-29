import * as THREE from "three";
import { foliageParts } from "./foliage.js";
import { separateInstanced } from "./geo.js";

/** Real branches and leaves up to here; a flat picture of the tree beyond. */
const NEAR = 72;
/** A tree keeps the form it has until it is this much further, so it never flickers between the two. */
const HOLD = 8;
/** Trees this close behind the camera can still throw a shadow into view. */
const BEHIND = 45;
const NEAR_LIMIT = 96;

const KINDS = ["oak", "pine", "cactus", "rock"];
const VARIANTS = 4;
const TILE = 128;

/** One picture of every tree shape, taken once per page: a row per kind, a column per variant. */
let atlas = null;
const pictured = new Map();
const tileOf = (kind, v) => KINDS.indexOf(kind) * VARIANTS + v;

/** How much of the light a real one catches: leaves shade one another, which a flat card cannot. */
const SHADE = { oak: 0.42, pine: 0.75, cactus: 0.75, rock: 0.8 };
const EMPTY = { oak: 0x4a6b38, pine: 0x27543a, cactus: 0x4a8544, rock: 0x6d675f };

/** Unlit copy, so the picture holds plain surface colour and the scene lights it afterwards. */
const flat = (material, shade) => new THREE.MeshBasicMaterial({ map: material.map, color: material.color.clone().multiplyScalar(shade), vertexColors: true, alphaTest: material.alphaTest, side: material.side, fog: false });

function measure(kind, v) {
  const box = new THREE.Box3();
  for (const { geometry } of foliageParts(kind, v / VARIANTS)) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    box.union(geometry.boundingBox);
  }
  const span = Math.max(box.max.y - box.min.y, 2 * Math.max(-box.min.x, box.max.x), 2 * Math.max(-box.min.z, box.max.z)) * 1.04;
  return { span, foot: box.min.y - span * 0.02, top: box.max.y, radius: Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) };
}

/** Takes the pictures not taken yet. Call once the leaf and bark textures are loaded. */
function photograph(renderer, kinds) {
  atlas ??= new THREE.WebGLRenderTarget(TILE * VARIANTS, TILE * KINDS.length, {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  const todo = kinds.filter((k) => !pictured.has(k));
  if (!todo.length) return;
  const old = { target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color()), auto: renderer.autoClear };
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  renderer.autoClear = false;
  renderer.setRenderTarget(atlas);
  for (const kind of todo) {
    pictured.set(kind, true);
    for (let v = 0; v < VARIANTS; v++) {
      const { span, foot } = measure(kind, v);
      const scene = new THREE.Scene();
      for (const p of foliageParts(kind, v / VARIANTS)) scene.add(new THREE.Mesh(p.geometry, flat(p.material, SHADE[kind])));
      camera.left = -span / 2;
      camera.right = span / 2;
      camera.top = span;
      camera.bottom = 0;
      camera.position.set(0, foot, 30);
      camera.updateProjectionMatrix();
      const x = v * TILE;
      const y = KINDS.indexOf(kind) * TILE;
      atlas.viewport.set(x, y, TILE, TILE);
      atlas.scissor.set(x, y, TILE, TILE);
      atlas.scissorTest = true;
      renderer.setRenderTarget(atlas);
      // Empty pixels carry the tree's own tone, so the smaller mip levels get no dark rim.
      renderer.setClearColor(new THREE.Color(EMPTY[kind]).multiplyScalar(SHADE[kind]), 0);
      renderer.clear();
      renderer.render(scene, camera);
      for (const m of scene.children) m.material.dispose();
    }
  }
  atlas.scissorTest = false;
  atlas.viewport.set(0, 0, atlas.width, atlas.height);
  renderer.setRenderTarget(old.target);
  renderer.setClearColor(old.color, old.alpha);
  renderer.autoClear = old.auto;
}

function cardMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: atlas.texture, alphaTest: 0.35, roughness: 0.9 });
  m.onBeforeCompile = function onBeforeCompileTreeCard(shader, renderer) {
    THREE.MeshStandardMaterial.prototype.onBeforeCompile.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 spot; attribute float tile;")
      .replace("#include <uv_vertex>", `
        vec2 cardUv = (uv + vec2(mod(tile, ${VARIANTS}.0), floor(tile / ${VARIANTS}.0))) / vec2(${VARIANTS}.0, ${KINDS.length}.0);
        #define uv cardUv
        #include <uv_vertex>
        #undef uv
        vec3 cardFace = vec3(cameraPosition.x - spot.x, 0.0, cameraPosition.z - spot.z);
        cardFace /= max(length(cardFace), 0.001);`)
      // A crown is lit from above and all round, not like a wall.
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(cardFace * 0.55 + vec3(cardFace.z * position.x, 0.75, -cardFace.x * position.x));")
      .replace("#include <begin_vertex>", "vec3 transformed = spot.xyz + (vec3(cardFace.z, 0.0, -cardFace.x) * position.x + vec3(0.0, position.y, 0.0)) * spot.w;");
  };
  return m;
}

/** Every tree, cactus and boulder. Near ones are real models; far ones share a single draw call of flat pictures. */
export class TreeField {
  constructor(kinds, limit = 3000) {
    this.kinds = [...new Set(kinds)];
    this.trees = [];
    this.group = new THREE.Group();
    this.models = new Map();
    this.sizes = new Map();
    for (const kind of this.kinds) {
      for (let v = 0; v < VARIANTS; v++) {
        const matrices = new THREE.InstancedBufferAttribute(new Float32Array(NEAR_LIMIT * 16), 16).setUsage(THREE.DynamicDrawUsage);
        const meshes = foliageParts(kind, v / VARIANTS).map((p) => {
          const mesh = new THREE.InstancedMesh(p.geometry, p.material, 0);
          mesh.instanceMatrix = matrices;
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
          mesh.userData.sharedGeometry = true;
          this.group.add(separateInstanced(mesh));
          return mesh;
        });
        this.models.set(tileOf(kind, v), { meshes, matrices, n: 0, key: 0 });
        this.sizes.set(tileOf(kind, v), measure(kind, v));
      }
    }
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.spots = new THREE.InstancedBufferAttribute(new Float32Array(limit * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.tiles = new THREE.InstancedBufferAttribute(new Float32Array(limit), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("spot", this.spots);
    geometry.setAttribute("tile", this.tiles);
    geometry.instanceCount = 0;
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.limit = limit;
    this.cards = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    this.cards.frustumCulled = false;
    this.cards.receiveShadow = true;
    this.cards.visible = false;
    this.group.add(this.cards);
    this.cardKey = 0;
  }

  /** pick: 0 to 1, chooses the shape. owner: passed to `remove` later. */
  add(kind, pick, x, y, z, yaw, size, owner = null) {
    const tile = tileOf(kind, Math.floor(pick * VARIANTS) % VARIANTS);
    const { span, foot, top, radius } = this.sizes.get(tile);
    const c = Math.cos(yaw) * size;
    const s = Math.sin(yaw) * size;
    this.trees.push({
      owner, tile, x, y, z, radius: radius * size, top: y + top * size, foot: y + foot * size, span: span * size, near: false,
      matrix: new Float32Array([c, 0, -s, 0, 0, size, 0, 0, s, 0, c, 0, x, y, z, 1]), id: (this.next = (this.next || 0) + 1),
    });
  }

  remove(owner) {
    this.trees = this.trees.filter((t) => t.owner !== owner);
  }

  prepare(renderer) {
    photograph(renderer, this.kinds);
    this.cards.material.dispose();
    this.cards.material = cardMaterial();
  }

  /** all: show every form of tree once, to get shaders ready. */
  update(view, all = false) {
    for (const m of this.models.values()) {
      m.n = 0;
      m.next = 7;
    }
    const spots = this.spots.array;
    const tiles = this.tiles.array;
    let n = 0;
    let key = 7;
    for (const t of this.trees) {
      const d = Math.hypot(t.x - view.x, t.z - view.z);
      t.near = d < NEAR + (t.near ? HOLD : 0);
      if (!all && !(d < BEHIND) && !view.spot(t.x, t.z, t.radius, t.top)) continue;
      const m = this.models.get(t.tile);
      if (t.near && m.n < NEAR_LIMIT) {
        m.matrices.array.set(t.matrix, m.n++ * 16);
        m.next = (Math.imul(m.next, 31) + t.id) | 0;
      } else if (n < this.limit) {
        spots[n * 4] = t.x;
        spots[n * 4 + 1] = t.foot;
        spots[n * 4 + 2] = t.z;
        spots[n * 4 + 3] = t.span;
        tiles[n++] = t.tile;
        key = (Math.imul(key, 31) + t.id) | 0;
      }
    }
    for (const m of this.models.values()) {
      for (const mesh of m.meshes) {
        mesh.count = m.n;
        mesh.visible = all || m.n > 0;
      }
      if (m.n && m.key !== m.next) send(m.matrices, m.n * 16);
      m.key = m.next;
    }
    this.cards.geometry.instanceCount = n;
    this.cards.visible = all || n > 0;
    if (n && key !== this.cardKey) {
      send(this.spots, n * 4);
      send(this.tiles, n);
    }
    this.cardKey = key;
    this.cardCount = n;
  }

  dispose() {
    this.cards.material.dispose();
    this.cards.geometry.dispose();
  }
}

function send(attribute, count) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count);
  attribute.needsUpdate = true;
}
