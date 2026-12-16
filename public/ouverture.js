/* =========================================================
   Ouverture 3D : la régie s'éveille dans le noir, quelques
   faders montent, un projecteur balaie la console, la caméra
   lève la tête vers la scène puis le site apparaît.
   Une seule fois par session. Sans WebGL, on passe tout de suite.
   ========================================================= */

import * as THREE from '/vendor/three.module.min.js';
import { GLTFLoader } from '/vendor/GLTFLoader.js';
import { mergeGeometries } from '/vendor/BufferGeometryUtils.js';
import { EffectComposer } from '/vendor/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '/vendor/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '/vendor/postprocessing/OutputPass.js';

const root = document.documentElement;
const voile = document.getElementById('ouverture');
const canvas = voile ? voile.querySelector('canvas') : null;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const DUREE = 4.95;
const DEBUT_VOILE = 4.0;
const COULEURS = {
  Rouge: 0xe6362b,
  Ambre: 0xffb347,
  Vert: 0xb7e3a1,
  Cyan: 0x7ad7ff,
  Violet: 0xb79cff,
  Rose: 0xff6fa5,
};
const ALLUMEES = new Set(['Rouge', 'Ambre']);

function terminer() {
  root.classList.remove('ouverture-en-cours', 'ouverture-levee');
  try {
    sessionStorage.setItem('ouverture', '1');
  } catch {}
}

function fermer(vite = false) {
  if (!voile) return terminer();
  voile.classList.add('est-prete');
  if (vite) voile.style.transitionDuration = '0.18s';
  root.classList.add('ouverture-levee');
  window.setTimeout(terminer, vite ? 200 : 780);
}

if (!voile || !canvas || !root.classList.contains('ouverture-en-cours') || reduceMotion.matches) {
  if (root.classList.contains('ouverture-en-cours')) terminer();
} else {
  demarrer();
}

async function demarrer() {
  let renderer;
  let scene;
  let camera;
  let composer;
  const barre = voile.querySelector('.ouverture__barre');
  const majChargement = (p) => {
    if (barre) barre.style.transform = `scaleX(${Math.min(1, Math.max(0.06, p)).toFixed(3)})`;
  };
  let raf = 0;
  let fini = false;
  let echeance = window.setTimeout(() => finir(true), 9000);

  const horloge = { t0: 0, t: 0 };
  const ease = (x) => {
    const v = Math.min(1, Math.max(0, x));
    return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
  };
  const doux = (x) => {
    const v = Math.min(1, Math.max(0, x));
    return v * v * (3 - 2 * v);
  };

  const disposer = () => {
    window.clearTimeout(echeance);
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onKey);
    if (voile) voile.removeEventListener('click', onSaut);
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss?.();
    }
  };

  function finir(vite = false) {
    if (fini) return;
    fini = true;
    fermer(vite);
    window.setTimeout(disposer, vite ? 220 : 820);
  }

  const onSaut = () => finir(true);
  const onKey = (event) => {
    if (event.key === 'Escape' || event.key === ' ' || event.key === 'Enter') finir(true);
  };

  function onResize() {
    if (!renderer || !camera) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /* Faisceau additif : un cône dont l'opacité s'estompe vers le bas et sur les bords */
  function creerFaisceau(couleur, longueur, rayon) {
    const geo = new THREE.ConeGeometry(rayon, longueur, 40, 1, true);
    geo.translate(0, -longueur / 2, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(couleur) },
        uOpacity: { value: 0 },
        uTemps: { value: 0 },
      },
      vertexShader: `
        varying float vLong;
        varying vec3 vNormale;
        varying vec3 vVue;
        varying vec3 vLocal;
        void main() {
          vLocal = position;
          vLong = clamp(-position.y / ${longueur.toFixed(3)}, 0.0, 1.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormale = normalize(normalMatrix * normal);
          vVue = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTemps;
        varying float vLong;
        varying vec3 vNormale;
        varying vec3 vVue;
        varying vec3 vLocal;
        void main() {
          float bord = pow(abs(dot(normalize(vNormale), normalize(vVue))), 2.4);
          float fuite = smoothstep(0.02, 0.16, vLong) * (1.0 - smoothstep(0.58, 1.0, vLong));
          float poussiere = 0.78 + 0.22 * sin(vLocal.y * 9.0 + sin(vLocal.x * 6.0) * 1.7 + uTemps * 0.6) * sin(vLocal.z * 5.0 + uTemps * 0.3);
          float a = bord * fuite * poussiere * uOpacity;
          gl_FragColor = vec4(uColor * a, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    return mesh;
  }

  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setClearColor(0x070607, 1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070607, 0.065);

    camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.05, 30);

    /* Environnement sombre : de quoi réfléchir un peu pour le chrome et le métal */
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x040405);
    const salleEnv = new THREE.Mesh(
      new THREE.BoxGeometry(12, 8, 12),
      new THREE.MeshBasicMaterial({ color: 0x0a0b0e, side: THREE.BackSide })
    );
    envScene.add(salleEnv);
    const panneauEnv = (r, v, b, position, rotation, largeur, hauteur) => {
      const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      mat.color.setRGB(r, v, b);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(largeur, hauteur), mat);
      mesh.position.set(...position);
      mesh.rotation.set(...rotation);
      envScene.add(mesh);
    };
    panneauEnv(1.7, 1.05, 0.55, [-2.4, 2.4, 1.6], [0.9, 0, 0.5], 2.4, 1.4);
    panneauEnv(0.22, 0.36, 0.8, [2.8, 2.0, -1.6], [0.8, 0, -0.6], 2.2, 1.6);
    panneauEnv(0.8, 0.14, 0.08, [-1.8, 0.5, -3.4], [1.3, 0, 0.2], 1.8, 0.5);
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();

    /* Bloom doux : les sources chaudes débordent un peu, sans halo dessiné */
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    composer.setSize(window.innerWidth, window.innerHeight);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.3, 0.55, 0.84);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    /* ── Lumières ── */
    const hemi = new THREE.HemisphereLight(0x46587a, 0x050505, 0.02);
    scene.add(hemi);

    /* La lampe col-de-cygne : seule source qui projette une ombre */
    const lampe = new THREE.SpotLight(0xffb066, 0, 4.5, THREE.MathUtils.degToRad(58), 0.7, 2);
    lampe.position.set(-0.4, 1.27, 0.04);
    lampe.target.position.set(0.04, 0.9, -0.02);
    lampe.castShadow = true;
    lampe.shadow.mapSize.set(2048, 2048);
    lampe.shadow.camera.near = 0.15;
    lampe.shadow.camera.far = 4;
    lampe.shadow.bias = -0.0006;
    lampe.shadow.normalBias = 0.02;
    lampe.shadow.radius = 5;
    scene.add(lampe, lampe.target);

    /* Contre-jour froid, très bas, pour détacher les arêtes */
    const contre = new THREE.SpotLight(0x6f8fd8, 0, 8, THREE.MathUtils.degToRad(50), 0.75, 2);
    contre.position.set(1.6, 2.3, -1.6);
    contre.target.position.set(-0.1, 0.9, 0.1);
    scene.add(contre, contre.target);

    /* Les deux projecteurs du fond */
    const projGauche = new THREE.SpotLight(0xffb066, 0, 11, THREE.MathUtils.degToRad(25), 0.8, 2);
    projGauche.castShadow = true;
    projGauche.shadow.mapSize.set(1024, 1024);
    projGauche.shadow.camera.near = 0.5;
    projGauche.shadow.camera.far = 12;
    projGauche.shadow.bias = -0.002;
    projGauche.shadow.normalBias = 0.02;
    projGauche.shadow.radius = 4;
    projGauche.position.set(-0.9, 2.6, -2.08);
    projGauche.target.position.set(0.08, 0.88, 0.12);
    scene.add(projGauche, projGauche.target);

    const projDroit = new THREE.SpotLight(0x86aaff, 0, 11, THREE.MathUtils.degToRad(24), 0.85, 2);
    projDroit.position.set(0.9, 2.6, -2.08);
    projDroit.target.position.set(-0.32, 0.9, 0.3);
    scene.add(projDroit, projDroit.target);

    /* Faisceaux visibles */
    const faisceauChaud = creerFaisceau(0xffb878, 4.2, 0.95);
    const faisceauFroid = creerFaisceau(0x8fb4ff, 4.2, 0.85);
    scene.add(faisceauChaud, faisceauFroid);
    const posGauche = projGauche.position.clone();
    const posDroite = projDroit.position.clone();
    const cibleBalayage = new THREE.Vector3(-1.7, 0.72, -0.2);
    const departBalayage = new THREE.Vector3(-1.7, 0.72, -0.2);
    const cibleChaude = new THREE.Vector3(0.08, 0.88, 0.12);
    const cibleFroide = new THREE.Vector3(-0.32, 0.9, 0.3);
    const direction = new THREE.Vector3();
    const bas = new THREE.Vector3(0, -1, 0);

    /* ── Brume : bancs de brouillard au sol et poussière en suspension ── */
    const BRUIT_GLSL = `
      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float bruit(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
    `;
    const bancs = [];
    const creerBanc = (hauteur, base, teinte, echelle, largeur, profondeur) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTemps: { value: 0 },
          uOpacite: { value: 0 },
          uCouleur: { value: new THREE.Color(teinte) },
          uEchelle: { value: echelle },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTemps;
          uniform float uOpacite;
          uniform vec3 uCouleur;
          uniform float uEchelle;
          varying vec2 vUv;
          ${BRUIT_GLSL}
          void main() {
            vec2 p = vUv * uEchelle;
            float n = bruit(p + vec2(uTemps * 0.035, uTemps * 0.018));
            n = 0.58 * n + 0.3 * bruit(p * 2.1 - vec2(uTemps * 0.022, 0.0));
            float bord = smoothstep(0.0, 0.24, vUv.x) * smoothstep(0.0, 0.24, 1.0 - vUv.x)
              * smoothstep(0.0, 0.24, vUv.y) * smoothstep(0.0, 0.24, 1.0 - vUv.y);
            float a = smoothstep(0.34, 0.88, n) * bord * uOpacite;
            gl_FragColor = vec4(uCouleur * a, a);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(largeur, profondeur), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(0, hauteur, 0.2);
      mesh.renderOrder = 5;
      scene.add(mesh);
      bancs.push({ mat, base });
    };
    creerBanc(0.07, 0.3, 0x40372e, 2.4, 7.5, 5.5);
    creerBanc(0.24, 0.24, 0x352d27, 1.9, 7.0, 5.0);
    creerBanc(0.5, 0.17, 0x2a2420, 1.4, 6.5, 4.5);
    creerBanc(0.92, 0.09, 0x24201d, 1.1, 6.0, 4.0);

    const NB_POUSSIERE = 220;
    const posPoussiere = new Float32Array(NB_POUSSIERE * 3);
    const phasePoussiere = new Float32Array(NB_POUSSIERE);
    for (let i = 0; i < NB_POUSSIERE; i++) {
      posPoussiere[i * 3] = (Math.random() * 2 - 1) * 1.9;
      posPoussiere[i * 3 + 1] = 0.12 + Math.random() * 2.5;
      posPoussiere[i * 3 + 2] = -2.6 + Math.random() * 4.2;
      phasePoussiere[i] = Math.random();
    }
    const geoPoussiere = new THREE.BufferGeometry();
    geoPoussiere.setAttribute('position', new THREE.BufferAttribute(posPoussiere, 3));
    geoPoussiere.setAttribute('phase', new THREE.BufferAttribute(phasePoussiere, 1));
    const matPoussiere = new THREE.ShaderMaterial({
      uniforms: {
        uTemps: { value: 0 },
        uOpacite: { value: 0 },
        uPixel: { value: renderer.getPixelRatio() },
        uCouleur: { value: new THREE.Color(0xffc48a) },
      },
      vertexShader: `
        attribute float phase;
        uniform float uTemps;
        uniform float uPixel;
        varying float vPhase;
        void main() {
          vPhase = phase;
          vec3 p = position;
          p.y += sin(uTemps * 0.24 + phase * 6.283) * 0.17;
          p.x += sin(uTemps * 0.16 + phase * 11.0) * 0.12;
          p.z += cos(uTemps * 0.19 + phase * 7.0) * 0.1;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (16.0 * uPixel) / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uOpacite;
        uniform vec3 uCouleur;
        varying float vPhase;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d) * uOpacite * (0.3 + 0.7 * fract(vPhase * 7.3));
          gl_FragColor = vec4(uCouleur * a, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const poussiere = new THREE.Points(geoPoussiere, matPoussiere);
    poussiere.frustumCulled = false;
    scene.add(poussiere);

    const gltf = await new Promise((resolve, reject) => {
      new GLTFLoader().load(
        '/assets/regie/regie.glb',
        resolve,
        (evt) => {
          if (evt.total > 0) majChargement(0.06 + 0.86 * (evt.loaded / evt.total));
        },
        reject
      );
    });
    majChargement(0.94);
    const model = gltf.scene;
    scene.add(model);
    model.updateMatrixWorld(true);

    /* Fusion des meshes statiques par matériau : 539 objets -> une trentaine de lots */
    const lots = new Map();
    const aFusionner = [];
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      if (/^Fader_\d+_(Base|Cap|Repere)$/.test(obj.name)) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat) return;
      const cle = mat.name || mat.uuid;
      if (!lots.has(cle)) lots.set(cle, { mat, geometries: [] });
      let g = obj.geometry.clone();
      if (g.index) {
        const nonIndexe = g.toNonIndexed();
        g.dispose();
        g = nonIndexe;
      }
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal') g.deleteAttribute(attr);
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(obj.matrixWorld);
      lots.get(cle).geometries.push(g);
      aFusionner.push(obj);
    });
    for (const obj of aFusionner) {
      obj.parent?.remove(obj);
      obj.geometry.dispose();
    }
    const statique = new THREE.Group();
    statique.name = 'RegieStatique';
    for (const { mat, geometries } of lots.values()) {
      const geo = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, mat);
      if (geometries.length > 1) for (const g of geometries) g.dispose();
      statique.add(mesh);
    }
    scene.add(statique);
    const racines = [model, statique];

    /* Ombres : tout reçoit, tout projette sauf le sol (qui reçoit seulement) */
    for (const racine of racines) {
      racine.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.receiveShadow = true;
        obj.castShadow = obj.name !== 'Sol' && obj.material?.name !== 'Sol';
      });
    }

    /* Projection de boîte pour plaquer la texture d'usure sur tout le matériel */
    const uvDeBoite = (geometrie, echelle) => {
      const pos = geometrie.attributes.position;
      const nor = geometrie.attributes.normal;
      if (!pos || !nor) return;
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        const nx = Math.abs(nor.getX(i));
        const ny = Math.abs(nor.getY(i));
        const nz = Math.abs(nor.getZ(i));
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        let u;
        let v;
        if (ny >= nx && ny >= nz) {
          u = x;
          v = z;
        } else if (nx >= nz) {
          u = z;
          v = y;
        } else {
          u = x;
          v = y;
        }
        uv[i * 2] = u * echelle;
        uv[i * 2 + 1] = v * echelle;
      }
      geometrie.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    };
    for (const racine of racines) {
      racine.traverse((obj) => {
        if (!obj.isMesh) return;
        uvDeBoite(obj.geometry, 1.35);
        obj.geometry.getAttribute('uv').needsUpdate = true;
      });
    }

    const usure = await new THREE.TextureLoader().loadAsync('/assets/regie/usure.png');
    usure.wrapS = THREE.RepeatWrapping;
    usure.wrapT = THREE.RepeatWrapping;
    usure.colorSpace = THREE.NoColorSpace;
    usure.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const MATIERES_USEES = new Set(['Plaque', 'Corps', 'Metal', 'Case', 'Chrome', 'Caoutchouc', 'Sol', 'Gaffer']);
    const appliquerUsure = () => {
      for (const [nom, mat] of mats) {
        const cap = nom.startsWith('Cap_');
        if (!MATIERES_USEES.has(nom) && !cap) continue;
        mat.roughnessMap = usure;
        mat.bumpMap = usure;
        mat.bumpScale = cap ? 0.006 : 0.022;
        mat.envMapIntensity = cap ? 0.9 : 0.65;
        mat.needsUpdate = true;
      }
    };

    /* ── Matériaux et objets animés ── */
    const mats = new Map();
    for (const racine of racines) {
      racine.traverse((obj) => {
        if (!obj.isMesh) return;
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) {
          if (m && m.name && !mats.has(m.name)) mats.set(m.name, m);
        }
      });
    }
    const capMats = Object.keys(COULEURS).map((nom) => ({ nom, mat: mats.get(`Cap_${nom}`) }));
    const barMats = [...mats.entries()]
      .filter(([nom]) => nom.startsWith('Ecran_Barre_'))
      .map(([, mat]) => mat);
    const ledMat = mats.get('Led_Blanc');
    const ecranMat = mats.get('Ecran');
    const lentilleMat = mats.get('Lentille');

    appliquerUsure();
    /* Les ombres sont figées : seuls quelques faders bougent de quelques centimètres */
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;

    const faders = [];
    for (let i = 1; i <= 10; i++) {
      const prefix = `Fader_${String(i).padStart(2, '0')}_`;
      const parts = ['Base', 'Cap', 'Repere']
        .map((suffix) => model.getObjectByName(prefix + suffix))
        .filter(Boolean);
      if (!parts.length) continue;
      const depart = parts[0].position.z;
      faders.push({
        numero: i,
        parts,
        depart,
        montee: 0.1 + (i % 3) * 0.025,
        // Trois faders montent d'abord, le reste suit par groupes
        delai: [0.65, 1.0, 1.35][i % 3] + Math.floor((i - 1) / 3) * 0.08,
        duree: 0.85,
        couleur: capMats[(i - 1) % capMats.length]?.nom,
      });
    }

    /* ── Caméra : plan serré sur la régie, puis lever de tête vers la scène ── */
    const camDepart = new THREE.Vector3(0.56, 1.1, 0.82);
    const camArrivee = new THREE.Vector3(0.05, 1.08, 2.3);
    const cibleDepart = new THREE.Vector3(-0.02, 0.94, 0.05);
    const cibleArrivee = new THREE.Vector3(0, 2.32, -1.25);
    const cible = new THREE.Vector3();

    const rendre = (t) => {
      /* La lampe s'allume doucement */
      const lampeNiveau = doux((t - 0.05) / 1.0);
      lampe.intensity = 6.0 * lampeNiveau;

      /* Faders : montée calme, plus lente que la lumière */
      const niveaux = new Map();
      for (const fader of faders) {
        const p = ease((t - fader.delai) / fader.duree);
        const z = fader.depart - fader.montee * p;
        for (const part of fader.parts) part.position.z = z;
        if (fader.couleur) {
          niveaux.set(fader.couleur, Math.max(niveaux.get(fader.couleur) || 0, p));
        }
      }
      for (const { nom, mat } of capMats) {
        if (!mat) continue;
        const niveau = niveaux.get(nom) || 0;
        /* Seuls le rouge et l'ambre s'allument ; les autres restent sourds */
        if (mat.emissive) mat.emissive.setHex(COULEURS[nom]);
        mat.emissiveIntensity = ALLUMEES.has(nom) ? 0.1 + niveau * 0.85 : 0.03;
      }

      /* Écran : les barres s'allument en cascade, sans scintillement */
      barMats.forEach((mat, i) => {
        const d = 0.35 + (i % 7) * 0.08 + Math.floor(i / 7) * 0.2;
        const p = doux((t - d) / 0.45);
        mat.emissiveIntensity = 0.06 + p * 0.95;
      });
      if (ecranMat) ecranMat.emissiveIntensity = 0.12 + 0.22 * doux((t - 0.2) / 1.4);
      if (ledMat) ledMat.emissiveIntensity = 0.15 + 0.7 * doux(t / 1.5);

      /* La salle s'allume : le faisceau chaud balaie vers la console */
      const salle = doux((t - 2.35) / 0.8);
      const balayage = ease((t - 2.3) / 1.2);
      cibleBalayage.lerpVectors(departBalayage, cibleChaude, balayage);
      projGauche.target.position.copy(cibleBalayage);
      projGauche.intensity = 70 * salle;
      projDroit.intensity = 50 * doux((t - 2.6) / 0.85);
      contre.intensity = 9 * doux((t - 2.2) / 1.5);
      hemi.intensity = 0.02 + 0.08 * salle;
      if (lentilleMat) lentilleMat.emissiveIntensity = 0.1 + 2.0 * salle;

      /* Faisceaux : orientés vers leur cible, opacité pilotée par la salle */
      direction.copy(cibleBalayage).sub(posGauche);
      faisceauChaud.position.copy(posGauche);
      faisceauChaud.quaternion.setFromUnitVectors(bas, direction.clone().normalize());
      faisceauChaud.material.uniforms.uOpacity.value = 0.2 * salle;

      direction.copy(cibleFroide).sub(posDroite);
      faisceauFroid.position.copy(posDroite);
      faisceauFroid.quaternion.setFromUnitVectors(bas, direction.clone().normalize());
      faisceauFroid.material.uniforms.uOpacity.value = 0.1 * doux((t - 2.6) / 0.85);

      /* Brume et poussière : montent avec la lampe puis avec la salle */
      const ambiance = Math.max(lampeNiveau * 0.5, salle);
      for (const { mat, base } of bancs) {
        mat.uniforms.uTemps.value = t;
        mat.uniforms.uOpacite.value = base * (0.28 + 0.72 * ambiance);
      }
      matPoussiere.uniforms.uTemps.value = t;
      matPoussiere.uniforms.uOpacite.value = 0.1 + 0.45 * ambiance;
      faisceauChaud.material.uniforms.uTemps.value = t;
      faisceauFroid.material.uniforms.uTemps.value = t;

      /* La caméra lève la tête vers les projecteurs */
      const levee = ease((t - 2.55) / 1.35);
      camera.position.lerpVectors(camDepart, camArrivee, levee);
      cible.lerpVectors(cibleDepart, cibleArrivee, levee);
      camera.lookAt(cible);
      camera.fov = 34 + 4 * levee;
      camera.updateProjectionMatrix();

      /* Le voile s'ouvre une fois la salle allumée */
      if (t > DEBUT_VOILE && !root.classList.contains('ouverture-levee')) {
        root.classList.add('ouverture-levee');
      }
    };

    const boucle = (maintenant) => {
      if (fini) return;
      if (!horloge.t0) horloge.t0 = maintenant;
      horloge.t = (maintenant - horloge.t0) / 1000;
      rendre(Math.min(horloge.t, DUREE));
      composer.render();
      if (horloge.t >= DUREE) {
        fini = true;
        window.clearTimeout(echeance);
        echeance = window.setTimeout(() => {
          terminer();
          disposer();
        }, 760);
        return;
      }
      raf = requestAnimationFrame(boucle);
    };

    /* Premier rendu statique pour éviter tout flash */
    camera.position.copy(camDepart);
    camera.lookAt(cibleDepart);
    rendre(0);
    composer.render();
    majChargement(1);
    voile.classList.add('est-prete');

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    voile.addEventListener('click', onSaut);
    raf = requestAnimationFrame(boucle);
  } catch (error) {
    console.warn('Ouverture 3D indisponible', error);
    window.clearTimeout(echeance);
    finir(true);
  }
}
