/* =========================================================
   Ouverture 3D : la régie s'éveille dans le noir, quelques
   faders montent, un projecteur balaie la console, la caméra
   lève la tête vers la scène puis le site apparaît.
   Une seule fois par session. Sans WebGL, on passe tout de suite.
   ========================================================= */

import * as THREE from '/vendor/three.module.min.js';
import { GLTFLoader } from '/vendor/GLTFLoader.js';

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
      },
      vertexShader: `
        varying float vLong;
        varying vec3 vNormale;
        varying vec3 vVue;
        void main() {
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
        varying float vLong;
        varying vec3 vNormale;
        varying vec3 vVue;
        void main() {
          float bord = pow(abs(dot(normalize(vNormale), normalize(vVue))), 1.8);
          float fuite = smoothstep(0.0, 0.06, vLong) * (1.0 - smoothstep(0.62, 1.0, vLong));
          float a = bord * fuite * uOpacity;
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x070607, 1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070607, 0.085);

    camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.05, 30);

    /* ── Lumières ── */
    const hemi = new THREE.HemisphereLight(0x46587a, 0x050505, 0.03);
    scene.add(hemi);

    /* La lampe col-de-cygne : seule source qui projette une ombre */
    const lampe = new THREE.SpotLight(0xffc38a, 0, 6, THREE.MathUtils.degToRad(64), 0.55, 1.6);
    lampe.position.set(-0.4, 1.27, 0.04);
    lampe.target.position.set(0.04, 0.9, -0.02);
    lampe.castShadow = true;
    lampe.shadow.mapSize.set(1024, 1024);
    lampe.shadow.camera.near = 0.15;
    lampe.shadow.camera.far = 4;
    lampe.shadow.bias = -0.0015;
    lampe.shadow.normalBias = 0.012;
    lampe.shadow.radius = 4;
    scene.add(lampe, lampe.target);

    /* Contre-jour froid, très bas, pour détacher les arêtes */
    const contre = new THREE.SpotLight(0x6f8fd8, 0, 8, THREE.MathUtils.degToRad(50), 0.7, 1.4);
    contre.position.set(1.6, 2.3, -1.6);
    contre.target.position.set(-0.1, 0.9, 0.1);
    scene.add(contre, contre.target);

    /* Les deux projecteurs du fond */
    const projGauche = new THREE.SpotLight(0xffb26e, 0, 9, THREE.MathUtils.degToRad(40), 0.65, 1.3);
    projGauche.position.set(-0.9, 2.6, -2.08);
    projGauche.target.position.set(0.08, 0.88, 0.12);
    scene.add(projGauche, projGauche.target);

    const projDroit = new THREE.SpotLight(0x9ab8ff, 0, 9, THREE.MathUtils.degToRad(38), 0.7, 1.3);
    projDroit.position.set(0.9, 2.6, -2.08);
    projDroit.target.position.set(-0.32, 0.9, 0.3);
    scene.add(projDroit, projDroit.target);

    /* Faisceaux visibles */
    const faisceauChaud = creerFaisceau(0xffc48a, 4.4, 1.15);
    const faisceauFroid = creerFaisceau(0x8fb4ff, 4.4, 1.05);
    scene.add(faisceauChaud, faisceauFroid);
    const posGauche = projGauche.position.clone();
    const posDroite = projDroit.position.clone();
    const cibleBalayage = new THREE.Vector3(-1.7, 0.72, -0.2);
    const departBalayage = new THREE.Vector3(-1.7, 0.72, -0.2);
    const cibleChaude = new THREE.Vector3(0.08, 0.88, 0.12);
    const cibleFroide = new THREE.Vector3(-0.32, 0.9, 0.3);
    const direction = new THREE.Vector3();
    const bas = new THREE.Vector3(0, -1, 0);

    const gltf = await new GLTFLoader().loadAsync('/assets/regie/regie.glb');
    const model = gltf.scene;
    scene.add(model);

    /* Ombres : tout reçoit, tout projette sauf le sol (qui reçoit seulement) */
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.receiveShadow = true;
      obj.castShadow = obj.name !== 'Sol';
    });

    /* ── Matériaux et objets animés ── */
    const mats = new Map();
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        if (m && m.name && !mats.has(m.name)) mats.set(m.name, m);
      }
    });
    const capMats = Object.keys(COULEURS).map((nom) => ({ nom, mat: mats.get(`Cap_${nom}`) }));
    const barMats = [...mats.entries()]
      .filter(([nom]) => nom.startsWith('Ecran_Barre_'))
      .map(([, mat]) => mat);
    const ledMat = mats.get('Led_Blanc');
    const ecranMat = mats.get('Ecran');
    const lentilleMat = mats.get('Lentille');
    if (lentilleMat) {
      lentilleMat.emissive.set(0xffc48a);
      lentilleMat.emissiveIntensity = 0.15;
    }
    if (ecranMat) ecranMat.emissiveIntensity = 0.25;
    if (ledMat) ledMat.emissiveIntensity = 0.4;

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
    const camDepart = new THREE.Vector3(0.68, 1.24, 1.02);
    const camArrivee = new THREE.Vector3(0.1, 1.15, 2.4);
    const cibleDepart = new THREE.Vector3(-0.03, 0.95, 0.02);
    const cibleArrivee = new THREE.Vector3(0, 2.35, -1.2);
    const cible = new THREE.Vector3();

    const rendre = (t) => {
      /* La lampe s'allume doucement */
      lampe.intensity = 4.2 * doux((t - 0.05) / 1.0);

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
        mat.emissiveIntensity = ALLUMEES.has(nom) ? 0.18 + niveau * 1.25 : 0.06;
      }

      /* Écran : les barres s'allument en cascade, sans scintillement */
      barMats.forEach((mat, i) => {
        const d = 0.35 + (i % 7) * 0.08 + Math.floor(i / 7) * 0.2;
        const p = doux((t - d) / 0.45);
        mat.emissiveIntensity = 0.12 + p * 1.15;
      });
      if (ecranMat) ecranMat.emissiveIntensity = 0.2 + 0.45 * doux((t - 0.2) / 1.4);
      if (ledMat) ledMat.emissiveIntensity = 0.4 + 0.9 * doux(t / 1.5);

      /* La salle s'allume : le faisceau chaud balaie vers la console */
      const salle = doux((t - 2.35) / 0.8);
      const balayage = ease((t - 2.3) / 1.2);
      cibleBalayage.lerpVectors(departBalayage, cibleChaude, balayage);
      projGauche.target.position.copy(cibleBalayage);
      projGauche.intensity = 16 * salle;
      projDroit.intensity = 11 * doux((t - 2.6) / 0.85);
      contre.intensity = 3.2 * doux((t - 2.2) / 1.5);
      hemi.intensity = 0.03 + 0.16 * salle;
      if (lentilleMat) lentilleMat.emissiveIntensity = 0.15 + 6 * salle;

      /* Faisceaux : orientés vers leur cible, opacité pilotée par la salle */
      direction.copy(cibleBalayage).sub(posGauche);
      faisceauChaud.position.copy(posGauche);
      faisceauChaud.quaternion.setFromUnitVectors(bas, direction.clone().normalize());
      faisceauChaud.material.uniforms.uOpacity.value = 0.62 * salle;

      direction.copy(cibleFroide).sub(posDroite);
      faisceauFroid.position.copy(posDroite);
      faisceauFroid.quaternion.setFromUnitVectors(bas, direction.clone().normalize());
      faisceauFroid.material.uniforms.uOpacity.value = 0.32 * doux((t - 2.6) / 0.85);

      /* La caméra lève la tête vers les projecteurs */
      const levee = ease((t - 2.55) / 1.35);
      camera.position.lerpVectors(camDepart, camArrivee, levee);
      cible.lerpVectors(cibleDepart, cibleArrivee, levee);
      camera.lookAt(cible);
      camera.fov = 36 + 4 * levee;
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
      renderer.render(scene, camera);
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
    renderer.render(scene, camera);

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
