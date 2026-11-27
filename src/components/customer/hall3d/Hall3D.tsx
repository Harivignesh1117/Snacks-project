"use client";
/* eslint-disable react-hooks/immutability --
   three.js objects (camera, textures, instance buffers) are mutated inside useFrame / layout
   effects by design, and Math.random only seeds procedural textures once. */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Hall3D as Hall, Seat3D } from "./hallGeometry";

export type Mode = "intro" | "overview" | "pov" | "leaving";

type Props = {
  hall: Hall;
  movieName: string | null;
  mode: Mode;
  selectedId: string | null;
  /** seat the camera zooms to in overview (null = whole hall) */
  focusId: string | null;
  onSelect: (id: string) => void;
  onReady?: () => void;
};

const LEATHER = new THREE.Color("#1d1e23");
const LEATHER_HOVER = new THREE.Color("#3b3d46");
const LEATHER_PICKED = new THREE.Color("#5b25f0");
const BADGE = new THREE.Color(0.35, 0.75, 3.2);
const BADGE_PICKED = new THREE.Color(1.3, 0.6, 3.2);

export default function Hall3DView(props: Props) {
  return (
    <Canvas
      dpr={[1, 1.6]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      camera={{ fov: 52, near: 0.1, far: 300, position: introStart(props.hall).pos.toArray() }}
    >
      <color attach="background" args={["#060607"]} />
      <Scene {...props} />
    </Canvas>
  );
}

function Scene({ hall, movieName, mode, selectedId, focusId, onSelect, onReady }: Props) {
  const selected = selectedId ? hall.byId.get(selectedId) ?? null : null;
  const focus = focusId ? hall.byId.get(focusId) ?? null : null;
  const [arrived, setArrived] = useState(false);
  const viewKey = `${mode}|${mode === "overview" ? focusId ?? "" : ""}`;
  const [lastKey, setLastKey] = useState(viewKey);
  if (lastKey !== viewKey) {
    setLastKey(viewKey);
    setArrived(false);
  }

  return (
    <>
      <EnvironmentLight />
      <HouseLights hall={hall} mode={mode} />
      <Room hall={hall} />
      <LedStrips hall={hall} />
      <Screen hall={hall} title={movieName} />
      <AisleLights hall={hall} />
      <Seats hall={hall} selectedId={selectedId} onSelect={onSelect} interactive={mode === "overview"} />
      {selected && <SelectedMarker seat={selected} showLabel={mode === "overview"} />}
      <CameraRig hall={hall} mode={mode} seat={mode === "overview" ? focus : selected} onArrive={() => setArrived(true)} />
      <OrbitControls
        makeDefault
        enabled={mode === "overview" && arrived}
        enableDamping
        dampingFactor={0.08}
        screenSpacePanning
        minDistance={4}
        maxDistance={70}
        minPolarAngle={0.25}
        maxPolarAngle={1.45}
        minAzimuthAngle={-1.0}
        maxAzimuthAngle={1.0}
        rotateSpeed={0.55}
      />
      <ReadySignal onReady={onReady} />
    </>
  );
}

function ReadySignal({ onReady }: { onReady?: () => void }) {
  const n = useRef(0);
  useFrame(() => {
    if (++n.current === 3) onReady?.();
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* textures                                                             */
/* ------------------------------------------------------------------ */

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Warm wooden parquet, 2 m per tile. */
function makeParquet() {
  return canvasTex(512, 512, (c) => {
    const plankW = 64;
    const plankL = 256;
    for (let col = 0; col < 512 / plankW; col++) {
      const off = (col % 2) * (plankL / 2);
      for (let y = -plankL; y < 512; y += plankL) {
        const tone = 28 + Math.random() * 10;
        c.fillStyle = `hsl(${tone}, ${38 + Math.random() * 10}%, ${24 + Math.random() * 8}%)`;
        c.fillRect(col * plankW, y + off, plankW, plankL);
        for (let g = 0; g < 9; g++) {
          c.strokeStyle = `rgba(60,30,10,${0.08 + Math.random() * 0.12})`;
          c.lineWidth = 1 + Math.random();
          c.beginPath();
          const gx = col * plankW + Math.random() * plankW;
          c.moveTo(gx, y + off);
          c.bezierCurveTo(gx + 4, y + off + 80, gx - 4, y + off + 170, gx + 2, y + off + plankL);
          c.stroke();
        }
        c.fillStyle = "rgba(20,10,4,0.55)";
        c.fillRect(col * plankW, y + off, plankW, 2);
      }
      c.fillStyle = "rgba(20,10,4,0.5)";
      c.fillRect(col * plankW, 0, 2, 512);
    }
  });
}

/** Vertical-grain wood wall panelling. */
function makeWoodPanel() {
  return canvasTex(512, 256, (c) => {
    c.fillStyle = "#8a5a33";
    c.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 160; i++) {
      c.strokeStyle = `rgba(${Math.random() > 0.5 ? "60,30,12" : "200,140,90"},${0.06 + Math.random() * 0.1})`;
      c.lineWidth = 1 + Math.random() * 2;
      const x = Math.random() * 512;
      c.beginPath();
      c.moveTo(x, 0);
      c.bezierCurveTo(x + 6, 80, x - 6, 170, x + 3, 256);
      c.stroke();
    }
    for (let x = 0; x < 512; x += 128) {
      c.fillStyle = "rgba(25,12,5,0.6)";
      c.fillRect(x, 0, 2, 256);
    }
  });
}

/** Soft blob used for additive glows (LEDs, floor spill). */
function makeGlow(r: number, g: number, b: number) {
  return canvasTex(128, 128, (c) => {
    const grd = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grd.addColorStop(0.35, `rgba(${r},${g},${b},0.45)`);
    grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
    c.fillStyle = grd;
    c.fillRect(0, 0, 128, 128);
  });
}

/** Horizontal band that fades top and bottom — the halo around an LED strip. */
function makeBand() {
  return canvasTex(8, 128, (c) => {
    const grd = c.createLinearGradient(0, 0, 0, 128);
    grd.addColorStop(0, "rgba(255,255,255,0)");
    grd.addColorStop(0.5, "rgba(255,248,235,0.9)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = grd;
    c.fillRect(0, 0, 8, 128);
  });
}

function textTex(text: string, color: string, bg: string, w = 256, h = 96, font = "800 60px Arial, sans-serif") {
  return canvasTex(w, h, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = color;
    c.font = font;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, w / 2, h / 2 + 3);
  });
}

/* ------------------------------------------------------------------ */
/* light                                                                */
/* ------------------------------------------------------------------ */

function EnvironmentLight() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useLayoutEffect(() => {
    RectAreaLightUniformsLib.init();
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.32;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function HouseLights({ hall, mode }: { hall: Hall; mode: Mode }) {
  const group = useRef<THREE.Group>(null);
  const level = useRef(0.4);
  const base = useRef<number[]>([]);

  useFrame((_, dt) => {
    // lights come up as you walk in; dim a little when you sit down to look at the screen
    const target = mode === "pov" ? 0.6 : mode === "leaving" ? 0.15 : 1;
    level.current += (target - level.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 3));
    group.current?.children.forEach((l, i) => {
      const light = l as THREE.Light;
      if (!("intensity" in light)) return;
      if (base.current[i] === undefined) base.current[i] = light.intensity;
      light.intensity = base.current[i] * level.current;
    });
  });

  return (
    <group ref={group}>
      <hemisphereLight args={["#eef1f8", "#4a3424", 1.25]} />
      <ambientLight intensity={0.25} />
      {/* one soft key light from the ceiling: cheap enough for any phone */}
      <directionalLight position={[2, hall.ceilY + 6, hall.backZ * 0.7]} intensity={1.6} color="#fff3e2" />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* architecture                                                         */
/* ------------------------------------------------------------------ */

function Room({ hall }: { hall: Hall }) {
  const { halfW, backZ, ceilY, frontZ, D, H, rows } = hall;
  const tex = useMemo(() => {
    const parquet = makeParquet();
    const wood = makeWoodPanel();
    return { parquet, wood };
  }, []);

  const mats = useMemo(() => {
    const floor = (rx: number, rz: number) => {
      const t = tex.parquet.clone();
      t.repeat.set(rx, rz);
      t.needsUpdate = true;
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.02 });
    };
    const woodPanel = (rx: number) => {
      const t = tex.wood.clone();
      t.repeat.set(rx, 1);
      t.needsUpdate = true;
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
    };
    const riser = new THREE.MeshStandardMaterial({ color: "#3a2416", roughness: 0.7 });
    return { floor, woodPanel, riser };
  }, [tex]);

  const frontDepth = frontZ - D / 2 + 0.3;
  const wallDepth = backZ + 0.3;
  const wallMat = <meshStandardMaterial color="#17171a" roughness={0.92} />;

  // one stepped platform per row, wall to wall
  const steps = useMemo(
    () =>
      Array.from({ length: rows }, (_, r) => {
        const top = r * H;
        const depth = r === rows - 1 ? backZ - (frontZ + r * D - D / 2) : D;
        const z0 = frontZ + r * D - D / 2;
        const h = Math.max(top, 0.001) + 0.02;
        const topMat = mats.floor((halfW * 2) / 2, depth / 2);
        return { z: z0 + depth / 2, y: top - h / 2 + 0.001, h, depth, top, materials: [mats.riser, mats.riser, topMat, mats.riser, mats.riser, mats.riser] };
      }),
    [rows, H, backZ, frontZ, D, halfW, mats],
  );

  const wainscotLeft = mats.woodPanel(1);
  const sideWood = useMemo(
    () =>
      [{ z0: -0.3, z1: frontZ - D / 2, y: 0 }, ...steps.map((s) => ({ z0: s.z - s.depth / 2, z1: s.z + s.depth / 2, y: s.top }))].map((seg) => {
        const len = seg.z1 - seg.z0;
        return { ...seg, len, mat: mats.woodPanel(len / 2.6) };
      }),
    [steps, frontZ, D, mats],
  );

  // tall fabric acoustic panels on the upper side walls
  const panels = useMemo(() => {
    const out: { x: number; y: number; z: number; h: number; ry: number; tone: string }[] = [];
    for (const side of [-1, 1]) {
      let k = 0;
      for (let z = 1.2; z < backZ - 1.6; z += 3.1) {
        const base = hall.floorAt(z) + 1.35;
        const top = ceilY - 0.35;
        out.push({ x: side * (halfW - 0.04), y: (base + top) / 2, z: z + 1.45, h: top - base, ry: side < 0 ? Math.PI / 2 : -Math.PI / 2, tone: k++ % 2 ? "#4f3422" : "#5d3d27" });
      }
    }
    return out;
  }, [hall, halfW, backZ, ceilY]);

  const exitTex = useMemo(() => textTex("EXIT", "#ff2b2b", "#1a0303", 256, 96, "900 64px Arial, sans-serif"), []);
  const exits = useMemo(() => {
    const doorZ = 2.4;
    return [
      { x: -halfW + 0.03, z: doorZ, ry: Math.PI / 2 },
      { x: halfW - 0.03, z: doorZ, ry: -Math.PI / 2 },
      { x: -halfW + 0.03, z: backZ - 1.4, ry: Math.PI / 2 },
      { x: halfW - 0.03, z: backZ - 1.4, ry: -Math.PI / 2 },
    ];
  }, [halfW, backZ]);

  // ceiling downlights and spot cans
  const ceilingDots = useMemo(() => {
    const pts: [number, number][] = [];
    for (let z = 2; z < backZ - 1; z += 3.2) for (let x = -halfW + 2.2; x < halfW - 1.5; x += 3.4) pts.push([x, z]);
    return pts;
  }, [halfW, backZ]);
  const dotsRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    ceilingDots.forEach(([x, z], i) => {
      m.makeRotationX(Math.PI / 2).setPosition(x, ceilY - 0.01, z);
      dotsRef.current!.setMatrixAt(i, m);
    });
    dotsRef.current!.instanceMatrix.needsUpdate = true;
  }, [ceilingDots, ceilY]);
  useFrame(({ camera }) => {
    if (dotsRef.current) dotsRef.current.visible = camera.position.y < ceilY;
  });

  return (
    <group>
      {/* floor in front of the first row */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -0.3 + frontDepth / 2]}>
        <planeGeometry args={[halfW * 2, frontDepth]} />
        <primitive object={mats.floor(halfW, frontDepth / 2)} attach="material" />
      </mesh>
      {/* stadium steps */}
      {steps.map((s, i) => (
        <mesh key={i} position={[0, s.y, s.z]} material={s.materials}>
          <boxGeometry args={[halfW * 2, s.h, s.depth]} />
        </mesh>
      ))}

      {/* walls */}
      <mesh position={[-halfW, ceilY / 2, wallDepth / 2 - 0.3]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[wallDepth, ceilY]} />
        {wallMat}
      </mesh>
      <mesh position={[halfW, ceilY / 2, wallDepth / 2 - 0.3]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[wallDepth, ceilY]} />
        {wallMat}
      </mesh>
      <mesh position={[0, ceilY / 2, backZ]} rotation-y={Math.PI}>
        <planeGeometry args={[halfW * 2, ceilY]} />
        {wallMat}
      </mesh>
      <mesh position={[0, ceilY / 2, -0.3]}>
        <planeGeometry args={[halfW * 2, ceilY]} />
        <meshStandardMaterial color="#0c0c0e" roughness={0.95} />
      </mesh>
      <mesh position={[0, ceilY, wallDepth / 2 - 0.3]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[halfW * 2, wallDepth]} />
        <meshStandardMaterial color="#0d0d10" roughness={1} />
      </mesh>

      {/* wood panelling: under the screen and along both side walls */}
      <mesh position={[0, 0.7, -0.27]} material={wainscotLeft}>
        <boxGeometry args={[halfW * 2, 1.4, 0.05]} />
      </mesh>
      {sideWood.map((seg, i) =>
        [-1, 1].map((side) => (
          <mesh key={`${i}${side}`} position={[side * (halfW - 0.025), seg.y + 0.55, (seg.z0 + seg.z1) / 2]} rotation-y={side < 0 ? Math.PI / 2 : -Math.PI / 2} material={seg.mat}>
            <boxGeometry args={[seg.len, 1.1, 0.05]} />
          </mesh>
        )),
      )}
      {panels.map((p, i) => (
        <mesh key={i} position={[p.x, p.y, p.z]} rotation-y={p.ry}>
          <boxGeometry args={[2.85, p.h, 0.06]} />
          <meshStandardMaterial color={p.tone} roughness={0.95} />
        </mesh>
      ))}

      {/* front speakers */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (halfW - 0.45), ceilY - 1.1, 0.6]} rotation-y={-side * 0.5}>
          <boxGeometry args={[0.55, 0.85, 0.4]} />
          <meshStandardMaterial color="#121214" roughness={0.5} />
        </mesh>
      ))}

      {/* exit doors + red signs */}
      {exits.map((e, i) => {
        const fy = hall.floorAt(e.z);
        return (
          <group key={i} position={[e.x, fy, e.z]} rotation-y={e.ry}>
            <mesh position={[0, 1.1, 0.03]}>
              <planeGeometry args={[1.4, 2.2]} />
              <meshStandardMaterial color="#0e0e10" roughness={0.6} />
            </mesh>
            <mesh position={[0, 2.55, 0.05]}>
              <planeGeometry args={[0.6, 0.22]} />
              <meshBasicMaterial map={exitTex} toneMapped={false} />
            </mesh>
          </group>
        );
      })}

      {/* recessed downlights */}
      <instancedMesh ref={dotsRef} args={[undefined, undefined, ceilingDots.length]}>
        <circleGeometry args={[0.09, 20]} />
        <meshBasicMaterial color="#fff6e8" toneMapped={false} side={THREE.DoubleSide} />
      </instancedMesh>
      {/* projector port on the back wall */}
      <mesh position={[0, hall.lastY + 2.7, backZ - 0.02]} rotation-y={Math.PI}>
        <planeGeometry args={[0.7, 0.4]} />
        <meshBasicMaterial color="#cfd6e6" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** White linear LED strips running along the side walls, stepping up like the ones in the photo. */
function LedStrips({ hall }: { hall: Hall }) {
  const band = useMemo(() => makeBand(), []);
  const segs = useMemo(() => {
    const yBack = Math.min(hall.ceilY - 0.6, hall.lastY + 3.0);
    const yFront = Math.max(2.6, yBack - 1.2);
    const zMid = hall.frontZ + (hall.rows * hall.D) * 0.3;
    const path: [number, number][] = [
      [0.2, yFront],
      [zMid - 0.7, yFront],
      [zMid + 0.7, yBack],
      [hall.backZ - 0.3, yBack],
    ];
    const out: { pos: THREE.Vector3; quat: THREE.Quaternion; len: number }[] = [];
    for (const side of [-1, 1]) {
      const normal = new THREE.Vector3(-side, 0, 0); // facing into the room
      for (let i = 0; i < path.length - 1; i++) {
        const [z0, y0] = path[i];
        const [z1, y1] = path[i + 1];
        const along = new THREE.Vector3(0, y1 - y0, z1 - z0).normalize();
        const yAxis = normal.clone().cross(along);
        const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, yAxis, normal));
        out.push({ pos: new THREE.Vector3(side * (hall.halfW - 0.06), (y0 + y1) / 2, (z0 + z1) / 2), quat, len: Math.hypot(z1 - z0, y1 - y0) });
      }
    }
    return out;
  }, [hall]);

  return (
    <group>
      {segs.map((s, i) => (
        <group key={i} position={s.pos} quaternion={s.quat}>
          <mesh>
            <boxGeometry args={[s.len + 0.03, 0.045, 0.05]} />
            <meshBasicMaterial color={[1.6, 1.55, 1.45]} toneMapped={false} />
          </mesh>
          {/* soft halo washing the wall around the strip */}
          <mesh position={[0, 0, -0.02]}>
            <planeGeometry args={[s.len + 0.4, 0.75]} />
            <meshBasicMaterial map={band} transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Screen({ hall, title }: { hall: Hall; title: string | null }) {
  const { w, h, cy } = hall.screen;
  const tex = useMemo(
    () =>
      canvasTex(1024, 466, (c) => {
        const g = c.createRadialGradient(512, 233, 40, 512, 233, 620);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(1, "#d9dde4");
        c.fillStyle = g;
        c.fillRect(0, 0, 1024, 466);
        if (title) {
          c.fillStyle = "rgba(120,128,142,0.55)";
          c.font = "600 26px Arial, sans-serif";
          c.textAlign = "center";
          (c as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "10px";
          c.fillText("NOW SHOWING", 512, 205);
          c.font = "700 54px Georgia, serif";
          (c as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "4px";
          c.fillText(title.toUpperCase(), 512, 270, 900);
        }
      }),
    [title],
  );
  const light = useRef<THREE.RectAreaLight>(null);
  useLayoutEffect(() => light.current?.lookAt(0, cy, 30), [cy]);
  return (
    <group>
      <mesh position={[0, cy, -0.26]}>
        <planeGeometry args={[w + 0.3, h + 0.3]} />
        <meshBasicMaterial color="#050505" />
      </mesh>
      <mesh position={[0, cy, -0.24]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} toneMapped={false} color={[0.93, 0.94, 0.96]} />
      </mesh>
      <rectAreaLight ref={light} position={[0, cy, 0]} width={w} height={h} intensity={2.4} color="#f4f6ff" />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* recliner seats                                                       */
/* ------------------------------------------------------------------ */

function rb(w: number, h: number, d: number, r: number) {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  return g.index ? g.toNonIndexed() : g;
}

function useSeatParts(W: number) {
  return useMemo(() => {
    const sw = W * 0.74;
    const base = rb(sw, 0.34, 0.62, 0.04).translate(0, 0.17, -0.02);
    const cushion = rb(sw, 0.16, 0.6, 0.07).translate(0, 0.42, 0);
    const back = rb(sw, 0.62, 0.22, 0.08).rotateX(0.14).translate(0, 0.84, 0.36);
    const head = rb(sw + 0.02, 0.22, 0.26, 0.1).rotateX(0.14).translate(0, 1.22, 0.42);
    const parts = [base, cushion, back, head];
    for (const s of [-1, 1]) {
      parts.push(rb(0.12, 0.62, 0.8, 0.04).translate(s * (W / 2 - 0.065), 0.31, 0.04));
      parts.push(rb(0.15, 0.07, 0.74, 0.03).translate(s * (W / 2 - 0.065), 0.645, 0.02));
    }
    const leather = mergeGeometries(parts)!;
    const cup = new THREE.CylinderGeometry(0.05, 0.045, 0.03, 16, 1, true).translate(W / 2 - 0.065, 0.68, -0.26).toNonIndexed();
    const badge = new THREE.PlaneGeometry(0.15, 0.11).rotateY(Math.PI / 2).translate(W / 2 - 0.065 + 0.062, 0.36, -0.2);
    const label = new THREE.PlaneGeometry(0.4, 0.17).rotateX(-Math.PI / 2 + 0.14).translate(0, 1.334, 0.436);
    const hit = new THREE.BoxGeometry(W, 1.4, 1.1).translate(0, 0.7, 0.12);
    return { leather, cup, badge, label, hit };
  }, [W]);
}

/** One texture holding every seat number, so all labels draw in a single call. */
function useLabelAtlas(seats: Seat3D[]) {
  return useMemo(() => {
    const cols = 16;
    const rowsN = Math.ceil(seats.length / cols);
    const cw = 128;
    const ch = 56;
    const tex = canvasTex(cols * cw, rowsN * ch, (c) => {
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "800 38px Arial, sans-serif";
      seats.forEach((s, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const y = (rowsN - 1 - row) * ch; // canvas is flipped when uploaded
        c.fillStyle = "rgba(10,10,12,0.0)";
        c.fillRect(col * cw, y, cw, ch);
        c.fillStyle = "#e9ecf3";
        c.fillText(s.id, col * cw + cw / 2, y + ch / 2 + 2);
      });
    });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return { tex, grid: new THREE.Vector2(cols, rowsN) };
  }, [seats]);
}

const labelVert = /* glsl */ `
  attribute float aCell;
  uniform vec2 uGrid;
  varying vec2 vUv;
  void main() {
    float col = mod(aCell, uGrid.x);
    float row = floor(aCell / uGrid.x);
    vUv = (uv + vec2(col, row)) / uGrid;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;
const labelFrag = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(uMap, vUv);
    if (c.a < 0.35) discard;
    gl_FragColor = vec4(c.rgb * 0.85, c.a);
  }`;

function Seats({ hall, selectedId, onSelect, interactive }: { hall: Hall; selectedId: string | null; onSelect: (id: string) => void; interactive: boolean }) {
  const parts = useSeatParts(hall.W);
  const atlas = useLabelAtlas(hall.seats);
  const leatherRef = useRef<THREE.InstancedMesh>(null);
  const cupRef = useRef<THREE.InstancedMesh>(null);
  const badgeRef = useRef<THREE.InstancedMesh>(null);
  const labelRef = useRef<THREE.InstancedMesh>(null);
  const hitRef = useRef<THREE.InstancedMesh>(null);
  const [hover, setHover] = useState<number | null>(null);
  const n = hall.seats.length;

  const labelGeo = useMemo(() => {
    const g = parts.label.clone();
    g.setAttribute("aCell", new THREE.InstancedBufferAttribute(new Float32Array(hall.seats.map((_, i) => i)), 1));
    return g;
  }, [parts.label, hall.seats]);
  const labelUniforms = useMemo(() => ({ uMap: { value: atlas.tex }, uGrid: { value: atlas.grid } }), [atlas]);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    hall.seats.forEach((s, i) => {
      m.makeTranslation(s.x, s.y, s.z);
      for (const r of [leatherRef, cupRef, badgeRef, labelRef, hitRef]) r.current!.setMatrixAt(i, m);
    });
    for (const r of [leatherRef, cupRef, badgeRef, labelRef, hitRef]) {
      r.current!.instanceMatrix.needsUpdate = true;
      r.current!.computeBoundingSphere();
    }
  }, [hall]);

  useLayoutEffect(() => {
    hall.seats.forEach((s, i) => {
      const picked = s.id === selectedId;
      leatherRef.current!.setColorAt(i, picked ? LEATHER_PICKED : i === hover ? LEATHER_HOVER : LEATHER);
      badgeRef.current!.setColorAt(i, picked ? BADGE_PICKED : BADGE);
    });
    leatherRef.current!.instanceColor!.needsUpdate = true;
    badgeRef.current!.instanceColor!.needsUpdate = true;
  }, [hall, hover, selectedId]);

  useEffect(() => {
    document.body.style.cursor = hover !== null && interactive ? "pointer" : "";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hover, interactive]);

  return (
    <group>
      <instancedMesh
        ref={hitRef}
        args={[parts.hit, undefined, n]}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          if (!interactive || e.pointerType !== "mouse" || e.instanceId === undefined) return;
          e.stopPropagation();
          if (e.instanceId !== hover) setHover(e.instanceId);
        }}
        onPointerOut={() => setHover(null)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (!interactive || e.delta > 8 || e.instanceId === undefined) return;
          e.stopPropagation();
          onSelect(hall.seats[e.instanceId].id);
        }}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </instancedMesh>
      <instancedMesh ref={leatherRef} args={[parts.leather, undefined, n]}>
        <meshStandardMaterial roughness={0.36} metalness={0.05} envMapIntensity={1.4} />
      </instancedMesh>
      <instancedMesh ref={cupRef} args={[parts.cup, undefined, n]}>
        <meshStandardMaterial color="#5a5d66" metalness={0.8} roughness={0.3} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={badgeRef} args={[parts.badge, undefined, n]}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={labelRef} args={[labelGeo, undefined, n]}>
        <shaderMaterial vertexShader={labelVert} fragmentShader={labelFrag} uniforms={labelUniforms} transparent />
      </instancedMesh>
    </group>
  );
}

/** Blue LED nosing on every aisle step plus the blue spill on the floor, like the photo. */
function AisleLights({ hall }: { hall: Hall }) {
  const ledRef = useRef<THREE.InstancedMesh>(null);
  const glowRef = useRef<THREE.InstancedMesh>(null);
  const glowTex = useMemo(() => makeGlow(40, 110, 255), []);
  const items = useMemo(() => {
    const out: { x: number; y: number; z: number }[] = [];
    for (let r = 0; r < hall.rows; r++) for (const x of hall.aisleX) out.push({ x, y: r * hall.H, z: hall.frontZ + r * hall.D - hall.D / 2 });
    return out;
  }, [hall]);
  // extra spill beside every seat that sits on an aisle
  const seatSpill = useMemo(() => hall.seats.filter((s) => s.aisleSide !== 0).map((s) => ({ x: s.x + s.aisleSide * (hall.W / 2 + 0.25), y: s.y, z: s.z - 0.1 })), [hall]);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const rot = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    items.forEach((it, i) => {
      ledRef.current!.setMatrixAt(i, m.makeTranslation(it.x, it.y - 0.015, it.z - 0.012));
    });
    [...items.map((it) => ({ ...it, z: it.z + hall.D * 0.3, s: 1 })), ...seatSpill.map((p) => ({ ...p, s: 0.8 }))].forEach((it, i) => {
      m.makeScale(it.s, it.s, it.s).premultiply(rot);
      m.multiplyMatrices(new THREE.Matrix4().makeTranslation(it.x, it.y + 0.012, it.z), m);
      glowRef.current!.setMatrixAt(i, m);
    });
    ledRef.current!.instanceMatrix.needsUpdate = true;
    glowRef.current!.instanceMatrix.needsUpdate = true;
    ledRef.current!.computeBoundingSphere();
    glowRef.current!.computeBoundingSphere();
  }, [items, seatSpill, hall.D]);

  return (
    <group>
      <instancedMesh ref={ledRef} args={[undefined, undefined, items.length]}>
        <boxGeometry args={[0.9, 0.025, 0.025]} />
        <meshBasicMaterial color={[0.35, 0.7, 2.4]} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={glowRef} args={[undefined, undefined, items.length + seatSpill.length]}>
        <planeGeometry args={[1.5, 1.3]} />
        <meshBasicMaterial map={glowTex} transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

function SelectedMarker({ seat, showLabel }: { seat: Seat3D; showLabel: boolean }) {
  const ring = useRef<THREE.Mesh>(null);
  const pin = useRef<THREE.Group>(null);
  const born = useRef<number | null>(null);
  useLayoutEffect(() => {
    born.current = null;
  }, [seat.id]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (born.current === null) born.current = t;
    const pop = Math.min(1, (t - born.current) / 0.45);
    if (ring.current) {
      const k = (t * 0.9) % 1;
      ring.current.scale.setScalar(0.7 + k * 1.2);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    }
    if (pin.current) {
      pin.current.position.y = 1.95 + Math.sin(t * 2.6) * 0.08 + (1 - pop) * 1.2;
      pin.current.rotation.y = t * 1.5;
    }
  });
  return (
    <group position={[seat.x, seat.y, seat.z]}>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.02, -0.1]}>
        <ringGeometry args={[0.55, 0.64, 48]} />
        <meshBasicMaterial color={[1.1, 0.45, 3]} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <group ref={pin}>
        <mesh rotation-x={Math.PI}>
          <coneGeometry args={[0.13, 0.32, 20]} />
          <meshStandardMaterial color="#7b4bff" emissive="#4a0fe0" emissiveIntensity={0.9} />
        </mesh>
        <mesh position-y={0.2}>
          <sphereGeometry args={[0.15, 20, 14]} />
          <meshStandardMaterial color="#7b4bff" emissive="#4a0fe0" emissiveIntensity={0.9} />
        </mesh>
        {showLabel && (
          <Html center position={[0, 0.65, 0]} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
            <div className="hall-tag">{seat.id}</div>
          </Html>
        )}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* camera                                                               */
/* ------------------------------------------------------------------ */

type View = { pos: THREE.Vector3; look: THREE.Vector3; fov: number };

/** Standing in the side aisle near the front, looking across the hall — like the photo. */
function introStart(hall: Hall): View {
  const z = hall.frontZ + hall.rows * hall.D * 0.42;
  return {
    pos: new THREE.Vector3(hall.halfW - 0.9, hall.floorAt(z) + 2.2, z),
    look: new THREE.Vector3(-hall.halfW * 0.25, hall.screen.cy - 0.6, 0),
    fov: 62,
  };
}

function CameraRig({ hall, mode, seat, onArrive }: { hall: Hall; mode: Mode; seat: Seat3D | null; onArrive: () => void }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / s.size.height);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  const look = useRef(introStart(hall).look.clone());
  const anim = useRef<{ from: View; to: View; t: number; dur: number } | null>(null);
  const settled = useRef<View | null>(null);
  const prevMode = useRef<Mode>(mode);
  const arriveCb = useRef(onArrive);
  useEffect(() => {
    arriveCb.current = onArrive;
  });
  const seatKey = mode === "intro" ? null : seat?.id ?? null;

  const target = useMemo((): View => {
    const { cy, w, h, bottom } = hall.screen;
    const s = seatKey ? hall.byId.get(seatKey) ?? null : null;
    if (mode === "intro") {
      const v = introStart(hall);
      return { pos: v.pos.clone().add(new THREE.Vector3(-1.2, 0.3, -1.5)), look: v.look, fov: aspect < 1 ? 78 : 60 };
    }
    if (mode === "leaving") return { pos: new THREE.Vector3(0, cy, 4.5), look: new THREE.Vector3(0, cy, 0), fov: 40 };
    if (mode === "pov" && s) {
      const eye = new THREE.Vector3(s.x, s.y + 1.32, s.z + 0.12);
      const dist = eye.z + 0.24;
      const halfH = Math.atan(w / 2 / dist) * 1.1;
      const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfH) / aspect));
      return { pos: eye, look: new THREE.Vector3(s.x * 0.15, cy - 0.25, 0), fov: THREE.MathUtils.clamp(vfov, 45, 100) };
    }
    if (mode === "overview" && s) {
      const fov = aspect < 1 ? 55 : 45;
      const tanH = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect;
      const dist = Math.max(4.5, (aspect < 1 ? 2.4 : 5) / tanH);
      const elev = THREE.MathUtils.degToRad(42);
      const lk = new THREE.Vector3(s.x * 0.9, s.y + 0.6, s.z - 0.8);
      return { pos: lk.clone().add(new THREE.Vector3(0, Math.sin(elev), Math.cos(elev)).multiplyScalar(dist)), look: lk, fov };
    }
    // overview of the whole hall from behind the back row, screen and every seat in frame
    const fov = aspect < 1 ? 55 : 45;
    const pts = hall.seats.map((p) => new THREE.Vector3(p.x, p.y + 1.2, p.z));
    for (const sx of [-w / 2, w / 2]) for (const sy of [bottom, bottom + h]) pts.push(new THREE.Vector3(sx, sy, -0.24));
    const centre = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
    const elev = THREE.MathUtils.degToRad(aspect < 1 ? 48 : 30);
    const dir = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev));
    const up = new THREE.Vector3(0, Math.cos(elev), -Math.sin(elev));
    const tanV = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const tanH = tanV * aspect;
    let dist = 0;
    for (const p of pts) {
      const d = p.clone().sub(centre);
      const along = d.dot(dir);
      dist = Math.max(dist, along + Math.abs(d.x) / tanH, along + Math.abs(d.dot(up)) / tanV);
    }
    dist *= 1.06;
    const lift = up.multiplyScalar(-(aspect < 1 ? 0.07 : 0.1) * 2 * dist * tanV);
    return { pos: centre.clone().add(dir.multiplyScalar(dist)).add(lift), look: centre.clone().add(lift), fov };
  }, [hall, mode, seatKey, aspect]);

  useEffect(() => {
    const fromLook = prevMode.current === "overview" && settled.current && controls ? controls.target.clone() : look.current.clone();
    prevMode.current = mode;
    anim.current = {
      from: { pos: camera.position.clone(), look: fromLook, fov: camera.fov },
      to: target,
      t: 0,
      dur: mode === "intro" ? 2.6 : mode === "overview" ? 2.0 : mode === "pov" ? 2.0 : 1.1,
    };
    settled.current = null;
  }, [target, camera, controls, mode]);

  useFrame((state, dt) => {
    const a = anim.current;
    if (a) {
      a.t = Math.min(1, a.t + Math.min(dt, 0.12) / a.dur);
      const e = mode === "leaving" ? a.t ** 3 : a.t < 0.5 ? 4 * a.t ** 3 : 1 - (-2 * a.t + 2) ** 3 / 2;
      camera.position.lerpVectors(a.from.pos, a.to.pos, e);
      if (mode === "pov") camera.position.y += Math.sin(Math.PI * e) * 1.2;
      look.current.lerpVectors(a.from.look, a.to.look, e);
      camera.fov = a.from.fov + (a.to.fov - a.from.fov) * e;
      camera.updateProjectionMatrix();
      camera.lookAt(look.current);
      if (a.t >= 1) {
        anim.current = null;
        settled.current = a.to;
        if (mode === "overview" && controls) {
          controls.target.copy(a.to.look);
          controls.update();
        }
        arriveCb.current();
      }
      return;
    }
    if (mode === "pov" && settled.current) {
      const v = settled.current;
      look.current.lerp(new THREE.Vector3(v.look.x + state.pointer.x * 3, v.look.y + state.pointer.y * 1.4, v.look.z), 0.05);
      camera.lookAt(look.current);
    }
  });

  return null;
}
