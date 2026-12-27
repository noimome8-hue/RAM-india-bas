"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Original creature for this website, built from code (no model file to download):
 * horned crown, four eyes, feeler tendrils, plated chest with a core, crystal-tipped tail.
 */
export default function AlienScene({ className = "" }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stop = false;
    let cleanup = () => {};
    (async () => {
      const THREE = await import("three");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      const el = host.current;
      if (stop || !el) return;

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      } catch {
        setFailed(true);
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      el.appendChild(renderer.domElement);
      renderer.domElement.style.cssText = "width:100%;height:100%;display:block;mask-image:linear-gradient(#000 82%,transparent 98%)";

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
      const pmrem = new THREE.PMREMGenerator(renderer);
      const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = env;
      scene.environmentIntensity = 0.45;

      const light = (color: number, intensity: number, x: number, y: number, z: number) => {
        const l = new THREE.DirectionalLight(color, intensity);
        l.position.set(x, y, z);
        scene.add(l);
      };
      light(0xffffff, 1.6, 2, 5, 6);
      light(0xc6ff2e, 5, -6, 2, -3);
      light(0xc6ff2e, 4, 6, 0, -2);

      const skin = new THREE.MeshPhysicalMaterial({ color: 0x0a0c0a, metalness: 0.75, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.12 });
      const bone = new THREE.MeshPhysicalMaterial({ color: 0x191d18, metalness: 0.9, roughness: 0.34, clearcoat: 0.6 });
      const glow = new THREE.MeshBasicMaterial({ color: 0xd4ff3f, toneMapped: false });

      type V = [number, number, number];
      const v = (a: V) => new THREE.Vector3(...a);
      const mesh = (g: InstanceType<typeof THREE.Mesh>["geometry"], m: InstanceType<typeof THREE.Material>, parent: InstanceType<typeof THREE.Object3D>, pos: V = [0, 0, 0], scale: V = [1, 1, 1]) => {
        const o = new THREE.Mesh(g, m);
        o.position.set(...pos);
        o.scale.set(...scale);
        parent.add(o);
        return o;
      };
      const ball = new THREE.SphereGeometry(1, 40, 28);

      /** A curved tube that tapers to a point: horns, claws, ribs, tendrils. */
      const horn = (points: V[], radius: number, m: InstanceType<typeof THREE.Material>, parent: InstanceType<typeof THREE.Object3D>, flat = 1) => {
        const curve = new THREE.CatmullRomCurve3(points.map(v));
        const seg = 28, sides = 10;
        const pos: number[] = [], index: number[] = [];
        const frames = curve.computeFrenetFrames(seg, false);
        for (let i = 0; i <= seg; i++) {
          const t = i / seg, p = curve.getPointAt(t), r = radius * Math.pow(1 - t, 0.75) + 0.004;
          for (let j = 0; j <= sides; j++) {
            const a = (j / sides) * Math.PI * 2;
            const n = frames.normals[i].clone().multiplyScalar(Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r * flat);
            pos.push(p.x + n.x, p.y + n.y, p.z + n.z);
          }
        }
        for (let i = 0; i < seg; i++)
          for (let j = 0; j < sides; j++) {
            const a = i * (sides + 1) + j, b = a + sides + 1;
            index.push(a, b, a + 1, b, b + 1, a + 1);
          }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(index);
        g.computeVertexNormals();
        return mesh(g, m, parent);
      };

      const creature = new THREE.Group();
      scene.add(creature);
      const torso = new THREE.Group();
      creature.add(torso);

      // Head: a tapered skull
      const head = new THREE.Group();
      head.position.set(0, 1.05, 0.25);
      creature.add(head);
      const skullGeo = new THREE.SphereGeometry(1, 64, 48);
      const sp = skullGeo.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
        const taper = y < 0 ? 1 + y * 0.58 : 1 + y * 0.08;
        const ridge = 1 + 0.07 * Math.exp(-x * x * 60) * (y > 0 ? 1 : 0);
        sp.setXYZ(i, x * taper * 0.72, y * 0.82 * ridge, z * (0.62 + 0.1 * taper) * ridge);
      }
      skullGeo.computeVertexNormals();
      mesh(skullGeo, skin, head);

      const eyes: InstanceType<typeof THREE.Mesh>[] = [];
      for (const s of [-1, 1]) {
        const big = mesh(ball, glow, head, [s * 0.29, -0.04, 0.585], [0.2, 0.072, 0.07]);
        big.rotation.set(0, s * 0.42, s * 0.42);
        const small = mesh(ball, glow, head, [s * 0.16, 0.24, 0.655], [0.07, 0.033, 0.04]);
        small.rotation.set(-0.3, s * 0.2, s * 0.55);
        eyes.push(big, small);
        horn([[s * 0.02, 0.0, 0.73], [s * 0.3, 0.13, 0.69], [s * 0.57, 0.3, 0.42]], 0.07, bone, head, 0.6); // brow
        horn([[s * 0.55, -0.05, 0.3], [s * 0.45, -0.42, 0.46], [s * 0.12, -0.74, 0.5]], 0.075, bone, head); // jaw plate
        // crown blades
        horn([[s * 0.2, 0.62, 0.2], [s * 0.42, 1.2, 0.05], [s * 0.36, 1.78, -0.35]], 0.16, skin, head, 0.35);
        horn([[s * 0.45, 0.45, 0.05], [s * 0.98, 0.85, -0.1], [s * 1.22, 1.45, -0.45]], 0.15, skin, head, 0.35);
        horn([[s * 0.6, 0.12, -0.05], [s * 1.12, 0.22, -0.3], [s * 1.5, 0.62, -0.7]], 0.12, skin, head, 0.4);
      }
      horn([[0, 0.7, 0.3], [0, 1.15, 0.28], [0, 1.55, -0.05]], 0.11, bone, head, 0.4);
      const feelers = [-0.21, -0.075, 0.075, 0.21].map((x) => {
        const g = new THREE.Group();
        g.position.set(x, -0.62, 0.42);
        head.add(g);
        horn([[0, 0, 0], [x * 0.5, -0.3, 0.14], [x * 0.2, -0.62, 0.04]], 0.055, skin, g);
        return g;
      });

      // Neck vertebrae
      for (let i = 0; i < 5; i++) {
        const ring = mesh(new THREE.TorusGeometry(0.27 + i * 0.025, 0.07, 14, 36), i % 2 ? skin : bone, torso, [0, 0.52 - i * 0.14, 0.02 - i * 0.02]);
        ring.rotation.x = Math.PI / 2 - 0.2;
      }
      // Chest
      mesh(ball, skin, torso, [0, -0.62, -0.18], [0.82, 0.72, 0.5]);
      mesh(ball, skin, torso, [0, -1.55, -0.3], [0.48, 0.75, 0.36]);
      const core = mesh(new THREE.OctahedronGeometry(0.17, 0), glow, torso, [0, -0.52, 0.38], [0.8, 1.25, 0.6]);
      const collar = mesh(new THREE.TorusGeometry(0.25, 0.035, 12, 6), bone, torso, [0, -0.52, 0.34], [0.9, 1.3, 1]);
      collar.rotation.z = Math.PI / 6;
      for (let i = 0; i < 4; i++)
        for (const s of [-1, 1]) {
          const y = -0.32 - i * 0.26, w = 0.86 - i * 0.09;
          horn([[s * 0.12, y - 0.14, 0.38 - i * 0.04], [s * w * 0.7, y - 0.02, 0.3 - i * 0.05], [s * w, y + 0.18, -0.2]], 0.065, bone, torso);
        }
      // Shoulders and arms
      const arms = [-1, 1].map((s) => {
        const arm = new THREE.Group();
        arm.position.set(s * 0.82, -0.28, -0.15);
        torso.add(arm);
        mesh(ball, skin, arm, [s * 0.1, 0, 0], [0.33, 0.27, 0.3]);
        horn([[s * 0.15, 0.15, 0], [s * 0.6, 0.55, -0.15], [s * 0.66, 1.1, -0.4]], 0.13, skin, arm, 0.5);
        horn([[s * 0.28, 0.08, 0], [s * 0.78, 0.25, -0.2], [s * 1.02, 0.62, -0.45]], 0.1, bone, arm, 0.5);
        const bar = (a: V, b: V, r: number) => {
          const d = v(b).sub(v(a));
          const o = mesh(new THREE.CylinderGeometry(r * 0.72, r, d.length(), 18), skin, arm);
          o.position.copy(v(a).addScaledVector(d, 0.5));
          o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
          mesh(ball, bone, arm, b, [r * 0.9, r * 0.9, r * 0.9]);
        };
        const elbow: V = [s * 0.55, -0.7, 0.05], wrist: V = [s * 0.3, -1.12, 0.75];
        bar([s * 0.12, -0.05, 0], elbow, 0.16);
        bar(elbow, wrist, 0.13);
        for (const k of [-1, 0, 1])
          horn([wrist, [wrist[0] + k * 0.18, -1.2, 1.02], [wrist[0] + k * 0.24, -1.5, 1.04]], 0.05, bone, arm);
        return arm;
      });
      // Tail
      const tail = Array.from({ length: 52 }, (_, i) => {
        const r = 0.19 * (1 - i / 66);
        const seg = mesh(ball, i % 2 ? skin : bone, creature, [0, 0, 0], [r, r, r]);
        if (i % 5 === 0 && i > 5) horn([[0, 0.7, 0], [0.2, 1.7, -0.3], [0.6, 2.3, -0.5]], 0.45, bone, seg, 0.5);
        return seg;
      });
      const tip = mesh(new THREE.OctahedronGeometry(0.17, 0), bone, creature, [0, 0, 0], [0.7, 1.6, 0.7]);

      // Fit the whole creature into any screen shape
      const resize = () => {
        const w = el.clientWidth || 1, h = el.clientHeight || 1;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        const half = Math.tan((camera.fov * Math.PI) / 360);
        const dist = Math.max(2.75 / half, 2.15 / (half * camera.aspect));
        camera.position.set(0, 0.3, dist);
        camera.lookAt(0, 0.1, 0);
        camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(el);
      resize();

      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.3 : 1;
      let px = 0, py = 0, visible = true, frame = 0;
      const onMove = (e: PointerEvent) => { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; };
      window.addEventListener("pointermove", onMove, { passive: true });
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
      io.observe(el);

      const dir = new THREE.Vector3();
      const render = (ms: number) => {
        frame = requestAnimationFrame(render);
        if (!visible) return;
        const t = (ms / 1000) * calm;
        const breath = Math.sin(t * 1.7);
        torso.scale.set(1 + breath * 0.018, 1 + breath * 0.012, 1 + breath * 0.035);
        creature.position.y = Math.sin(t * 0.85) * 0.05;
        creature.rotation.y = -0.2 + Math.sin(t * 0.33) * 0.14;
        head.rotation.y += (Math.sin(t * 0.55) * 0.24 + px * 0.5 * calm - head.rotation.y) * 0.05;
        head.rotation.x += (0.04 + Math.sin(t * 0.8) * 0.07 + py * 0.25 * calm - head.rotation.x) * 0.05;
        head.rotation.z = Math.sin(t * 0.41) * 0.05;
        head.position.y = 1.05 + breath * 0.025;
        feelers.forEach((f, i) => { f.rotation.x = Math.sin(t * 2.1 + i) * 0.13; f.rotation.z = Math.sin(t * 1.4 + i * 2) * 0.09; });
        arms.forEach((a, i) => { a.rotation.z = Math.sin(t * 1.1 + i * 3) * 0.035; a.rotation.x = Math.sin(t * 0.9 + i) * 0.045; });
        const pulse = 0.82 + Math.sin(t * 2.4) * 0.18;
        glow.color.setRGB(0.66 * pulse, pulse, 0.05 * pulse);
        const blink = Math.sin(t * 0.9) > 0.995 ? 0.15 : 1;
        eyes.forEach((e, i) => { e.scale.y = (i % 2 ? 0.033 : 0.072) * blink; });
        core.rotation.y = t * 0.8;
        tail.forEach((seg, i) => {
          const k = i / (tail.length - 1), w = Math.sin(t * 1.35 - k * 4) * 0.22 * k;
          seg.position.set(Math.sin(k * 2.7) * 1.95 + w, -1.9 + k * 0.5 + Math.pow(k, 2) * 2.2, -0.55 - Math.sin(k * Math.PI) * 0.8);
        });
        const end = tail[tail.length - 1].position;
        dir.subVectors(end, tail[tail.length - 3].position).normalize();
        tip.position.copy(end).addScaledVector(dir, 0.27);
        tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        renderer.render(scene, camera);
      };
      frame = requestAnimationFrame(render);

      const lost = (e: Event) => { e.preventDefault(); setFailed(true); };
      renderer.domElement.addEventListener("webglcontextlost", lost);

      cleanup = () => {
        cancelAnimationFrame(frame);
        ro.disconnect(); io.disconnect();
        window.removeEventListener("pointermove", onMove);
        renderer.domElement.removeEventListener("webglcontextlost", lost);
        scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
        [skin, bone, glow, env].forEach((x) => x.dispose());
        pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
      };
    })().catch(() => setFailed(true));
    return () => { stop = true; cleanup(); };
  }, []);

  return (
    <div ref={host} className={className} aria-hidden>
      {failed && (
        <svg viewBox="0 0 200 220" className="h-full w-full animate-pulse">
          <path d="M100 60 70 8l8 56L26 30l38 58-14 8 30 74 20 30 20-30 30-74-14-8 38-58-52 34 8-56z" fill="#050604" />
          <path d="m66 108 28 14-6 8zm68 0-28 14 6 8z" fill="#d4ff3f" />
        </svg>
      )}
    </div>
  );
}
