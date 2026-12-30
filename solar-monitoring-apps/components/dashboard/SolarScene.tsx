"use client";

/* eslint-disable react-hooks/immutability -- three.js objects (camera, scene, canvas) are configured by mutation */

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import type { PanelState } from "@/lib/kpi/view";

export type SceneData = {
  state: PanelState;
  /** Charging power relative to the peak of the chosen range, 0 to 1. */
  output: number;
  /** AC load relative to the same peak, 0 to 1. */
  load: number;
  /** Hour of day in WIB; places the sun. */
  hour: number;
};

type SceneProps = SceneData & { animate: boolean };

const PANEL = { width: 4.6, height: 2.7, tilt: -0.62, y: 1.75 };
const COLUMNS = 10;
const ROWS = 6;

const FLOW_COLOR = { solar: "#5b8bff", ac: "#ff9d3c" };
const LED: Record<PanelState, string> = { producing: "#35d06f", idle: "#ffb020", fault: "#ff3b30", offline: "#6b7480" };

function sunHeight(hour: number) {
  return Math.sin(((hour - 6) / 12) * Math.PI);
}

/** Monocrystalline cells with clipped corners and busbars; `glow` keeps only the cell area for the emissive map. */
function cellTexture(glow: boolean) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = COLUMNS * size;
  canvas.height = ROWS * size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = glow ? "#000" : "#c9d3e2";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLUMNS; col++) {
      const x = col * size + 3;
      const y = row * size + 3;
      const s = size - 6;
      const cut = 16;
      ctx.beginPath();
      ctx.moveTo(x + cut, y);
      ctx.lineTo(x + s - cut, y);
      ctx.lineTo(x + s, y + cut);
      ctx.lineTo(x + s, y + s - cut);
      ctx.lineTo(x + s - cut, y + s);
      ctx.lineTo(x + cut, y + s);
      ctx.lineTo(x, y + s - cut);
      ctx.lineTo(x, y + cut);
      ctx.closePath();
      if (glow) {
        ctx.fillStyle = "#fff";
      } else {
        const shade = ctx.createLinearGradient(x, y, x + s, y + s);
        // Slight tone differences between cells, like a real module.
        const tone = ((col * 7 + row * 13) % 5) * 2;
        shade.addColorStop(0, `rgb(${14 + tone} ${36 + tone} ${98 + tone * 2})`);
        shade.addColorStop(1, `rgb(${6 + tone} ${17 + tone} ${54 + tone * 2})`);
        ctx.fillStyle = shade;
      }
      ctx.fill();

      ctx.fillStyle = glow ? "#000" : "rgba(206, 217, 235, 0.75)";
      for (const at of [0.25, 0.5, 0.75]) ctx.fillRect(x + s * at - 1, y, 2, s);
      if (!glow) {
        ctx.fillStyle = "rgba(190, 205, 235, 0.12)";
        for (let line = 8; line < s; line += 8) ctx.fillRect(x, y + line, s, 1);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.25, "rgba(255,255,255,0.55)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function useDisposable<T extends { dispose: () => void }>(create: () => T): T {
  const [value] = useState(create);
  useEffect(() => () => value.dispose(), [value]);
  return value;
}

/** Soft studio reflections, so glass and aluminium read as such. */
function Reflections({ strength }: { strength: number }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const generator = new THREE.PMREMGenerator(gl);
    const target = generator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = target.texture;
    return () => {
      scene.environment = null;
      target.dispose();
      generator.dispose();
    };
  }, [gl, scene]);
  useEffect(() => {
    scene.environmentIntensity = strength;
  }, [scene, strength]);
  return null;
}

/** Drag sideways to look around. Zoom stays off and vertical swipes keep scrolling the page. */
function Controls() {
  const { camera, gl, invalidate } = useThree();
  const controls = useRef<OrbitControls | null>(null);
  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableZoom = false;
    orbit.enablePan = false;
    orbit.enableDamping = true;
    orbit.minAzimuthAngle = -0.75;
    orbit.maxAzimuthAngle = 1.1;
    orbit.minPolarAngle = 1.05;
    orbit.maxPolarAngle = 1.5;
    orbit.target.set(0, 1.35, 0);
    orbit.update();
    orbit.addEventListener("change", () => invalidate());
    gl.domElement.style.touchAction = "pan-y";
    controls.current = orbit;
    return () => orbit.dispose();
  }, [camera, gl, invalidate]);
  useFrame(() => void controls.current?.update());
  return null;
}

/** Keeps the whole installation in view on narrow and wide stages. */
function Framing() {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const aspect = size.width / size.height;
    const horizontal = 2 * Math.atan(3.75 / 10.4);
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(horizontal / 2) / aspect));
    camera.fov = THREE.MathUtils.clamp(fov, 34, 62);
    // Room for the readings at the top of the stage.
    camera.setViewOffset(size.width, size.height, 0, -size.height * 0.13, size.width, size.height);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate]);
  return null;
}

function Sun({ hour, output, animate }: { hour: number; output: number; animate: boolean }) {
  const texture = useDisposable(glowTexture);
  const halo = useRef<THREE.Sprite>(null);
  const height = sunHeight(hour);
  const x = -Math.cos(((hour - 6) / 12) * Math.PI) * 3.4;

  useFrame(({ clock }) => {
    if (!animate || !halo.current) return;
    halo.current.scale.setScalar(2.4 + output * 1.6 + Math.sin(clock.elapsedTime * 1.2) * 0.12);
  });

  if (height <= 0) return null;
  const color = height < 0.3 ? "#ffb45e" : "#ffd873";
  return (
    <group position={[x, 1.5 + height * 2.5, -4]}>
      <mesh>
        <sphereGeometry args={[0.34, 32, 32]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <sprite ref={halo} scale={2.4 + output * 1.6}>
        <spriteMaterial map={texture} color={color} transparent opacity={0.35 + output * 0.5} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

function Panel({ state, output, animate }: { state: PanelState; output: number; animate: boolean }) {
  const cells = useDisposable(() => cellTexture(false));
  const glow = useDisposable(() => cellTexture(true));
  const glass = useRef<THREE.MeshPhysicalMaterial>(null);
  const frame = useRef<THREE.MeshStandardMaterial>(null);

  const level = state === "producing" ? 0.03 + output * 0.2 : 0;
  useFrame(({ clock }) => {
    if (!animate) return;
    const t = clock.elapsedTime;
    if (glass.current) glass.current.emissiveIntensity = level * (0.88 + 0.12 * Math.sin(t * 2));
    if (frame.current) frame.current.emissiveIntensity = state === "fault" ? 0.6 + 0.6 * Math.sin(t * 5) : 0;
  });

  const { width, height, tilt, y } = PANEL;
  const bar = 0.09;
  const edges: Array<[[number, number, number], [number, number, number]]> = [
    [[0, height / 2, 0], [width + bar, bar, 0.16]],
    [[0, -height / 2, 0], [width + bar, bar, 0.16]],
    [[-width / 2, 0, 0], [bar, height, 0.16]],
    [[width / 2, 0, 0], [bar, height, 0.16]],
  ];

  return (
    <group>
      <group position={[0, y, 0]} rotation={[tilt, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[width, height, 0.07]} />
          <meshStandardMaterial color="#dfe4ea" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0, 0.045]} receiveShadow>
          <planeGeometry args={[width, height]} />
          <meshPhysicalMaterial
            ref={glass}
            map={cells}
            emissiveMap={glow}
            emissive="#3f7bff"
            emissiveIntensity={level}
            roughness={0.32}
            metalness={0.15}
            clearcoat={1}
            clearcoatRoughness={0.06}
            envMapIntensity={0.55}
          />
        </mesh>
        {edges.map(([position, size], i) => (
          <mesh key={i} position={position} castShadow>
            <boxGeometry args={size} />
            <meshStandardMaterial
              ref={i === 0 ? frame : undefined}
              color={state === "fault" ? "#e2594f" : "#c7ced8"}
              emissive="#ff2d20"
              emissiveIntensity={0}
              metalness={0.85}
              roughness={0.3}
            />
          </mesh>
        ))}
      </group>
      {/* Two post pairs; the rear ones reach the raised edge. */}
      {[-1.5, 1.5].map((x) => (
        <group key={x}>
          <Post from={[x, 0, 0.75]} to={[x, 1.14, 0.75]} />
          <Post from={[x, 0, -0.7]} to={[x, 2.15, -0.7]} />
          <Post from={[x, 0.3, 0.75]} to={[x, 1.7, -0.7]} />
        </group>
      ))}
      <Post from={[-1.5, 1.0, -0.7]} to={[1.5, 1.0, -0.7]} />
    </group>
  );
}

function Post({ from, to }: { from: [number, number, number]; to: [number, number, number] }) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const direction = b.clone().sub(a);
    return {
      position: a.clone().add(b).multiplyScalar(0.5),
      length: direction.length(),
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()),
    };
  }, [from, to]);
  return (
    <mesh position={position} quaternion={quaternion} castShadow>
      <cylinderGeometry args={[0.045, 0.045, length, 12]} />
      <meshStandardMaterial color="#9aa4b1" metalness={0.8} roughness={0.35} />
    </mesh>
  );
}

function Led({ color, position }: { color: string; position: [number, number, number] }) {
  return (
    <mesh position={position}>
      <sphereGeometry args={[0.035, 12, 12]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}

/** Two 12 V blocks in series: the 24 V bank the controller is set up for. */
function Battery({ state }: { state: PanelState }) {
  return (
    <group position={[-0.62, 0, 1.75]}>
      {[-0.29, 0.29].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 0.2, 0]} castShadow>
            <boxGeometry args={[0.52, 0.4, 0.36]} />
            <meshStandardMaterial color="#2b323d" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.42, 0]} castShadow>
            <boxGeometry args={[0.52, 0.05, 0.36]} />
            <meshStandardMaterial color="#b23fc4" roughness={0.5} />
          </mesh>
          {[-0.15, 0.15].map((terminal) => (
            <mesh key={terminal} position={[terminal, 0.47, 0.06]}>
              <cylinderGeometry args={[0.03, 0.03, 0.07, 12]} />
              <meshStandardMaterial color="#d8dde4" metalness={0.9} roughness={0.25} />
            </mesh>
          ))}
        </group>
      ))}
      <Led color={LED[state]} position={[-0.46, 0.28, 0.19]} />
    </group>
  );
}

function Inverter({ on }: { on: boolean }) {
  return (
    <group position={[1.15, 0, 1.75]}>
      <mesh position={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[0.62, 0.6, 0.3]} />
        <meshStandardMaterial color="#eef1f5" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.4, 0.153]}>
        <planeGeometry args={[0.34, 0.16]} />
        <meshBasicMaterial color={on ? "#ffb25c" : "#39424f"} toneMapped={false} />
      </mesh>
      <Led color={on ? "#35d06f" : "#6b7480"} position={[-0.2, 0.18, 0.16]} />
    </group>
  );
}

function Lamp({ load }: { load: number }) {
  const texture = useDisposable(glowTexture);
  const on = load > 0;
  return (
    <group position={[2.55, 0, 1.45]}>
      <Post from={LAMP_FOOT} to={LAMP_TOP} />
      <mesh position={[0, 1.2, 0]}>
        <sphereGeometry args={[0.15, 24, 24]} />
        <meshStandardMaterial color="#fff4df" emissive="#ffab45" emissiveIntensity={on ? 0.8 + load * 1.6 : 0} roughness={0.4} />
      </mesh>
      {on ? (
        <sprite position={[0, 1.2, 0]} scale={0.8 + load * 0.9}>
          <spriteMaterial map={texture} color="#ffb45e" transparent opacity={0.6} depthWrite={false} toneMapped={false} />
        </sprite>
      ) : null}
    </group>
  );
}

const LAMP_FOOT: [number, number, number] = [0, 0, 0];
const LAMP_TOP: [number, number, number] = [0, 1.1, 0];

const CABLES = {
  solar: [[-1.5, 1.05, 0.79], [-1.52, 0.4, 0.84], [-1.5, 0.05, 1.05], [-1.42, 0.05, 1.55], [-1.2, 0.18, 1.75], [-0.98, 0.3, 1.75]],
  battery: [[-0.04, 0.2, 1.75], [0.18, 0.06, 1.85], [0.5, 0.05, 1.9], [0.7, 0.12, 1.8], [0.88, 0.2, 1.75]],
  lamp: [[1.44, 0.2, 1.75], [1.7, 0.05, 1.85], [2.2, 0.05, 1.75], [2.5, 0.06, 1.52], [2.55, 0.4, 1.5], [2.55, 1.05, 1.5]],
} satisfies Record<string, Array<[number, number, number]>>;

/** A cable with pulses; more power means faster pulses, none means a dead cable. */
function Cable({ route, color, flow, animate }: { route: keyof typeof CABLES; color: string; flow: number; animate: boolean }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(CABLES[route].map((p) => new THREE.Vector3(...p))), [route]);
  const pulses = useRef<THREE.Group>(null);
  const travelled = useRef(0);
  const count = 4;

  useFrame((_, delta) => {
    if (!pulses.current) return;
    if (animate) travelled.current += Math.min(delta, 0.1) * (0.12 + flow * 0.45);
    pulses.current.children.forEach((pulse, i) => {
      curve.getPointAt((travelled.current + i / count) % 1, pulse.position);
    });
  });

  return (
    <group>
      <mesh castShadow>
        <tubeGeometry args={[curve, 48, 0.026, 8]} />
        <meshStandardMaterial color="#39424f" roughness={0.6} />
      </mesh>
      <group ref={pulses} visible={flow > 0}>
        {Array.from({ length: count }, (_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.055, 16, 16]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Installation({ state, output, load, hour, animate }: SceneProps) {
  const height = Math.max(0, sunHeight(hour));
  const day = Math.min(1, height * 2.2);
  const live = state !== "offline";
  const charging = live ? output : 0;
  const drawing = live ? load : 0;

  return (
    <>
      <Framing />
      <Controls />
      <Reflections strength={0.22 + day * 0.5} />
      <hemisphereLight args={["#dcebff", "#8d97a5", 0.35 + day * 0.7]} />
      <directionalLight
        castShadow
        color={height > 0 && height < 0.3 ? "#ffc58a" : day > 0 ? "#fff4e0" : "#9db7ff"}
        intensity={0.5 + day * 2.4}
        position={[day > 0 ? -Math.cos(((hour - 6) / 12) * Math.PI) * 6 : -4, 3.5 + height * 5, 5]}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
      <Sun hour={hour} output={charging} animate={animate} />
      <Panel state={state} output={charging} animate={animate} />
      <Battery state={state} />
      <Inverter on={drawing > 0} />
      <Lamp load={drawing} />
      <Cable route="solar" color={FLOW_COLOR.solar} flow={charging} animate={animate} />
      <Cable route="battery" color={FLOW_COLOR.ac} flow={drawing} animate={animate} />
      <Cable route="lamp" color={FLOW_COLOR.ac} flow={drawing} animate={animate} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <shadowMaterial transparent opacity={0.16 + day * 0.12} />
      </mesh>
    </>
  );
}

/** `paused` stops rendering while the stage is off screen. */
export default function SolarScene({ paused, ...data }: SceneProps & { paused: boolean }) {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      frameloop={paused ? "never" : data.animate ? "always" : "demand"}
      camera={{ position: [2.9, 3.5, 9.6], fov: 38, near: 0.1, far: 60 }}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
    >
      <Installation {...data} />
    </Canvas>
  );
}
