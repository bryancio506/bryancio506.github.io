'use client';

// Multi-Altitude LLM Trajectory Planner.
// Altitude = cognitive effort. A workflow is not one point on the map but a route:
// cheap models on the plains for intake and replies, reasoning models only on the summits.
// Costs are an illustrative model (USD per 1k runs), not vendor pricing.

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

type ZoneId = 'plains' | 'hills' | 'mountain' | 'summit';

type Zone = {
  id: ZoneId;
  name: string;
  tier: string;
  models: string;
  effort: string;
  color: string;
  coords: { x: number; z: number };
  costPer1k: number;
};

const ZONES: Record<ZoneId, Zone> = {
  plains: {
    id: 'plains',
    name: 'Plains',
    tier: 'Ultra-light',
    models: 'Flash-Lite · Haiku · Mini',
    effort: 'No reasoning, temp 0.2, < 200 ms',
    color: '#10b981',
    coords: { x: -11, z: 10 },
    costPer1k: 0.4,
  },
  hills: {
    id: 'hills',
    name: 'Hills',
    tier: 'Balanced',
    models: 'Flash · Sonnet · GPT-4o',
    effort: 'No reasoning, temp 0.8–1.0',
    color: '#eab308',
    coords: { x: -4, z: -6 },
    costPer1k: 1.1,
  },
  mountain: {
    id: 'mountain',
    name: 'Mountain',
    tier: 'Frontier',
    models: 'Gemini Pro · Claude Opus',
    effort: 'Moderate reasoning, temp 0.1',
    color: '#f97316',
    coords: { x: 6, z: 5 },
    costPer1k: 6.5,
  },
  summit: {
    id: 'summit',
    name: 'Summit',
    tier: 'Deep reasoning',
    models: 'Thinking · o3 · DeepSeek-R1',
    effort: 'Max reasoning budget',
    color: '#ef4444',
    coords: { x: 11, z: -10 },
    costPer1k: 18,
  },
};

type Step = { name: string; zone: ZoneId; model: string; effort: string; costPer1k: number };

type Workflow = {
  id: string;
  title: string;
  description: string;
  monolithicCost: number;
  steps: Step[];
};

const WORKFLOWS: Workflow[] = [
  {
    id: 'whatsapp-agent',
    title: 'WhatsApp agent + invoices',
    description: 'Classify the message, extract JSON from a PDF, audit it, reply.',
    monolithicCost: 48,
    steps: [
      { name: 'Intent filter', zone: 'plains', model: 'Flash-Lite', effort: 'No reasoning', costPer1k: 0.4 },
      { name: 'PDF → JSON extraction', zone: 'mountain', model: 'Gemini Pro / Sonnet', effort: 'Strict schema', costPer1k: 6.5 },
      { name: 'Discrepancy audit', zone: 'summit', model: 'Thinking / o3', effort: 'Only when totals fail (~15%)', costPer1k: 3.2 },
      { name: 'Reply to the user', zone: 'hills', model: 'Gemini Flash', effort: 'Conversational tone', costPer1k: 1.1 },
    ],
  },
  {
    id: 'qa-pipeline',
    title: 'Automated QA pipeline',
    description: 'Read the PR, reason about hard edge cases, write the report.',
    monolithicCost: 62,
    steps: [
      { name: 'Parse diff and logs', zone: 'plains', model: 'Flash-Lite', effort: 'Fast extraction', costPer1k: 0.5 },
      { name: 'Race-condition simulation', zone: 'summit', model: 'Thinking / DeepSeek-R1', effort: 'Deep reasoning', costPer1k: 18 },
      { name: 'Executive PR summary', zone: 'hills', model: 'Gemini Flash', effort: 'Clean Markdown', costPer1k: 1.2 },
    ],
  },
  {
    id: 'excel-bi',
    title: 'Excel / BI model generator',
    description: 'Brainstorm the structure, then write exact array formulas.',
    monolithicCost: 35,
    steps: [
      { name: 'Structure brainstorm', zone: 'hills', model: 'Gemini Flash', effort: 'Fast exploration', costPer1k: 1 },
      { name: 'Array formulas', zone: 'mountain', model: 'Claude Opus / Pro', effort: 'Logical precision', costPer1k: 8.5 },
    ],
  },
];

// Baseline for free-text prompts: every call goes to one large reasoning model.
const MONOLITHIC_PER_STEP = 12;

// Keyword router. A deterministic first pass, the same one a production router runs
// before paying for embeddings; it keeps the demo free and fully client-side.
const ZONE_KEYWORDS: Record<ZoneId, RegExp> = {
  summit:
    /\b(qa|bug|bugs|debug|race|deadlock|concurren\w*|edge case|architect\w*|proof|prove|theorem|security|vulnerab\w*|audit|optimi[sz]e algorithm|depura\w*|arquitectura|auditor\w*|demostr\w*|fallo)\b/i,
  mountain:
    /\b(excel|formula\w*|f[oó]rmula\w*|sql|query|refactor\w*|json|schema|extract\w*|analy[sz]\w*|data|dataset|regex|spreadsheet|pivot|code|script|function|tabla|datos|an[aá]lisis|c[oó]digo|extrae\w*)\b/i,
  hills:
    /\b(email|e-mail|correo|summar\w*|resum\w*|brainstorm\w*|ideas?|lluvia|write|draft|redact\w*|post|blog|translate|traduc\w*|tweet|caption|story|historia)\b/i,
  plains:
    /^\s*(hi|hello|hey|hola|buenas|thanks|thank you|gracias|ok|okay|yes|no|s[ií])\b|\b(classify|clasifica\w*|label|tag|sentiment|is this|yes or no)\b/i,
};

function classifyPrompt(prompt: string): ZoneId {
  for (const zone of ['summit', 'mountain', 'hills', 'plains'] as ZoneId[]) {
    if (ZONE_KEYWORDS[zone].test(prompt)) return zone;
  }
  // Unknown intent: escalate one level rather than guess low (confidence threshold upward).
  return prompt.trim().split(/\s+/).length > 25 ? 'mountain' : 'hills';
}

function workflowFromPrompt(prompt: string): Workflow {
  const zone = classifyPrompt(prompt);
  const z = ZONES[zone];
  const steps: Step[] =
    zone === 'plains'
      ? [{ name: 'Answer directly', zone: 'plains', model: 'Flash-Lite', effort: z.effort, costPer1k: z.costPer1k }]
      : [
          { name: 'Intent filter', zone: 'plains', model: 'Flash-Lite', effort: 'No reasoning', costPer1k: ZONES.plains.costPer1k },
          { name: `Solve on the ${z.name.toLowerCase()}`, zone, model: z.models.split(' · ')[0], effort: z.effort, costPer1k: z.costPer1k },
          ...(zone === 'hills'
            ? []
            : [{ name: 'Reply to the user', zone: 'hills' as ZoneId, model: 'Gemini Flash', effort: 'Conversational tone', costPer1k: ZONES.hills.costPer1k }]),
        ];
  return {
    id: 'custom',
    title: 'Your prompt',
    description: prompt.trim(),
    monolithicCost: steps.length * MONOLITHIC_PER_STEP,
    steps,
  };
}

function terrainHeight(x: number, z: number): number {
  const peak1 = 11.5 * Math.exp(-((x - 11) ** 2 + (z + 10) ** 2) / 38);
  const peak2 = 7.2 * Math.exp(-((x - 6) ** 2 + (z - 5) ** 2) / 42);
  const hill1 = 3.8 * Math.exp(-((x + 4) ** 2 + (z + 6) ** 2) / 45);
  const ripples = Math.sin(x * 0.35) * Math.cos(z * 0.35) * 0.45;
  return Math.max(0.1, peak1 + peak2 + hill1 + ripples);
}

const MAX_HEIGHT = 12;
const HEIGHT_RAMP: [number, THREE.Color][] = [
  [0.0, new THREE.Color('#0f3d2e')],
  [0.12, new THREE.Color('#10b981')],
  [0.32, new THREE.Color('#eab308')],
  [0.6, new THREE.Color('#f97316')],
  [0.85, new THREE.Color('#ef4444')],
  [1.0, new THREE.Color('#fde2e2')],
];

function rampColor(t: number, out: THREE.Color) {
  for (let i = 1; i < HEIGHT_RAMP.length; i++) {
    const [t1, c1] = HEIGHT_RAMP[i];
    const [t0, c0] = HEIGHT_RAMP[i - 1];
    if (t <= t1) return out.copy(c0).lerp(c1, (t - t0) / (t1 - t0));
  }
  return out.copy(HEIGHT_RAMP[HEIGHT_RAMP.length - 1][1]);
}

const DEMO_SEQUENCE: (Workflow | string)[] = [WORKFLOWS[0], WORKFLOWS[1], WORKFLOWS[2], 'Hola, ¿cómo estás?'];
const DEMO_STEP_MS = 4000;
const PULSE_SECONDS = 3.6;

type View = 'orbit' | 'top' | 'side' | 'follow';
type Layers = { contours: boolean; wireframe: boolean; grid: boolean; labels: boolean };
type SceneApi = {
  setRoute: (w: Workflow) => void;
  setView: (v: View) => void;
  setLayers: (l: Layers) => void;
};

// Animation clock. scripts/record-demo.mjs sets window.__clock and steps it frame by frame,
// so the recorded video is smooth and loops exactly regardless of GPU speed.
const clock = () => (window as unknown as { __clock?: number }).__clock ?? performance.now();

const money = (n: number) => `$${n.toFixed(n < 10 ? 2 : 1)}`;

export default function LLMTopographyPlanner() {
  const mountRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const compassRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<SceneApi | null>(null);
  const playingRef = useRef(true);
  const speedRef = useRef(1);
  const autoRotateRef = useRef(true);
  const activeStepRef = useRef(0);
  const demoStartRef = useRef<number | null>(null);

  const [workflow, setWorkflow] = useState<Workflow>(WORKFLOWS[0]);
  const workflowRef = useRef(workflow);
  workflowRef.current = workflow;
  const [prompt, setPrompt] = useState('');
  const [demo, setDemo] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [webglError, setWebglError] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [autoRotate, setAutoRotate] = useState(true);
  const [view, setView] = useState<View>('orbit');
  const [layers, setLayers] = useState<Layers>({ contours: true, wireframe: false, grid: true, labels: true });
  const layersRef = useRef(layers);
  layersRef.current = layers;

  const routedCost = useMemo(() => workflow.steps.reduce((s, st) => s + st.costPer1k, 0), [workflow]);
  const savings = Math.round((1 - routedCost / workflow.monolithicCost) * 100);

  useEffect(() => {
    setDemo(new URLSearchParams(window.location.search).get('demo') === 'true');
  }, []);

  // Scene setup. Demo mode renders a different tree, so the mount node changes and the scene is rebuilt.
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setWebglError(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07090d');
    scene.fog = new THREE.Fog('#07090d', 45, 90);

    const camera = new THREE.PerspectiveCamera(45, mount.clientWidth / mount.clientHeight, 0.1, 200);
    camera.position.set(-31, 29, 36);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(1, 4.5, 0);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 18;
    controls.maxDistance = 70;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.6;

    scene.add(new THREE.AmbientLight('#ffffff', 0.55));
    const sun = new THREE.DirectionalLight('#ffffff', 1.4);
    sun.position.set(-20, 30, 15);
    scene.add(sun);

    // Terrain
    const SIZE = 40;
    const SEG = 140;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const h = terrainHeight(pos.getX(i), pos.getZ(i));
      pos.setY(i, h);
      rampColor(Math.min(1, h / MAX_HEIGHT), c);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05, flatShading: true });
    scene.add(new THREE.Mesh(geo, terrainMat));

    const wireMat = new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.05 });
    const wire = new THREE.Mesh(geo, wireMat);
    wire.position.y = 0.02;
    wire.visible = false;
    scene.add(wire);

    // Contour lines at a 1-unit interval; every 5th is an index contour, drawn brighter as on survey maps.
    const contourGroup = new THREE.Group();
    for (let level = 1; level < MAX_HEIGHT; level += 1) {
      const isIndex = level % 5 === 0;
      const pts: number[] = [];
      const step = SIZE / SEG;
      for (let ix = 0; ix < SEG; ix++) {
        for (let iz = 0; iz < SEG; iz++) {
          const x0 = -SIZE / 2 + ix * step;
          const z0 = -SIZE / 2 + iz * step;
          // Marching squares, simplified: join the two edge crossings of each cell.
          const corners: [number, number][] = [[x0, z0], [x0 + step, z0], [x0 + step, z0 + step], [x0, z0 + step]];
          const hs = corners.map(([x, z]) => terrainHeight(x, z));
          const hits: number[] = [];
          for (let k = 0; k < 4; k++) {
            const h0 = hs[k];
            const h1 = hs[(k + 1) % 4];
            if ((h0 - level) * (h1 - level) < 0) {
              const f = (level - h0) / (h1 - h0);
              const [ax, az] = corners[k];
              const [bx, bz] = corners[(k + 1) % 4];
              hits.push(ax + (bx - ax) * f, level + 0.05, az + (bz - az) * f);
            }
          }
          if (hits.length === 6) pts.push(...hits);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      rampColor(Math.min(1, level / MAX_HEIGHT), c);
      contourGroup.add(
        new THREE.LineSegments(
          g,
          new THREE.LineBasicMaterial({
            color: isIndex ? '#ffffff' : c.clone().offsetHSL(0, 0, 0.25),
            transparent: true,
            opacity: isIndex ? 0.9 : 0.4,
          }),
        ),
      );
    }
    scene.add(contourGroup);

    // Graticule: map grid on the base plane, every 5 units.
    const grid = new THREE.GridHelper(SIZE, 8, '#38bdf8', '#38bdf8');
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.18;
    grid.position.y = 0.04;
    scene.add(grid);

    // Route
    const routeGroup = new THREE.Group();
    scene.add(routeGroup);
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 20), new THREE.MeshBasicMaterial({ color: '#e0f2fe' }));
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 20, 20),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.25 }),
    );
    pulse.add(halo);
    scene.add(pulse);

    let curve: THREE.CatmullRomCurve3 | null = null;
    let stepPoints: THREE.Vector3[] = [];
    let routeTime = 0; // seconds of pulse travel; advances only while playing, scaled by speed

    const disposeGroup = (g: THREE.Group) => {
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
      g.clear();
    };

    const setRoute = (w: Workflow) => {
      disposeGroup(routeGroup);
      stepPoints = w.steps.map((s) => {
        const { x, z } = ZONES[s.zone].coords;
        return new THREE.Vector3(x, terrainHeight(x, z) + 0.5, z);
      });

      w.steps.forEach((s, i) => {
        const p = stepPoints[i];
        const color = ZONES[s.zone].color;
        const node = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 20), new THREE.MeshBasicMaterial({ color }));
        node.position.copy(p);
        routeGroup.add(node);
        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 4, 8),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 }),
        );
        beacon.position.set(p.x, p.y + 2, p.z);
        routeGroup.add(beacon);
      });

      if (stepPoints.length >= 2) {
        const pts: THREE.Vector3[] = [];
        stepPoints.forEach((p, i) => {
          pts.push(p);
          const next = stepPoints[i + 1];
          if (next) {
            const mid = new THREE.Vector3().lerpVectors(p, next, 0.5);
            mid.y = Math.max(mid.y, terrainHeight(mid.x, mid.z)) + 2.2;
            pts.push(mid);
          }
        });
        curve = new THREE.CatmullRomCurve3(pts);
        routeGroup.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(curve, 96, 0.14, 12, false),
            new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.85 }),
          ),
        );
      } else {
        curve = null;
      }
      routeTime = 0;
    };

    // Zone labels as HTML, projected each frame.
    const labelEls = Object.values(ZONES).map((z) => {
      const el = document.createElement('div');
      el.className = 'llm-topo-label';
      el.innerHTML = `<span style="background:${z.color}"></span>${z.name}`;
      labelsRef.current?.appendChild(el);
      return { el, at: new THREE.Vector3(z.coords.x, terrainHeight(z.coords.x, z.coords.z) + 4.6, z.coords.z) };
    });

    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    const HOME = { pos: camera.position.clone(), target: controls.target.clone() };
    let currentView: View = 'orbit';
    // Camera tween goal; null once reached so the user can orbit freely again.
    let goal: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
    const followPos = new THREE.Vector3();

    const setView = (next: View) => {
      currentView = next;
      if (next === 'orbit') goal = { pos: HOME.pos.clone(), target: HOME.target.clone() };
      if (next === 'top') goal = { pos: new THREE.Vector3(0.01, 64, 0.01), target: new THREE.Vector3(0, 0, 0) };
      if (next === 'side') goal = { pos: new THREE.Vector3(0, 9, 46), target: new THREE.Vector3(0, 4, 0) };
    };

    const setLayers = (l: Layers) => {
      contourGroup.visible = l.contours;
      wire.visible = l.wireframe;
      grid.visible = l.grid;
      if (labelsRef.current) labelsRef.current.style.display = l.labels ? '' : 'none';
    };

    apiRef.current = { setRoute, setView, setLayers };
    setRoute(workflowRef.current);
    setLayers(layersRef.current);

    const v = new THREE.Vector3();
    let last = clock();
    // Demo camera: a slow sway whose period equals the demo loop, so the recorded video loops seamlessly.
    const swayBase = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    swayBase.radius *= 0.86;
    const swayPos = new THREE.Vector3();

    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = clock();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const demoStart = demoStartRef.current;
      if (demoStart !== null) routeTime = ((now - demoStart) % DEMO_STEP_MS) / 1000;
      else if (playingRef.current) routeTime += dt * speedRef.current;

      controls.autoRotate = autoRotateRef.current && playingRef.current && currentView === 'orbit' && !goal;
      if (currentView === 'follow') {
        // Chase the pulse from above and behind, keeping the whole valley in view.
        followPos.copy(pulse.position).add(new THREE.Vector3(-14, 13, 16));
        camera.position.lerp(followPos, 0.04);
        controls.target.lerp(pulse.position, 0.08);
      } else if (goal) {
        camera.position.lerp(goal.pos, 0.08);
        controls.target.lerp(goal.target, 0.08);
        if (camera.position.distanceTo(goal.pos) < 0.05) goal = null;
      }
      if (demoStart !== null) {
        controls.autoRotate = false;
        const phase = ((now - demoStart) / (DEMO_STEP_MS * DEMO_SEQUENCE.length)) * Math.PI * 2;
        swayPos.setFromSphericalCoords(swayBase.radius, swayBase.phi, swayBase.theta + Math.sin(phase) * 0.22);
        camera.position.copy(controls.target).add(swayPos);
      }
      controls.update();

      const t = (routeTime % PULSE_SECONDS) / PULSE_SECONDS;
      let step = 0;
      if (curve) {
        pulse.position.copy(curve.getPoint(t));
        // Step i sits at curve point index 2i, so its parameter is 2i / (points - 1).
        step = Math.min(stepPoints.length - 1, Math.round((t * (curve.points.length - 1)) / 2));
      } else if (stepPoints[0]) {
        pulse.position.copy(stepPoints[0]).setY(stepPoints[0].y + 1 + Math.sin(t * Math.PI * 2) * 0.6);
      }
      halo.scale.setScalar(1 + Math.sin(t * Math.PI * 8) * 0.25);
      if (step !== activeStepRef.current) {
        activeStepRef.current = step;
        setActiveStep(step);
      }

      const { clientWidth: w, clientHeight: h } = mount;
      for (const { el, at } of labelEls) {
        v.copy(at).project(camera);
        el.style.transform = `translate(-50%, -50%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
        el.style.opacity = v.z < 1 ? '1' : '0';
      }

      if (compassRef.current) {
        // North is -Z. Rotate the needle by the camera's azimuth around the target.
        const az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
        compassRef.current.style.transform = `rotate(${az}rad)`;
      }

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      labelEls.forEach(({ el }) => el.remove());
      disposeGroup(routeGroup);
      disposeGroup(contourGroup);
      geo.dispose();
      grid.dispose();
      terrainMat.dispose();
      wireMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      apiRef.current = null;
    };
  }, [demo]);

  useEffect(() => {
    playingRef.current = playing;
    speedRef.current = speed;
    autoRotateRef.current = autoRotate;
  }, [playing, speed, autoRotate]);

  useEffect(() => apiRef.current?.setView(view), [view]);
  useEffect(() => apiRef.current?.setLayers(layers), [layers]);

  useEffect(() => {
    apiRef.current?.setRoute(workflow);
    activeStepRef.current = 0;
    setActiveStep(0);
  }, [workflow]);

  // Demo mode: deterministic 16 s loop for the Playwright recording.
  useEffect(() => {
    if (!demo) return;
    let shown = -1;
    const show = (i: number) => {
      const item = DEMO_SEQUENCE[i % DEMO_SEQUENCE.length];
      if (typeof item === 'string') {
        setPrompt(item);
        setWorkflow(workflowFromPrompt(item));
      } else {
        setPrompt('');
        setWorkflow(item);
      }
    };
    const start = clock();
    demoStartRef.current = start;
    let raf = 0;
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const i = Math.floor((clock() - start) / DEMO_STEP_MS);
      if (i !== shown) show((shown = i));
    };
    poll();
    (window as unknown as { __demoReady: boolean }).__demoReady = true;
    return () => {
      cancelAnimationFrame(raf);
      demoStartRef.current = null;
    };
  }, [demo]);

  function submitPrompt(e: React.FormEvent) {
    e.preventDefault();
    if (prompt.trim()) setWorkflow(workflowFromPrompt(prompt));
  }

  const hud = (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-4 sm:p-6">
      <div className="max-w-[60%] rounded-xl border border-white/10 bg-black/55 px-3 py-2 backdrop-blur-md sm:px-4 sm:py-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-sky-300">Incoming</p>
        <p className="mt-1 text-sm font-medium text-white sm:text-base">{workflow.title}</p>
        <p className="mt-0.5 hidden text-xs text-white/60 sm:line-clamp-2">{workflow.description}</p>
      </div>
      <div className="rounded-xl border border-white/10 bg-black/55 px-3 py-2 text-right backdrop-blur-md sm:px-4 sm:py-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/50">
          Saved<span className="hidden sm:inline"> vs. one big model</span>
        </p>
        <p className="mt-1 font-mono text-2xl font-semibold text-emerald-400 sm:text-4xl">−{savings}%</p>
        <p className="hidden font-mono text-[11px] text-white/50 sm:block">
          {money(routedCost)} vs {money(workflow.monolithicCost)} / 1k runs
        </p>
      </div>
    </div>
  );

  const current = workflow.steps[activeStep] ?? workflow.steps[0];
  const stepHud = current && (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 sm:p-6">
      <div
        className="mx-auto w-fit max-w-full rounded-xl border bg-black/60 px-4 py-3 backdrop-blur-md"
        style={{ borderColor: `${ZONES[current.zone].color}80` }}
      >
        <div className="flex items-center gap-3">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: ZONES[current.zone].color }} />
          <p className="font-mono text-[11px] uppercase tracking-[0.18em]" style={{ color: ZONES[current.zone].color }}>
            Step {activeStep + 1}/{workflow.steps.length} · {ZONES[current.zone].name}
          </p>
        </div>
        <p className="mt-1 text-sm font-medium text-white sm:text-base">{current.name}</p>
        <p className="font-mono text-xs text-white/60">
          {current.model} · {current.effort} · {money(current.costPer1k)}/1k
        </p>
      </div>
    </div>
  );

  const canvas = (
    <div className={`relative overflow-hidden bg-[#07090d] ${demo ? 'h-screen w-screen' : 'h-[460px] rounded-2xl border border-line sm:h-[560px]'}`}>
      <div ref={mountRef} className="absolute inset-0" />
      <div ref={labelsRef} className="pointer-events-none absolute inset-0" />
      {webglError && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/70">
          WebGL is not available in this browser, so the 3D terrain cannot be drawn.
        </p>
      )}
      {hud}
      {stepHud}
      <div className="pointer-events-none absolute bottom-24 right-3 hidden flex-col items-center gap-3 sm:flex sm:right-5">
        <div className="relative h-11 w-11 rounded-full border border-white/15 bg-black/55 backdrop-blur-md">
          <div ref={compassRef} className="absolute inset-0">
            <svg viewBox="0 0 44 44" className="h-full w-full">
              <path d="M22 6 L26 22 L22 20 L18 22 Z" fill="#ef4444" />
              <path d="M22 38 L26 22 L22 24 L18 22 Z" fill="rgba(255,255,255,0.5)" />
              <text x="22" y="5.5" textAnchor="middle" fontSize="6" fill="#fff" fontFamily="monospace">N</text>
            </svg>
          </div>
        </div>
        <div className="flex items-stretch gap-1.5 rounded-lg border border-white/10 bg-black/55 px-2 py-2 backdrop-blur-md">
          <div
            className="w-2 rounded-sm"
            style={{ background: 'linear-gradient(to top, #0f3d2e, #10b981 12%, #eab308 32%, #f97316 60%, #ef4444 85%, #fde2e2)' }}
          />
          <div className="flex flex-col justify-between font-mono text-[9px] leading-none text-white/70">
            <span>Max reasoning</span>
            <span>Frontier</span>
            <span>Balanced</span>
            <span>Ultra-light</span>
          </div>
        </div>
        <p className="font-mono text-[9px] text-white/40">Contour interval 1 · index 5</p>
      </div>
      {demo && (
        <p className="pointer-events-none absolute bottom-3 right-4 font-mono text-[11px] text-white/40">bryancio506.github.io/llm-topography</p>
      )}
    </div>
  );

  if (demo) return <div className="fixed inset-0 z-[100] bg-[#07090d]">{canvas}</div>;

  const toolbar = (
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs">
      <Group label="Playback">
        <Chip active={playing} onClick={() => setPlaying((p) => !p)} title={playing ? 'Pause' : 'Play'}>
          {playing ? '❚❚ Pause' : '▶ Play'}
        </Chip>
        {[0.5, 1, 2].map((x) => (
          <Chip key={x} active={speed === x} onClick={() => setSpeed(x)}>
            {x}×
          </Chip>
        ))}
        <Chip active={autoRotate} onClick={() => setAutoRotate((a) => !a)} title="Rotate the map slowly">
          ⟳ Rotate
        </Chip>
      </Group>
      <Group label="Camera">
        {(['orbit', 'top', 'side', 'follow'] as View[]).map((v) => (
          <Chip key={v} active={view === v} onClick={() => setView(v)}>
            {v === 'follow' ? 'Follow step' : v[0].toUpperCase() + v.slice(1)}
          </Chip>
        ))}
        <Chip
          active={false}
          onClick={() => {
            setView('orbit');
            apiRef.current?.setView('orbit');
          }}
          title="Reset camera"
        >
          ↺ Reset
        </Chip>
      </Group>
      <Group label="Layers">
        {(Object.keys(layers) as (keyof Layers)[]).map((k) => (
          <Chip key={k} active={layers[k]} onClick={() => setLayers((l) => ({ ...l, [k]: !l[k] }))}>
            {k[0].toUpperCase() + k.slice(1)}
          </Chip>
        ))}
      </Group>
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0">
        {canvas}
        {toolbar}
        <p className="mt-2 text-xs text-ink-muted">Drag to orbit · scroll or pinch to zoom · right-drag to pan.</p>
      </div>

      <aside className="flex flex-col gap-6">
        <div>
          <p className="eyebrow">Preset workflows</p>
          <div className="mt-3 flex flex-col gap-2">
            {WORKFLOWS.map((w) => (
              <button
                key={w.id}
                onClick={() => setWorkflow(w)}
                className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                  workflow.id === w.id ? 'border-accent bg-soft' : 'border-line hover:border-ink/25'
                }`}
              >
                <span className="block text-sm font-medium text-ink">{w.title}</span>
                <span className="mt-0.5 block text-xs text-ink-muted">{w.description}</span>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={submitPrompt}>
          <label htmlFor="llm-prompt" className="eyebrow">
            Or route your own prompt
          </label>
          <div className="mt-3 flex gap-2">
            <input
              id="llm-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. find the race condition in this worker"
              className="min-w-0 flex-1 rounded-xl border border-line bg-base px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
            <button type="submit" className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white">
              Route
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-muted">Runs in your browser with a keyword router. No API calls.</p>
        </form>

        <div>
          <p className="eyebrow">Route</p>
          <ol className="mt-3 space-y-2">
            {workflow.steps.map((s, i) => (
              <li
                key={i}
                className={`flex gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                  i === activeStep ? 'border-ink/25 bg-soft' : 'border-line'
                }`}
              >
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: ZONES[s.zone].color }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-ink">{s.name}</span>
                  <span className="block font-mono text-[11px] text-ink-muted">
                    {ZONES[s.zone].name} · {s.model}
                  </span>
                </span>
                <span className="font-mono text-xs text-ink-muted">{money(s.costPer1k)}</span>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="eyebrow mr-1 text-[10px]">{label}</span>
      {children}
    </div>
  );
}

function Chip({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`rounded-full border px-2.5 py-1 font-mono transition-colors ${
        active ? 'border-accent bg-accent/10 text-accent' : 'border-line text-ink-soft hover:border-ink/25 hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}
