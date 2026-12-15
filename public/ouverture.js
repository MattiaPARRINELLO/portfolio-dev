/* =========================================================
   Ouverture 3D : la régie s'éveille, les faders montent,
   la salle s'allume, la caméra lève la tête vers le site.
   Une seule fois par session. Sans WebGL, on passe tout de suite.
   ========================================================= */

import * as THREE from '/vendor/three.module.min.js';
import { GLTFLoader } from '/vendor/GLTFLoader.js';

const root = document.documentElement;
const voile = document.getElementById('ouverture');
const canvas = voile ? voile.querySelector('canvas') : null;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const DUREE = 4.6;
const COULEURS = {
  Rouge: 0xe6362b,
  Ambre: 0xffb347,
  Vert: 0xb7e3a1,
  Cyan: 0x7ad7ff,
  Violet: 0xb79cff,
  Rose: 0xff6fa5,
};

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
  window.setTimeout(terminer, vite ? 200 : 750);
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
  let echeance = window.setTimeout(() => finir(true), 8000);

  const horloge = { t: 0 };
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
    window.setTimeout(disposer, vite ? 220 : 800);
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

  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.setClearColor(0x070607, 1);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070607, 0.1);

    camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.05, 30);

    /* ── Lumières de la scène ── */
    const hemi = new THREE.HemisphereLight(0x50648a, 0x050505, 0.05);
    scene.add(hemi);

    const lampe = new THREE.SpotLight(0xffc48a, 0, 7, THREE.MathUtils.degToRad(72), 0.55, 1.6);
    lampe.position.set(-0.4, 1.26, 0.04);
    lampe.target.position.set(0.05, 0.9, -0.02);
    scene.add(lampe, lampe.target);

    const trussChaud = new THREE.SpotLight(0xffb070, 0, 10, THREE.MathUtils.degToRad(42), 0.6, 1.3);
    trussChaud.position.set(-0.9, 2.55, -2.05);
    trussChaud.target.position.set(0.2, 0.7, 0.25);
    scene.add(trussChaud, trussChaud.target);

    const trussFroid = new THREE.SpotLight(0x86aaff, 0, 10, THREE.MathUtils.degToRad(42), 0.6, 1.3);
    trussFroid.position.set(0.9, 2.55, -2.05);
    trussFroid.target.position.set(-0.2, 0.7, 0.25);
    scene.add(trussFroid, trussFroid.target);

    const lavande = new THREE.PointLight(0x9a5cff, 0, 6, 2);
    lavande.position.set(-0.5, 1.05, -0.25);
    scene.add(lavande);

    const lueurs = [
      new THREE.PointLight(COULEURS.Rouge, 0, 1.4, 2),
      new THREE.PointLight(COULEURS.Ambre, 0, 1.4, 2),
      new THREE.PointLight(COULEURS.Vert, 0, 1.4, 2),
      new THREE.PointLight(COULEURS.Cyan, 0, 1.4, 2),
      new THREE.PointLight(COULEURS.Violet, 0, 1.4, 2),
      new THREE.PointLight(COULEURS.Rose, 0, 1.4, 2),
    ];
    lueurs.forEach((l, i) => {
      l.position.set(-0.45 + i * 0.13, 1.02, -0.05 + (i % 2) * 0.1);
      scene.add(l);
    });

    const gltf = await new GLTFLoader().loadAsync('/assets/regie/regie.glb');
    const model = gltf.scene;
    scene.add(model);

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
    const baseEmissive = (mat) => (mat ? mat.emissiveIntensity || 1 : 0);
    if (lentilleMat) {
      lentilleMat.emissive.set(0xffc48a);
      lentilleMat.emissiveIntensity = 0.25;
    }
    if (ecranMat) ecranMat.emissiveIntensity = 0.35;
    if (ledMat) ledMat.emissiveIntensity = 0.5;

    const faders = [];
    for (let i = 1; i <= 10; i++) {
      const prefix = `Fader_${String(i).padStart(2, '0')}_`;
      const parts = ['Base', 'Cap', 'Repere']
        .map((suffix) => model.getObjectByName(prefix + suffix))
        .filter(Boolean);
      if (!parts.length) continue;
      const depart = parts[0].position.z;
      faders.push({
        parts,
        depart,
        montee: 0.11 + (i % 3) * 0.025,
        delai: 0.18 + (i - 1) * 0.115,
        duree: 0.8,
        couleur: capMats[(i - 1) % capMats.length]?.nom,
      });
    }
    const repereZ = (fader) => fader.depart - fader.montee;

    /* ── Caméra : deux cadrages, régie puis lever de tête ── */
    const camDepart = new THREE.Vector3(0.62, 1.34, 1.12);
    const camArrivee = new THREE.Vector3(0.2, 1.5, 2.05);
    const cibleDepart = new THREE.Vector3(-0.02, 0.94, 0.02);
    const cibleArrivee = new THREE.Vector3(0.05, 2.35, -2.1);

    const fleche = new THREE.Vector3();
    const cible = new THREE.Vector3();

    const rendre = (t) => {
      /* Lampe col-de-cygne : s'allume doucement */
      lampe.intensity = 5.5 * doux((t - 0.05) / 0.8);

      /* Faders : montée en vagues, avec un léger rebond */
      const niveaux = new Map();
      for (const fader of faders) {
        const p = ease((t - fader.delai) / fader.duree);
        const z = fader.depart + (repereZ(fader) - fader.depart) * p;
        for (const part of fader.parts) part.position.z = z;
        if (fader.couleur) {
          niveaux.set(fader.couleur, Math.max(niveaux.get(fader.couleur) || 0, p));
        }
      }
      let moyenne = 0;
      for (const { nom, mat } of capMats) {
        const niveau = niveaux.get(nom) || 0;
        moyenne += niveau;
        if (mat) {
          mat.emissiveIntensity = 0.3 + niveau * 2.6;
          if (!mat.userData.emis) mat.userData.emis = baseEmissive(mat);
        }
      }
      moyenne /= capMats.length || 1;
      lueurs.forEach((l, i) => {
        const nom = Object.keys(COULEURS)[i];
        l.intensity = 0.35 * (niveaux.get(nom) || 0);
      });

      /* Écran : les barres s'allument en cascade */
      barMats.forEach((mat, i) => {
        const d = 0.2 + (i % 7) * 0.075 + Math.floor(i / 7) * 0.18;
        const p = doux((t - d) / 0.35);
        const scintille = 0.85 + 0.15 * Math.sin(t * 9 + i * 1.7);
        mat.emissiveIntensity = (0.15 + p * 2.2) * scintille;
      });

      if (ecranMat) ecranMat.emissiveIntensity = 0.25 + 0.75 * doux((t - 0.1) / 1.2);
      if (ledMat) ledMat.emissiveIntensity = 0.5 + 1.4 * doux(t / 1.2);

      /* La salle s'allume */
      const salle = doux((t - 2.5) / 0.75);
      trussChaud.intensity = 26 * salle;
      trussFroid.intensity = 24 * salle;
      lavande.intensity = 5 * salle;
      hemi.intensity = 0.05 + 0.32 * salle;
      if (lentilleMat) lentilleMat.emissiveIntensity = 0.25 + 5 * salle;

      /* La caméra lève la tête */
      const levee = ease((t - 2.45) / 1.9);
      camera.position.lerpVectors(camDepart, camArrivee, levee);
      cible.lerpVectors(cibleDepart, cibleArrivee, levee);
      camera.lookAt(cible);
      camera.fov = 38 + 8 * levee;
      camera.updateProjectionMatrix();

      /* On ouvre le voile avant la fin pour laisser voir le site */
      if (t > 3.62 && !root.classList.contains('ouverture-levee')) {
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
        }, 720);
        return;
      }
      raf = requestAnimationFrame(boucle);
    };

    /* Un premier rendu statique avant d'éviter tout flash */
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
