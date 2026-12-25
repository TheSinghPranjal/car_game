import * as THREE from "three";

const CATEGORY = {
  starter: { l: 3.8, w: 1.7, h: 1.35, ride: 0.38, wheel: 0.32 },
  sport: { l: 4.3, w: 1.85, h: 1.18, ride: 0.3, wheel: 0.34 },
  super: { l: 4.6, w: 1.95, h: 1.12, ride: 0.26, wheel: 0.35 },
  hyper: { l: 4.8, w: 2.02, h: 1.08, ride: 0.24, wheel: 0.36 },
  offroad: { l: 4.5, w: 2.0, h: 1.55, ride: 0.55, wheel: 0.46 },
  drift: { l: 4.25, w: 1.9, h: 1.16, ride: 0.28, wheel: 0.34 },
};

export function buildCarMesh(carDef, customization = {}) {
  const cat = CATEGORY[carDef.category] || CATEGORY.starter;
  const group = new THREE.Group();
  const paint = new THREE.Color(customization.paint || carDef.paints?.[0] || "#d9dee7");
  const bodyMat = new THREE.MeshStandardMaterial({ color: paint, metalness: 0.35, roughness: 0.42, emissive: paint, emissiveIntensity: 0.08 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x11151c, metalness: 0.3, roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x88aacc, metalness: 0.8, roughness: 0.1, transparent: true, opacity: 0.55 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffe6a0, emissiveIntensity: 1.4 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff3344, emissive: 0xff2233, emissiveIntensity: 1.1 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(cat.w, cat.h * 0.45, cat.l), bodyMat);
  body.position.y = cat.ride + cat.h * 0.28;
  body.castShadow = true;
  group.add(body);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(cat.w * 0.82, cat.h * 0.38, cat.l * 0.42), glassMat);
  cabin.position.set(0, cat.ride + cat.h * 0.62, -cat.l * 0.04);
  group.add(cabin);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(cat.w * 0.92, cat.h * 0.16, cat.l * 0.28), bodyMat);
  hood.position.set(0, cat.ride + cat.h * 0.42, cat.l * 0.3);
  group.add(hood);

  if (carDef.category !== "starter") {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(cat.w * 0.9, 0.06, 0.28), darkMat);
    wing.position.set(0, cat.ride + cat.h * 0.72, -cat.l * 0.46);
    group.add(wing);
  }
  if (carDef.category === "offroad") {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(cat.w * 0.7, 0.08, 0.08), darkMat);
    bar.position.set(0, cat.ride + cat.h * 0.95, 0);
    group.add(bar);
  }

  const wheelGeo = new THREE.CylinderGeometry(cat.wheel, cat.wheel, 0.28, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });
  const wheels = [];
  const wx = cat.w * 0.52;
  const wz = cat.l * 0.32;
  for (const [x, z] of [
    [-wx, wz],
    [wx, wz],
    [-wx, -wz],
    [wx, -wz],
  ]) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.position.set(x, cat.wheel, z);
    group.add(wheel);
    wheels.push(wheel);
  }

  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.08), lightMat);
  const hr = hl.clone();
  hl.position.set(-cat.w * 0.32, cat.ride + 0.35, cat.l * 0.5);
  hr.position.set(cat.w * 0.32, cat.ride + 0.35, cat.l * 0.5);
  group.add(hl, hr);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.08), tailMat);
  const tr = tl.clone();
  tl.position.set(-cat.w * 0.32, cat.ride + 0.38, -cat.l * 0.5);
  tr.position.set(cat.w * 0.32, cat.ride + 0.38, -cat.l * 0.5);
  group.add(tl, tr);

  if (customization.neon && customization.neon !== "#000000") {
    const neon = new THREE.PointLight(customization.neon, 1.4, 8);
    neon.position.set(0, 0.15, 0);
    group.add(neon);
  }

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.34, 1.7, 8),
    new THREE.MeshBasicMaterial({ color: 0x1aa7ff, transparent: true, opacity: 0.95 }),
  );
  flame.rotation.x = -Math.PI / 2;
  flame.position.set(0, cat.ride + 0.32, -cat.l * 0.62);
  flame.visible = false;
  group.add(flame);

  group.userData.wheels = wheels;
  group.userData.flame = flame;
  group.userData.dims = cat;
  return group;
}

export function buildBuilding(w, h, d, color, emissive) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.15, emissive, emissiveIntensity: 0.15 }),
  );
  mesh.position.y = h / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildTree(kind) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.4, 6), new THREE.MeshStandardMaterial({ color: 0x5a3a22 }));
  trunk.position.y = 0.7;
  g.add(trunk);
  if (kind === "cactus") {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.2, 7), new THREE.MeshStandardMaterial({ color: 0x3f7a3a }));
    body.position.y = 1.3;
    g.add(body);
  } else if (kind === "pine") {
    const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.2, 7), new THREE.MeshStandardMaterial({ color: 0x1f4d32 }));
    leaves.position.y = 2.6;
    g.add(leaves);
  } else {
    const leaves = new THREE.Mesh(new THREE.SphereGeometry(1.3, 8, 6), new THREE.MeshStandardMaterial({ color: 0x3d7a3a }));
    leaves.position.y = 2.1;
    g.add(leaves);
  }
  return g;
}
