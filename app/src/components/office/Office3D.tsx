"use client";

import { OrbitControls, useAnimations, useCursor, useGLTF, useTexture } from "@react-three/drei";
import { Canvas, createPortal, useFrame, useThree } from "@react-three/fiber";
import { Lock, Maximize2, Minimize2, Minus, MousePointerClick, Plus, RotateCcw, X } from "lucide-react";
import { Suspense, useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from "react";
import { Box3, MeshStandardMaterial, Vector3, type Mesh } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { isAgentLocked, type DemoPlan } from "@/lib/office/demo-auth";
import type { Agent, AgentId, AgentStatus, LogEntry } from "@/lib/office/types";
import { actorMeta } from "./icons";
import { useIsDark } from "./ThemeToggle";

type Controls = ComponentRef<typeof OrbitControls>;
type Vec3 = [number, number, number];

const statusInfo: Record<AgentStatus, { label: string; color: string }> = {
  working: { label: "Bekerja", color: "#3b82f6" },
  online: { label: "Online", color: "#10b981" },
  done: { label: "Selesai", color: "#10b981" },
  idle: { label: "Menunggu", color: "#94a3b8" },
  needs_approval: { label: "Perlu persetujuan", color: "#f59e0b" },
};

/**
 * Denah kantor (dilihat dari depan): baris belakang Desainer | Lobi | Editor Video, lalu lorong,
 * lalu baris depan Agen CS | Kualifikasi | Manajer (ruang sudut).
 */
const ROOMS: Record<
  AgentId,
  {
    center: [number, number];
    size: [number, number];
    rug: [string, string];
    /** Posisi tengah meja, relatif terhadap tengah ruangan. */
    agentAt: Vec3;
    /** Arah hadap agen (radian, 0 = menghadap kamera). Baris depan menyamping ke arah pintu & kursi tamu. */
    facing: number;
    scale?: number;
  }
> = {
  desainer: { center: [-5.75, -3], size: [4.5, 4], rug: ["#d8cdf0", "#4c3d73"], agentAt: [-0.4, 0, 0.2], facing: 0 },
  video: { center: [5.75, -3], size: [4.5, 4], rug: ["#8b95a5", "#1f2937"], agentAt: [0.4, 0, 0.2], facing: 0 },
  cs: { center: [-5.5, 2.9], size: [5, 4.2], rug: ["#a9d6e5", "#0c4a6e"], agentAt: [-0.6, 0, 0.2], facing: Math.PI / 2 },
  kualifikasi: {
    center: [-0.5, 2.9],
    size: [5, 4.2],
    rug: ["#ecd9a0", "#78350f"],
    agentAt: [0.2, 0, 0.4],
    facing: Math.PI / 2,
  },
  manajer: {
    center: [5, 2.9],
    size: [6, 4.2],
    rug: ["#2f6b5a", "#0e2f2b"],
    agentAt: [0.2, 0, 0.2],
    facing: -Math.PI / 2,
    scale: 1.15,
  },
};


const MIN_DISTANCE = 10;
const MAX_DISTANCE = 36;
const BASE_CAM: Vec3 = [0, 10.3, 12.6];

/** Hitung posisi kamera ideal agar lebar kantor (±10 unit) selalu muat di kanvas berapapun rasionya. */
function fitCameraPosition(aspect: number, fovDeg = 38): Vec3 {
  const baseDist = Math.hypot(BASE_CAM[0], BASE_CAM[1], BASE_CAM[2]);
  const halfTan = Math.tan(((fovDeg / 2) * Math.PI) / 180);
  const neededDist = 10.2 / (halfTan * Math.max(0.6, aspect));
  const scale = Math.min(MAX_DISTANCE, Math.max(baseDist, neededDist)) / baseDist;
  return [BASE_CAM[0] * scale, BASE_CAM[1] * scale, BASE_CAM[2] * scale];
}

/** Tema "kantor agen properti modern": lantai kayu oak, dinding krem, sekat hijau Griyamatiq, aksen oranye. */
type Palette = {
  wall: string;
  accent: string;
  frame: string;
  floor: string;
  runner: string;
  base: string;
  desk: string;
  leg: string;
  window: string;
  wood: string;
  lockedFloor: string;
};

const LIGHT: Palette = {
  wall: "#efe7da",
  accent: "#2f5d50",
  frame: "#154842",
  floor: "#c49a6c",
  runner: "#1b6a5c",
  base: "#cbd5e1",
  desk: "#ecd3ad",
  leg: "#3f3f46",
  window: "#bae6fd",
  wood: "#7c4a2d",
  lockedFloor: "#d6d3d1",
};

const DARK: Palette = {
  wall: "#3a3631",
  accent: "#1a3a33",
  frame: "#0e2f2b",
  floor: "#5b4330",
  runner: "#154842",
  base: "#0f172a",
  desk: "#8a6a48",
  leg: "#27272a",
  window: "#1e3a5f",
  wood: "#4a2c1a",
  lockedFloor: "#292524",
};

function Box({
  args,
  position,
  color,
  rotation,
  glow = 0,
}: {
  args: Vec3;
  position: Vec3;
  color: string;
  rotation?: Vec3;
  glow?: number;
}) {
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <boxGeometry args={args} />
      <meshStandardMaterial color={color} emissive={glow ? color : "#000000"} emissiveIntensity={glow || 1} />
    </mesh>
  );
}

function Cyl({
  args,
  position,
  color,
  rotation,
}: {
  args: [number, number, number, number];
  position: Vec3;
  color: string;
  rotation?: Vec3;
}) {
  return (
    <mesh position={position} rotation={rotation} castShadow>
      <cylinderGeometry args={args} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

function Ball({ r, position, color, glow = 0 }: { r: number; position: Vec3; color: string; glow?: number }) {
  return (
    <mesh position={position} castShadow>
      <sphereGeometry args={[r, 20, 16]} />
      <meshStandardMaterial color={color} emissive={glow ? color : "#000000"} emissiveIntensity={glow || 1} />
    </mesh>
  );
}

/** Bentuk datar (lingkaran/segitiga) yang ditempel di permukaan menghadap kamera. */
function Disc({ r, position, color, sides = 32, rotation }: { r: number; position: Vec3; color: string; sides?: number; rotation?: Vec3 }) {
  return (
    <mesh position={position} rotation={rotation}>
      <circleGeometry args={[r, sides]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

/** Skala model Kenney (1 unit ≈ 0,4 m) ke satuan adegan. */
const S = 2.4;
const DESK_TOP = 0.38 * S;
/** Posisi kursi/agen relatif terhadap meja; agen menghadap +z (ke kamera) dengan meja di depannya. */
const SEAT_Z = -1.0;
/** Animasi "sit" Kenney duduk di lantai; karakter diangkat setinggi dudukan kursi. */
const SEAT_Y = 0.45;

const FURNITURE = [
  "desk",
  "deskCorner",
  "chairDesk",
  "chairCushion",
  "computerScreen",
  "computerKeyboard",
  "computerMouse",
  "laptop",
  "bookcaseClosedWide",
  "books",
  "pottedPlant",
  "plantSmall2",
  "loungeSofa",
  "loungeChair",
  "tableCoffee",
  "rugRectangle",
  "lampRoundFloor",
  "speaker",
  "coatRackStanding",
  "trashcan",
  "sideTableDrawers",
] as const;
type FurnitureName = (typeof FURNITURE)[number];

/** Rotasi dasar agar tiap model "menghadap" +z sebelum diputar `rotationY`. */
const FACING: Partial<Record<FurnitureName, number>> = {};

const furnitureUrl = (name: FurnitureName) => `/models/furniture/${name}.glb`;

const CHARACTER_FILE: Record<AgentId | "resepsionis", string> = {
  desainer: "female-c",
  video: "male-f",
  cs: "female-e",
  kualifikasi: "male-a",
  manajer: "male-d",
  resepsionis: "female-d",
};
const characterUrl =(file: string) => `/models/characters/character-${file}.glb`;

for (const name of FURNITURE) useGLTF.preload(furnitureUrl(name));
for (const file of Object.values(CHARACTER_FILE)) useGLTF.preload(characterUrl(file));

const LOCKED_MATERIAL = new MeshStandardMaterial({ color: "#9ca3af" });

/** Model perabot Kenney: diratakan ke lantai dan dipusatkan, kain (material "carpet") bisa diwarnai ulang. */
function Model({
  name,
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  fabric,
}: {
  name: FurnitureName;
  position?: Vec3;
  rotationY?: number;
  scale?: number;
  fabric?: string;
}) {
  const { scene } = useGLTF(furnitureUrl(name));
  const { object, offset } = useMemo(() => {
    const object = scene.clone(true);
    object.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const material = mesh.material as MeshStandardMaterial;
      if (fabric && !Array.isArray(material) && material.name.startsWith("carpet") && material.name !== "carpetWhite") {
        const tinted = material.clone();
        tinted.color.set(fabric);
        if (material.name === "carpetDarker") tinted.color.multiplyScalar(0.75);
        mesh.material = tinted;
      }
    });
    const box = new Box3().setFromObject(object);
    const center = box.getCenter(new Vector3());
    return { object, offset: [-center.x, -box.min.y, -center.z] as Vec3 };
  }, [scene, fabric]);

  return (
    <group position={position} rotation={[0, rotationY + (FACING[name] ?? 0), 0]} scale={S * scale}>
      <primitive object={object} position={offset} />
    </group>
  );
}

function Plant({ position, size = 1 }: { position: Vec3; size?: number }) {
  return <Model name="pottedPlant" position={position} scale={size * 1.15} />;
}

function StatusLamp({ color, pulse, y }: { color: string; pulse: boolean; y: number }) {
  const material = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (material.current) {
      material.current.emissiveIntensity = pulse ? 0.9 + 0.7 * Math.sin(clock.elapsedTime * 4) : 0.9;
    }
  });
  return (
    <mesh position={[0, y, 0]}>
      <sphereGeometry args={[0.13, 24, 24]} />
      <meshStandardMaterial ref={material} color={color} emissive={color} emissiveIntensity={0.9} />
    </mesh>
  );
}

type Accessory = "headphones" | "headset";

/** Aksesori peran yang ditempel di tulang kepala karakter (satuan model, titik nol = pangkal leher). */
function AccessoryModel({ kind, locked }: { kind: Accessory; locked: boolean }) {
  const c = (color: string) => (locked ? "#6b7280" : color);
  if (kind === "headphones") {
    return (
      <group position={[0, 0.19, 0]}>
        <mesh>
          <torusGeometry args={[0.255, 0.025, 8, 24, Math.PI]} />
          <meshStandardMaterial color={c("#ef4444")} />
        </mesh>
        {[-1, 1].map((side) => (
          <Cyl
            key={side}
            args={[0.08, 0.08, 0.07, 16]}
            position={[0.25 * side, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            color={c("#111827")}
          />
        ))}
      </group>
    );
  }
  return (
    <group position={[0, 0.19, 0]}>
      <mesh>
        <torusGeometry args={[0.245, 0.012, 8, 24, Math.PI]} />
        <meshStandardMaterial color={c("#111827")} />
      </mesh>
      <Cyl args={[0.065, 0.065, 0.05, 16]} position={[0.24, 0, 0]} rotation={[0, 0, Math.PI / 2]} color={c("#111827")} />
      <group position={[0.24, -0.04, 0.02]} rotation={[0.25, -0.6, 0]}>
        <Box args={[0.016, 0.016, 0.26]} position={[0, 0, 0.13]} color={c("#111827")} />
        <Ball r={0.03} position={[0, 0, 0.26]} color={c("#111827")} />
      </group>
    </group>
  );
}

/** Karakter Kenney beranimasi. Semua klip (idle, walk, sit, …) ikut di dalam file GLB. */
function Character({
  file,
  animation = "sit",
  locked = false,
  accessory,
  position = [0, 0, 0],
  rotationY = 0,
}: {
  file: string;
  animation?: string;
  locked?: boolean;
  accessory?: Accessory;
  position?: Vec3;
  rotationY?: number;
}) {
  const { scene, animations } = useGLTF(characterUrl(file));
  const object = useMemo(() => {
    const clone = cloneSkinned(scene);
    clone.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      if (locked) mesh.material = LOCKED_MATERIAL;
    });
    return clone;
  }, [scene, locked]);
  const { actions } = useAnimations(animations, object);
  const head = useMemo(() => object.getObjectByName("head"), [object]);

  useEffect(() => {
    const action = actions[animation];
    action?.reset().fadeIn(0.3).play();
    return () => {
      action?.fadeOut(0.3);
    };
  }, [actions, animation]);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={S}>
      <primitive object={object} />
      {head && accessory && createPortal(<AccessoryModel kind={accessory} locked={locked} />, head)}
    </group>
  );
}

const ACCESSORY: Partial<Record<AgentId, Accessory>> = { video: "headphones", cs: "headset" };

/** Barang di atas meja; koordinat relatif terhadap tengah meja, permukaan meja di y = 0. */
function DeskItems({ id }: { id: AgentId }) {
  // Layar diletakkan di sisi meja dan diarahkan ke agen agar wajah agen tidak tertutup dari kamera.
  const screen = (x: number) => (
    <Model name="computerScreen" position={[x, 0, 0.3]} rotationY={Math.PI + Math.atan2(x, 0.3 - SEAT_Z)} />
  );
  const keyboard = (x = 0) => <Model name="computerKeyboard" position={[x, 0, -0.3]} rotationY={Math.PI} />;
  switch (id) {
    case "desainer":
      return (
        <>
          {screen(-0.55)}
          {keyboard(-0.2)}
          <Box args={[0.5, 0.02, 0.36]} position={[0.5, 0.01, -0.1]} color="#1f2937" />
          <Cyl args={[0.012, 0.012, 0.25, 8]} position={[0.5, 0.04, 0.12]} rotation={[0, 0, Math.PI / 2]} color="#f8fafc" />
          <Model name="plantSmall2" position={[0.55, 0, 0.4]} scale={0.8} />
        </>
      );
    case "video":
      return (
        <>
          {screen(-0.55)}
          {screen(0.55)}
          {keyboard()}
          <group position={[0.72, 0, -0.3]} rotation={[0, -0.4, 0]}>
            <Box args={[0.3, 0.22, 0.03]} position={[0, 0.11, 0]} color="#111827" />
            <Box args={[0.3, 0.05, 0.035]} position={[0, 0.25, 0]} color="#f8fafc" />
            {[-0.09, 0.03].map((x) => (
              <Box key={x} args={[0.05, 0.05, 0.04]} position={[x, 0.25, 0]} color="#111827" />
            ))}
          </group>
        </>
      );
    case "cs":
      return (
        <>
          {screen(0.55)}
          {keyboard(0.15)}
          <group position={[-0.55, 0, -0.05]}>
            <Box args={[0.22, 0.06, 0.18]} position={[0, 0.03, 0]} color="#111827" />
            <mesh position={[0, 0.09, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <capsuleGeometry args={[0.03, 0.16, 6, 12]} />
              <meshStandardMaterial color="#111827" />
            </mesh>
          </group>
        </>
      );
    case "kualifikasi":
      return (
        <>
          {screen(0.55)}
          {keyboard(0.15)}
          <group position={[-0.5, 0.01, -0.1]} rotation={[0, 0.3, 0]}>
            <Box args={[0.25, 0.015, 0.34]} position={[0, 0, 0]} color="#92400e" />
            <Box args={[0.21, 0.017, 0.27]} position={[0, 0.002, 0.02]} color="#f8fafc" />
            <Box args={[0.08, 0.03, 0.03]} position={[0, 0.01, -0.16]} color="#94a3b8" />
          </group>
        </>
      );
    case "manajer":
      return (
        <>
          <Model name="laptop" position={[0, 0, -0.1]} rotationY={Math.PI} scale={1.2} />
          <group position={[0.65, 0, 0.25]}>
            <Box args={[0.14, 0.06, 0.14]} position={[0, 0.03, 0]} color="#1f2937" />
            <Cyl args={[0.025, 0.025, 0.12, 12]} position={[0, 0.12, 0]} color="#eab308" />
            <Cyl args={[0.09, 0.04, 0.14, 20]} position={[0, 0.25, 0]} color="#eab308" />
          </group>
          <Box args={[0.35, 0.07, 0.04]} position={[-0.6, 0.035, 0.45]} color="#ca8a04" />
        </>
      );
  }
}
/** Jendela di dinding luar; menghadap +z sebelum diputar `rotationY`. */
function WallWindow({
  position,
  rotationY = 0,
  w = 1.4,
  h = 1.1,
  palette,
}: {
  position: Vec3;
  rotationY?: number;
  w?: number;
  h?: number;
  palette: Palette;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Box args={[w + 0.1, h + 0.1, 0.03]} position={[0, 0, 0]} color={palette.leg} />
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color={palette.window} emissive={palette.window} emissiveIntensity={0.3} />
      </mesh>
      <Box args={[0.04, h, 0.02]} position={[0, 0, 0.03]} color={palette.leg} />
    </group>
  );
}

/** Sekat kaca sepanjang sumbu x di posisi `z`, dengan celah pintu [doorFrom, doorTo]. */
function GlassWall({
  z,
  from,
  to,
  door,
  frame,
}: {
  z: number;
  from: number;
  to: number;
  door?: [number, number];
  frame: string;
}) {
  const segments: [number, number][] = door ? [[from, door[0]], [door[1], to]] : [[from, to]];
  return (
    <group>
      {segments.map(([a, b]) => (
        <group key={a}>
          <mesh position={[(a + b) / 2, 1.15, z]}>
            <boxGeometry args={[b - a, 2.3, 0.04]} />
            <meshStandardMaterial color="#93c5fd" transparent opacity={0.18} depthWrite={false} />
          </mesh>
          <Box args={[b - a, 0.08, 0.08]} position={[(a + b) / 2, 0.04, z]} color={frame} />
          <Box args={[b - a, 0.06, 0.08]} position={[(a + b) / 2, 2.3, z]} color={frame} />
          {[a, b].map((x) => (
            <Box key={x} args={[0.06, 2.3, 0.08]} position={[x, 1.15, z]} color={frame} />
          ))}
        </group>
      ))}
    </group>
  );
}


/** Foto listing rumah berbingkai (langit, rumah, atap) untuk papan listing di lobi. */
function ListingPhoto({ position, house }: { position: Vec3; house: string }) {
  return (
    <group position={position}>
      <Box args={[0.5, 0.42, 0.02]} position={[0, 0, 0]} color="#fafaf9" />
      <mesh position={[0, 0, 0.012]}>
        <planeGeometry args={[0.44, 0.36]} />
        <meshStandardMaterial color="#bae6fd" />
      </mesh>
      <mesh position={[0, -0.14, 0.014]}>
        <planeGeometry args={[0.44, 0.08]} />
        <meshStandardMaterial color="#65a30d" />
      </mesh>
      <mesh position={[0, -0.05, 0.016]}>
        <planeGeometry args={[0.18, 0.14]} />
        <meshStandardMaterial color={house} />
      </mesh>
      <Disc r={0.14} sides={3} position={[0, 0.06, 0.017]} rotation={[0, 0, Math.PI / 2]} color="#9a3412" />
    </group>
  );
}

/** Maket rumah di atas meja pajang. */
function HouseModel({ position, body, roof }: { position: Vec3; body: string; roof: string }) {
  return (
    <group position={position}>
      <Box args={[0.24, 0.18, 0.24]} position={[0, 0.09, 0]} color={body} />
      <Cyl args={[0, 0.22, 0.14, 4]} position={[0, 0.25, 0]} rotation={[0, Math.PI / 4, 0]} color={roof} />
    </group>
  );
}

function BrandImage({ url, args, position }: { url: string; args: [number, number]; position: Vec3 }) {
  const texture = useTexture(url);
  return (
    <mesh position={position}>
      <planeGeometry args={args} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} />
    </mesh>
  );
}

/** Lobi resepsionis: logo Griyamatiq di dinding belakang, papan listing, maket rumah, kursi tunggu. */
function Lobby({ palette }: { palette: Palette }) {
  return (
    <group position={[0, 0, -3]}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[6.96, 0.04, 3.96]} />
        <meshStandardMaterial color={palette.floor} />
      </mesh>
      <Box args={[5.0, 1.3, 0.08]} position={[0, 1.95, -1.95]} color="#154842" />
      {[2.65, 2.85, 3.05, 3.25].flatMap((x) => [x, -x]).map((x) => (
        <Box key={x} args={[0.1, 2.6, 0.06]} position={[x, 1.3, -1.95]} color={palette.wood} />
      ))}
      <Box args={[4.8, 0.04, 0.08]} position={[0, 2.68, -1.88]} color="#fef3c7" glow={0.8} />
      <Suspense fallback={null}>
        <BrandImage url="/brand/griyamatiq-dark.png" args={[4.2, 0.96]} position={[0, 1.95, -1.905]} />
      </Suspense>

      <group position={[0, 0, -0.1]}>
        <Box args={[2.6, 1.0, 0.55]} position={[0, 0.5, 0]} color={palette.desk} />
        <Box args={[2.8, 0.06, 0.7]} position={[0, 1.03, 0]} color={palette.wood} />
        <Suspense fallback={null}>
          <BrandImage url="/brand/griyamatiq-icon.png" args={[0.45, 0.45]} position={[0, 0.55, 0.28]} />
        </Suspense>
        <Model name="chairDesk" position={[0, 0, -0.85]} fabric="#1b6a5c" />
        <Character file={CHARACTER_FILE.resepsionis} position={[0, SEAT_Y, -0.85]} />
      </group>

      <group position={[-3.4, 1.45, -0.3]} rotation={[0, Math.PI / 2, 0]}>
        <Box args={[2.0, 1.15, 0.04]} position={[0, 0, 0]} color={palette.wood} />
        {[-0.6, 0, 0.6].flatMap((x, i) =>
          [0.27, -0.27].map((y, j) => (
            <ListingPhoto
              key={`${x}${y}`}
              position={[x, y, 0.03]}
              house={["#fef3c7", "#fed7aa", "#e7e5e4", "#fde68a", "#f5f5f4", "#ffedd5"][i * 2 + j]}
            />
          )),
        )}
      </group>
      <mesh position={[-2.35, 0.045, -0.3]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1.8, 2.4]} />
        <meshStandardMaterial color={palette.runner} />
      </mesh>
      <Model name="loungeChair" position={[-2.6, 0, -1.05]} rotationY={Math.PI / 2} fabric="#e57a3e" />
      <Model name="loungeChair" position={[-2.6, 0, 0.45]} rotationY={Math.PI / 2} fabric="#e57a3e" />
      <Model name="lampRoundFloor" position={[-3.1, 0, 1.5]} />
      <group position={[-2.5, 0, -0.3]}>
        <Cyl args={[0.28, 0.28, 0.04, 24]} position={[0, 0.42, 0]} color={palette.wood} />
        <Cyl args={[0.04, 0.04, 0.4, 8]} position={[0, 0.2, 0]} color={palette.leg} />
      </group>

      <group position={[2.35, 0, 0.3]}>
        <Box args={[1.4, 0.75, 0.9]} position={[0, 0.375, 0]} color={palette.desk} />
        <Box args={[1.25, 0.04, 0.75]} position={[0, 0.77, 0]} color="#4d7c0f" />
        <HouseModel position={[-0.35, 0.79, -0.15]} body="#fef3c7" roof="#9a3412" />
        <HouseModel position={[0.05, 0.79, 0.15]} body="#ffffff" roof="#154842" />
        <HouseModel position={[0.4, 0.79, -0.12]} body="#fed7aa" roof="#7c2d12" />
      </group>
      <Plant position={[3.0, 0, -1.4]} size={0.6} />
      <Plant position={[3.05, 0, 1.55]} size={0.6} />
    </group>
  );
}

/** Perabot khas tiap ruangan, koordinat relatif terhadap tengah ruangan. */
function RoomProps({ id, palette }: { id: AgentId; palette: Palette }) {
  switch (id) {
    case "desainer":
      return (
        <>
          <group position={[-1.75, 0, 1.25]} rotation={[0, 0.5, 0]}>
            <Box args={[0.05, 1.7, 0.05]} position={[-0.3, 0.85, 0]} rotation={[0, 0, -0.1]} color={palette.wood} />
            <Box args={[0.05, 1.7, 0.05]} position={[0.3, 0.85, 0]} rotation={[0, 0, 0.1]} color={palette.wood} />
            <Box args={[0.05, 1.6, 0.05]} position={[0, 0.78, -0.2]} rotation={[0.25, 0, 0]} color={palette.wood} />
            <Box args={[0.8, 0.04, 0.12]} position={[0, 0.92, 0.05]} color={palette.wood} />
            <Box args={[0.8, 0.62, 0.04]} position={[0, 1.25, 0.06]} color="#fafafa" />
            <Box args={[0.22, 0.2, 0.01]} position={[0, 1.15, 0.085]} color="#258571" />
            <Disc r={0.17} sides={3} position={[0, 1.32, 0.086]} rotation={[0, 0, Math.PI / 2]} color="#e57a3e" />
            <Disc r={0.06} position={[0.27, 1.43, 0.086]} color="#f59e0b" />
          </group>
          {["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#8b5cf6", "#ec4899"].map((color, i) => (
            <Box key={color} args={[0.28, 0.28, 0.03]} position={[-1.8 + i * 0.34, 1.7, -1.97]} color={color} />
          ))}
          <Cyl args={[0.12, 0.12, 0.2, 16]} position={[-1.95, 0.1, 0.3]} color="#3b82f6" />
          <Cyl args={[0.12, 0.12, 0.2, 16]} position={[-1.9, 0.1, -0.05]} color="#ef4444" />
          <Plant position={[-1.85, 0, -1.55]} size={0.7} />
          <WallWindow position={[0.95, 1.65, -1.98]} palette={palette} />
          <WallWindow position={[-2.16, 1.6, 0.4]} rotationY={Math.PI / 2} palette={palette} />
        </>
      );
    case "video":
      return (
        <>
          <group position={[0.4, 1.55, -1.94]}>
            <Box args={[1.7, 0.95, 0.06]} position={[0, 0, 0]} color="#0f172a" />
            <mesh position={[0, 0, 0.035]}>
              <planeGeometry args={[1.55, 0.82]} />
              <meshStandardMaterial color="#1d4ed8" emissive="#1d4ed8" emissiveIntensity={0.5} />
            </mesh>
            <mesh position={[0.03, 0, 0.04]}>
              <circleGeometry args={[0.18, 3]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
          </group>
          <group position={[1.75, 0, 1.2]} rotation={[0, -2.55, 0]}>
            {[0, 2.09, 4.19].map((phi) => (
              <Box
                key={phi}
                args={[0.03, 1.15, 0.03]}
                position={[0.15 * Math.sin(phi), 0.55, 0.15 * Math.cos(phi)]}
                rotation={[-0.13 * Math.cos(phi), 0, 0.13 * Math.sin(phi)]}
                color="#1f2937"
              />
            ))}
            <Box args={[0.36, 0.24, 0.22]} position={[0, 1.2, 0]} color="#111827" />
            <Cyl args={[0.07, 0.08, 0.18, 16]} position={[0, 1.22, 0.18]} rotation={[Math.PI / 2, 0, 0]} color="#334155" />
            <Ball r={0.025} position={[0.12, 1.35, 0.05]} color="#ef4444" glow={1.2} />
          </group>
          <group position={[-1.6, 0, -1.3]} rotation={[0, 1.33, 0]}>
            <Cyl args={[0.025, 0.025, 1.6, 8]} position={[0, 0.8, 0]} color="#1f2937" />
            <Box args={[0.55, 0.42, 0.15]} position={[0, 1.7, 0]} color="#f8fafc" glow={0.6} />
          </group>
        </>
      );
    case "cs":
      return (
        <>
          {[-1, 1].map((side) => (
            <Model key={side} name="chairCushion" position={[0.6, 0, 0.2 + 0.45 * side]} rotationY={-Math.PI / 2} fabric="#258571" />
          ))}
          <group position={[-1.95, 0, 1.45]}>
            <Box args={[0.7, 0.06, 0.2]} position={[0, 0.03, 0]} color="#475569" />
            <Box args={[0.62, 1.6, 0.03]} position={[0, 0.88, 0]} color="#0ea5e9" />
            <Disc r={0.2} position={[0, 1.25, 0.02]} color="#ffffff" />
            <Disc r={0.08} sides={3} position={[-0.12, 1.07, 0.02]} rotation={[0, 0, -Math.PI / 2]} color="#ffffff" />
            {[-0.08, 0, 0.08].map((x) => (
              <Disc key={x} r={0.025} position={[x, 1.25, 0.025]} color="#0ea5e9" />
            ))}
          </group>
          <group position={[-2.0, 0, -1.6]}>
            <Box args={[0.4, 0.95, 0.4]} position={[0, 0.475, 0]} color="#f1f5f9" />
            <mesh position={[0, 1.15, 0]}>
              <cylinderGeometry args={[0.16, 0.16, 0.4, 16]} />
              <meshStandardMaterial color="#7dd3fc" transparent opacity={0.8} />
            </mesh>
          </group>
          <Plant position={[2.0, 0, 1.5]} size={0.6} />
          <WallWindow position={[-2.42, 1.6, 0]} rotationY={Math.PI / 2} palette={palette} />
        </>
      );
    case "kualifikasi":
      return (
        <>
          <Model name="chairCushion" position={[1.4, 0, 0.4]} rotationY={-Math.PI / 2} fabric="#d97706" />
          <Model name="trashcan" position={[-1.9, 0, 1.4]} scale={0.6} />
          <group position={[-0.55, 0, -1.8]}>
            {[-1, 1].map((side) => (
              <Box key={side} args={[0.05, 1.6, 0.05]} position={[0.95 * side, 0.8, 0]} color="#64748b" />
            ))}
            <Box args={[2.0, 1.0, 0.05]} position={[0, 1.35, 0]} color="#f8fafc" />
            {[
              [0.36, "#dc2626"],
              [0.27, "#ffffff"],
              [0.18, "#dc2626"],
              [0.09, "#ffffff"],
              [0.04, "#dc2626"],
            ].map(([r, color], i) => (
              <Disc key={i} r={r as number} position={[-0.5, 1.35, 0.03 + i * 0.004]} color={color as string} />
            ))}
            <Cyl args={[0.012, 0.012, 0.25, 6]} position={[-0.47, 1.38, 0.16]} rotation={[Math.PI / 2, 0, 0]} color="#1f2937" />
            {[
              [0.25, 0.25, "#3b82f6"],
              [0.5, 0.45, "#f59e0b"],
              [0.75, 0.65, "#ef4444"],
            ].map(([x, h, color]) => (
              <Box
                key={x as number}
                args={[0.16, h as number, 0.02]}
                position={[x as number, 0.95 + (h as number) / 2, 0.035]}
                color={color as string}
              />
            ))}
          </group>
          <group position={[-2.1, 0, -1.7]}>
            <Box args={[0.6, 1.3, 0.55]} position={[0, 0.65, 0]} color="#94a3b8" />
            {[0.25, 0.65, 1.05].map((y) => (
              <group key={y}>
                <Box args={[0.52, 0.36, 0.02]} position={[0, y, 0.28]} color="#cbd5e1" />
                <Box args={[0.16, 0.03, 0.03]} position={[0, y + 0.1, 0.3]} color="#475569" />
              </group>
            ))}
          </group>
          <Plant position={[2.0, 0, 1.5]} size={0.6} />
        </>
      );
    case "manajer":
      return (
        <>

          {[-1, 1].map((side) => (
            <Model key={side} name="chairCushion" position={[-1.05, 0, 0.2 + 0.5 * side]} rotationY={Math.PI / 2} fabric="#7c2d12" />
          ))}
          <group position={[2.72, 0, -0.8]} rotation={[0, -Math.PI / 2, 0]}>
            <Box args={[1.3, 2.0, 0.06]} position={[0, 1.0, -0.15]} color={palette.wood} />
            {[-1, 1].map((side) => (
              <Box key={side} args={[0.06, 2.0, 0.36]} position={[0.62 * side, 1.0, 0]} color={palette.wood} />
            ))}
            {[0.05, 0.55, 1.05, 1.55, 1.97].map((y) => (
              <Box key={y} args={[1.2, 0.05, 0.34]} position={[0, y, 0]} color={palette.wood} />
            ))}
            {[0.08, 0.58, 1.08, 1.58].map((y, row) =>
              ["#b91c1c", "#1d4ed8", "#15803d", "#ca8a04", "#7c3aed", "#0f766e"].map((color, i) => {
                const h = 0.3 + ((i + row) % 3) * 0.05;
                return (
                  <Box key={`${row}-${color}`} args={[0.12, h, 0.26]} position={[-0.45 + i * 0.17, y + h / 2, 0]} color={color} />
                );
              }),
            )}
          </group>
          <WallWindow position={[2.92, 1.6, 1.0]} rotationY={-Math.PI / 2} w={1.6} palette={palette} />
          <Plant position={[-2.45, 0, 1.6]} size={0.8} />
          <Model name="coatRackStanding" position={[-1.25, 0, -1.75]} />
          <Model name="lampRoundFloor" position={[1.6, 0, -1.7]} />
        </>
      );
  }
}

function FloorFrame({ w, d, color }: { w: number; d: number; color: string }) {
  const t = 0.08;
  return (
    <group>
      <Box args={[w, 0.05, t]} position={[0, 0.06, -d / 2 + t / 2]} color={color} />
      <Box args={[w, 0.05, t]} position={[0, 0.06, d / 2 - t / 2]} color={color} />
      <Box args={[t, 0.05, d]} position={[-w / 2 + t / 2, 0.06, 0]} color={color} />
      <Box args={[t, 0.05, d]} position={[w / 2 - t / 2, 0.06, 0]} color={color} />
    </group>
  );
}

function Room({
  agent,
  locked,
  selected,
  palette,
  dark,
  onSelect,
}: {
  agent: Agent;
  locked: boolean;
  selected: boolean;
  palette: Palette;
  dark: boolean;
  onSelect: (id: AgentId) => void;
}) {
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  const room = ROOMS[agent.id];
  const [w, d] = room.size;

  return (
    <group
      position={[room.center[0], 0, room.center[1]]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(agent.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[w - 0.04, 0.04, d - 0.04]} />
        <meshStandardMaterial color={locked ? palette.lockedFloor : palette.floor} />
      </mesh>
      {!locked && (
        <mesh
          position={[room.agentAt[0], 0.045, room.agentAt[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={room.scale ?? 1}
          receiveShadow
        >
          <planeGeometry args={[2.6, 2.4]} />
          <meshStandardMaterial color={room.rug[dark ? 1 : 0]} />
        </mesh>
      )}
      {(selected || hovered) && <FloorFrame w={w - 0.2} d={d - 0.2} color={selected ? "#e57a3e" : "#44a089"} />}

      <group position={room.agentAt} rotation={[0, room.facing, 0]} scale={room.scale ?? 1}>
        <Model name="desk" rotationY={Math.PI} />
        <group position={[0, DESK_TOP, 0]}>
          <DeskItems id={agent.id} />
        </group>
        <Model name="chairDesk" position={[0, 0, SEAT_Z]} fabric={locked ? "#9ca3af" : "#1b6a5c"} />
      </group>

      <RoomProps id={agent.id} palette={palette} />
    </group>
  );
}

/**
 * Dinding luar, sekat antar-ruangan, lorong, dan sekat kaca ke lorong. Dinding depan dipotong
 * (gaya rumah boneka) agar isi kantor terlihat dari kamera.
 */
function Building({ palette }: { palette: Palette }) {
  const H = 2.8;
  const walls: { args: Vec3; position: Vec3; accent?: boolean }[] = [
    { args: [16.3, H, 0.15], position: [0, H / 2, -5.07] },
    { args: [0.15, H, 4], position: [-8.07, H / 2, -3] },
    { args: [0.15, H, 4.2], position: [-8.07, H / 2, 2.9] },
    { args: [0.15, H, 10.15], position: [8.07, H / 2, 0] },
    { args: [0.12, 2.6, 4], position: [-3.5, 1.3, -3], accent: true },
    { args: [0.12, 2.6, 4], position: [3.5, 1.3, -3], accent: true },
    { args: [0.12, 1.4, 4.2], position: [-3, 0.7, 2.9], accent: true },
    { args: [0.12, 1.4, 4.2], position: [2, 0.7, 2.9], accent: true },
    { args: [16.3, 0.12, 0.15], position: [0, 0.06, 5.07] },
  ];
  return (
    <group>
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[16.6, 0.1, 10.6]} />
        <meshStandardMaterial color={palette.base} />
      </mesh>
      <mesh position={[0, 0.02, -0.1]} receiveShadow>
        <boxGeometry args={[16, 0.04, 1.8]} />
        <meshStandardMaterial color={palette.floor} />
      </mesh>
      <Box args={[14.6, 0.01, 0.8]} position={[0.4, 0.045, -0.1]} color={palette.runner} />
      <Box args={[0.9, 0.02, 1.4]} position={[-7.45, 0.05, -0.1]} color="#3f3f46" />
      {walls.map((wall) => (
        <Box
          key={wall.position.join()}
          args={wall.args}
          position={wall.position}
          color={wall.accent ? palette.accent : palette.wall}
        />
      ))}

      <GlassWall z={-1} from={-8} to={-3.5} door={[-4.6, -3.7]} frame={palette.frame} />
      <GlassWall z={-1} from={3.5} to={8} door={[3.7, 4.6]} frame={palette.frame} />
      <GlassWall z={0.8} from={-8} to={-3} door={[-4.1, -3.2]} frame={palette.frame} />
      <GlassWall z={0.8} from={-3} to={2} door={[0.7, 1.6]} frame={palette.frame} />
      <GlassWall z={0.8} from={2} to={8} door={[2.3, 3.2]} frame={palette.frame} />
      {/* Pintu masuk kaca di ujung kiri lorong. */}
      <group rotation={[0, Math.PI / 2, 0]}>
        <GlassWall z={-8.07} from={-0.8} to={1} frame={palette.frame} />
      </group>
      <Plant position={[7.5, 0, -0.1]} size={0.7} />
    </group>
  );
}
function Tree({ position, size = 1 }: { position: Vec3; size?: number }) {
  return (
    <group position={position} scale={size}>
      <Cyl args={[0.12, 0.16, 1.2, 8]} position={[0, 0.6, 0]} color="#7c4a2d" />
      <mesh position={[0, 1.75, 0]} castShadow>
        <icosahedronGeometry args={[0.85, 0]} />
        <meshStandardMaterial color="#3f8f4f" flatShading />
      </mesh>
      <mesh position={[0.35, 2.35, 0.1]} castShadow>
        <icosahedronGeometry args={[0.55, 0]} />
        <meshStandardMaterial color="#4ea35f" flatShading />
      </mesh>
    </group>
  );
}

function Bush({ position, size = 1 }: { position: Vec3; size?: number }) {
  return (
    <mesh position={[position[0], position[1] + 0.25 * size, position[2]]} scale={size} castShadow>
      <icosahedronGeometry args={[0.4, 0]} />
      <meshStandardMaterial color="#3f8f4f" flatShading />
    </mesh>
  );
}

function StreetLamp({ position, dark }: { position: Vec3; dark: boolean }) {
  return (
    <group position={position}>
      <Cyl args={[0.05, 0.07, 2.6, 8]} position={[0, 1.3, 0]} color="#27272a" />
      <Box args={[0.3, 0.12, 0.3]} position={[0, 2.65, 0]} color="#27272a" />
      <Box args={[0.24, 0.05, 0.24]} position={[0, 2.57, 0]} color="#fef3c7" glow={dark ? 1.5 : 0.4} />
    </group>
  );
}

/**
 * Halaman di sekitar gedung agar kantor tidak tampak melayang: rumput, pelataran paving,
 * jalan setapak dari pintu masuk (ujung kiri lorong) ke jalan raya, papan nama, pohon & lampu taman.
 */
function Grounds({ dark }: { dark: boolean }) {
  const c = dark
    ? { grass: "#1d3326", paving: "#44403c", path: "#57534e", road: "#1f2937", curb: "#52525b" }
    : { grass: "#a3c98d", paving: "#e7e5e4", path: "#d6d3d1", road: "#4b5563", curb: "#a8a29e" };
  return (
    <group>
      <mesh position={[0, -0.1, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[80, 48]} />
        <meshStandardMaterial color={c.grass} />
      </mesh>
      <mesh position={[0, -0.08, 0]} receiveShadow>
        <boxGeometry args={[19, 0.04, 13]} />
        <meshStandardMaterial color={c.paving} />
      </mesh>

      <mesh position={[-11, -0.075, 0.1]} receiveShadow>
        <boxGeometry args={[3.2, 0.04, 2.2]} />
        <meshStandardMaterial color={c.path} />
      </mesh>
      <mesh position={[-14, -0.09, 0]} receiveShadow>
        <boxGeometry args={[3.6, 0.02, 80]} />
        <meshStandardMaterial color={c.road} />
      </mesh>
      {[-1, 1].map((side) => (
        <Box key={side} args={[0.2, 0.1, 80]} position={[-14 + 1.9 * side, -0.07, 0]} color={c.curb} />
      ))}
      {Array.from({ length: 16 }, (_, i) => (
        <Box key={i} args={[0.12, 0.02, 1.2]} position={[-14, -0.075, -30 + i * 4]} color="#fafaf9" />
      ))}

      <group position={[-10.6, -0.06, 1.75]}>
        <Box args={[1.9, 0.9, 0.3]} position={[0, 0.45, 0]} color="#154842" />
        <Suspense fallback={null}>
          <BrandImage url="/brand/griyamatiq-dark.png" args={[1.7, 0.39]} position={[0, 0.48, 0.16]} />
        </Suspense>

      </group>

      <StreetLamp position={[-10.6, -0.06, -1.6]} dark={dark} />
      <StreetLamp position={[9.9, -0.06, 6.0]} dark={dark} />
      <StreetLamp position={[-9.9, -0.06, 6.0]} dark={dark} />

      {[-6, -2, 2, 6].map((x) => (
        <Bush key={x} position={[x, -0.06, 5.95]} size={0.8} />
      ))}
      <Bush position={[-9.4, -0.06, -4]} size={0.9} />
      <Bush position={[9.4, -0.06, -2]} size={0.9} />
      <Bush position={[9.4, -0.06, 2.5]} size={0.9} />

      <Tree position={[-10.5, -0.1, -5.5]} size={1.3} />
      <Tree position={[10.8, -0.1, -5]} size={1.4} />
      <Tree position={[11.5, -0.1, 3]} size={1.1} />
      <Tree position={[-4, -0.1, -8]} size={1.5} />
      <Tree position={[3.5, -0.1, -8.5]} size={1.3} />
      <Tree position={[-11.5, -0.1, 7.5]} size={1.1} />
      <Tree position={[11.5, -0.1, 8]} size={1.2} />
    </group>
  );
}

/** Posisi kursi agen di dunia (x, z), dihitung dari letak meja & arah hadapnya. */
function seatOf(id: AgentId): [number, number] {
  const room = ROOMS[id];
  const seat = SEAT_Z * (room.scale ?? 1);
  return [
    room.center[0] + room.agentAt[0] + seat * Math.sin(room.facing),
    room.center[1] + room.agentAt[2] + seat * Math.cos(room.facing),
  ];
}

/** Karakter agen yang duduk di kursi mejanya; lampu di atas kepala menunjukkan status. */
function AgentActor({ agent, locked, onSelect }: { agent: Agent; locked: boolean; onSelect: (id: AgentId) => void }) {
  const room = ROOMS[agent.id];
  const scale = room.scale ?? 1;
  const [x, z] = seatOf(agent.id);
  return (
    <group
      position={[x, SEAT_Y * scale, z]}
      rotation={[0, room.facing, 0]}
      scale={scale}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(agent.id);
      }}
    >
      <Character file={CHARACTER_FILE[agent.id]} locked={locked} accessory={ACCESSORY[agent.id]} />
      <StatusLamp
        y={1.85}
        color={locked ? "#64748b" : statusInfo[agent.status].color}
        pulse={!locked && agent.status === "working"}
      />
    </group>
  );
}

const labelAnchor = new Vector3();

/** Menempelkan label nama (HTML biasa di luar kanvas) ke posisi kepala agen setiap frame. */
function LabelTracker({ agents, place }: { agents: Agent[]; place: (id: AgentId, x: number, y: number) => void }) {
  useFrame(({ camera, size }) => {
    for (const agent of agents) {
      const scale = ROOMS[agent.id].scale ?? 1;
      const [x, z] = seatOf(agent.id);
      labelAnchor.set(x, (SEAT_Y + 2.1) * scale, z).project(camera);
      place(agent.id, ((labelAnchor.x + 1) / 2) * size.width, ((1 - labelAnchor.y) / 2) * size.height);
    }
  });
  return null;
}
function CameraFitter({ controlsRef }: { controlsRef: RefObject<Controls | null> }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const [x, y, z] = fitCameraPosition(aspect);
    camera.position.set(x, y, z);
    camera.lookAt(0, 0, 0);
    const controls = controlsRef.current;
    if (controls) {
      controls.target.set(0, 0, 0);
      controls.update();
      controls.saveState();
    }
  }, [camera, controlsRef, size.width, size.height]);
  return null;
}

function Scene({
  agents,
  plan,
  selectedId,
  onSelect,
  controlsRef,
  placeLabel,
}: {
  agents: Agent[];
  plan: DemoPlan;
  selectedId?: AgentId;
  onSelect: (id: AgentId) => void;
  controlsRef: RefObject<Controls | null>;
  placeLabel: (id: AgentId, x: number, y: number) => void;
}) {
  const dark = useIsDark();
  const palette = dark ? DARK : LIGHT;

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight
        position={[6, 12, 8]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={13}
        shadow-camera-bottom={-13}
      />
      <Suspense fallback={null}>
        <Grounds dark={dark} />
        <Building palette={palette} />
        <Lobby palette={palette} />
        {agents.map((agent) => (
          <Room
            key={agent.id}
            agent={agent}
            locked={isAgentLocked(plan, agent.id)}
            selected={agent.id === selectedId}
            palette={palette}
            dark={dark}
            onSelect={onSelect}
          />
        ))}
        {agents.map((agent) => (
          <AgentActor
            key={agent.id}
            agent={agent}
            locked={isAgentLocked(plan, agent.id)}

            onSelect={onSelect}
          />
        ))}
      </Suspense>
      <LabelTracker agents={agents} place={placeLabel} />
      <CameraFitter controlsRef={controlsRef} />
      <OrbitControls
        ref={controlsRef}
        target={[0, 0, 0]}
        enablePan={false}
        enableZoom
        zoomSpeed={0.8}
        minDistance={MIN_DISTANCE}
        maxDistance={MAX_DISTANCE}
        enableDamping
        minPolarAngle={0.45}
        maxPolarAngle={1.2}
        minAzimuthAngle={-0.5}
        maxAzimuthAngle={0.5}
      />
    </>
  );
}

/** Titik-titik "sedang mengetik" untuk menandai agen yang sedang bekerja. */
function TypingDots() {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5" aria-hidden>
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-1 animate-bounce rounded-full bg-blue-500"
          style={{ animationDelay: `${delay}ms`, animationDuration: "900ms" }}
        />
      ))}
    </span>
  );
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
      <div className="h-full rounded-full bg-blue-500 transition-all duration-700" style={{ width: `${value}%` }} />
    </div>
  );
}

function InfoCard({
  agent,
  locked,
  activity,
  onClose,
}: {
  agent: Agent;
  locked: boolean;
  activity: LogEntry[];
  onClose: () => void;
}) {
  const meta = actorMeta[agent.id];
  const Icon = meta.Icon;
  const info = statusInfo[agent.status];
  return (
    <div className="absolute bottom-3 left-3 z-10 w-72 max-w-[calc(100%-1.5rem)] rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-start gap-3">
        <div
          className={`grid size-9 shrink-0 place-items-center rounded-lg ${
            locked ? "bg-slate-100 text-slate-400 dark:bg-slate-800" : meta.iconBox
          }`}
        >
          <Icon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">{agent.name}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{agent.role}</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="grid size-6 cursor-pointer place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="size-3.5" />
        </button>
      </div>
      {locked ? (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <Lock className="size-3" />
          Agen ini aktif di Paket Pro.
        </p>
      ) : (
        <>
          <div className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
            <span className="size-2 rounded-full" style={{ background: info.color }} />
            {info.label}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{agent.task}</p>
          {agent.status === "working" && (
            <div className="mt-2 flex items-center gap-2">
              <div className="flex-1">
                <ProgressBar value={agent.progress ?? 0} />
              </div>
              <span className="text-[11px] font-medium text-blue-600 tabular-nums dark:text-blue-400">
                {agent.progress ?? 0}%
              </span>
            </div>
          )}
          {agent.status === "needs_approval" && (
            <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-400">
              Keluar dari tampilan penuh untuk menyetujui atau menolak di bagian Perlu keputusan Anda.
            </p>
          )}
          {activity.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <div className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">Aktivitas terbaru</div>
              <ul className="space-y-1.5">
                {activity.map((entry, i) => (
                  <li key={`${entry.at}-${i}`} className="flex gap-2 text-[11px] leading-snug">
                    <span className="shrink-0 font-mono text-slate-400 tabular-nums dark:text-slate-500">{entry.at}</span>
                    <span className="line-clamp-2 text-slate-600 dark:text-slate-300">{entry.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const overlayButton =
  "grid size-8 cursor-pointer place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white";

/**
 * Kantor 3D: tiap agen di ruangannya sendiri, lampu di atas kepala menunjukkan status, dan agen yang
 * sedang bekerja menampilkan tugas & progres langsung dari server.
 */
export function Office3D({
  agents,
  plan,
  log,
  selectedId: controlledSelectedId,
  onSelect,
  showInfoCard = true,
  className = "h-[400px] lg:h-[500px]",
}: {
  agents: Agent[];
  plan: DemoPlan;
  log: LogEntry[];
  selectedId?: AgentId;
  onSelect?: (id?: AgentId) => void;
  showInfoCard?: boolean;
  className?: string;
}) {
  const [internalSelectedId, setInternalSelectedId] = useState<AgentId>();
  const [fullscreenMode, setFullscreenMode] = useState<"native" | "css" | false>(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<Controls>(null);
  const labelRefs = useRef<Partial<Record<AgentId, HTMLButtonElement | null>>>({});
  const selectedId = onSelect ? controlledSelectedId : internalSelectedId;
  const setSelectedId = (id?: AgentId) => {
    if (onSelect) onSelect(id);
    else setInternalSelectedId(id);
  };
  const selected = agents.find((a) => a.id === selectedId);
  const isFullscreen = fullscreenMode !== false;

  useEffect(() => {
    const onFsChange = () => {
      const active = document.fullscreenElement === containerRef.current;
      setFullscreenMode((cur) => (active ? "native" : cur === "native" ? false : cur));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreenMode((cur) => (cur === "css" ? false : cur));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  async function toggleFullscreen() {
    if (fullscreenMode === "native") {
      await document.exitFullscreen?.().catch(() => {});
      return;
    }
    if (fullscreenMode === "css") {
      setFullscreenMode(false);
      return;
    }
    const el = containerRef.current;
    if (el?.requestFullscreen) {
      try {
        await el.requestFullscreen();
        setFullscreenMode("native");
        return;
      } catch {
        // Fallback ke tampilan penuh CSS bila browser menolak Fullscreen API.
      }
    }
    setFullscreenMode("css");
  }

  function placeLabel(id: AgentId, x: number, y: number) {
    const el = labelRefs.current[id];
    if (!el) return;
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    el.style.opacity = "1";
  }

  function zoom(factor: number) {
    const controls = controlsRef.current;
    if (!controls) return;
    const offset = controls.object.position.clone().sub(controls.target);
    offset.setLength(Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, offset.length() * factor)));
    controls.object.position.copy(controls.target).add(offset);
    controls.update();
  }

  return (
    <div
      ref={containerRef}
      className={`isolate overflow-hidden bg-sky-50 dark:bg-slate-900 ${
        fullscreenMode === "css"
          ? "fixed inset-0 z-50 h-screen w-screen"
          : fullscreenMode === "native"
            ? "relative h-full w-full"
            : `relative rounded-2xl border border-slate-200 dark:border-slate-800 ${className}`
      }`}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 10.3, 12.6], fov: 38 }}
        onPointerMissed={() => setSelectedId(undefined)}
      >
        <Scene
          agents={agents}
          plan={plan}
          selectedId={selectedId}
          onSelect={(id) => setSelectedId(id)}
          controlsRef={controlsRef}
          placeLabel={placeLabel}
        />
      </Canvas>

      {agents.map((agent) => {
        const locked = isAgentLocked(plan, agent.id);
        const working = !locked && agent.status === "working";
        const isSelected = agent.id === selectedId;
        return (
          <button
            key={agent.id}
            type="button"
            ref={(el) => {
              labelRefs.current[agent.id] = el;
            }}
            onClick={() => setSelectedId(isSelected ? undefined : agent.id)}
            className={`absolute top-0 left-0 cursor-pointer border bg-white text-xs text-slate-800 opacity-0 shadow-sm transition-opacity dark:bg-slate-900 dark:text-slate-100 ${
              isSelected
                ? "z-[7] border-accent ring-2 ring-accent"
                : working
                  ? "z-[6] border-blue-400 dark:border-blue-600"
                  : "z-[5] border-slate-200 hover:border-brand-500 dark:border-slate-700 dark:hover:border-brand-400"
            } ${working ? "w-48 rounded-xl px-2.5 py-1.5 text-left" : "rounded-full px-2.5 py-1 whitespace-nowrap"}`}
          >
            <span className="flex items-center gap-1.5 font-semibold">
              {locked ? (
                <Lock className="size-3 text-slate-400" />
              ) : (
                <span className="size-2 shrink-0 rounded-full" style={{ background: statusInfo[agent.status].color }} />
              )}
              {actorMeta[agent.id].label}
              {working && (
                <span className="ml-auto text-[11px] font-medium text-blue-600 tabular-nums dark:text-blue-400">
                  {agent.progress ?? 0}%
                </span>
              )}
            </span>
            {working && (
              <>
                <span className="mt-1 flex items-center gap-1.5 text-[11px] leading-tight text-slate-600 dark:text-slate-300">
                  <span className="truncate" title={agent.task}>
                    {agent.task}
                  </span>
                  <TypingDots />
                </span>
                <span className="mt-1.5 block">
                  <ProgressBar value={agent.progress ?? 0} />
                </span>
              </>
            )}
          </button>
        );
      })}

      <div className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        <MousePointerClick className="size-3.5 text-brand-600 dark:text-brand-400" />
        Klik agen · geser putar · scroll zoom
      </div>

      <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
        <button type="button" onClick={() => zoom(0.8)} title="Perbesar" aria-label="Perbesar" className={overlayButton}>
          <Plus className="size-4" />
        </button>
        <button type="button" onClick={() => zoom(1.25)} title="Perkecil" aria-label="Perkecil" className={overlayButton}>
          <Minus className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => controlsRef.current?.reset()}
          title="Kembalikan tampilan"
          aria-label="Kembalikan tampilan"
          className={overlayButton}
        >
          <RotateCcw className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          title={isFullscreen ? "Keluar tampilan penuh" : "Tampilan penuh"}
          aria-label={isFullscreen ? "Keluar tampilan penuh" : "Tampilan penuh"}
          className={overlayButton}
        >
          {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </button>
      </div>

      {(showInfoCard || isFullscreen) && selected && (
        <InfoCard
          agent={selected}
          locked={isAgentLocked(plan, selected.id)}
          activity={log.filter((entry) => entry.actor === selected.id).slice(-3).reverse()}
          onClose={() => setSelectedId(undefined)}
        />
      )}
    </div>
  );
}
