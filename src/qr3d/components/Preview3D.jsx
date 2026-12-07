import { useEffect, useRef, useState } from 'react';

// Aperçu 3D orbitable. three.js est chargé en import dynamique : la page
// carte de visite ne paie rien pour la 3D, et cette page ne le charge
// qu'une fois le premier modèle calculé.

export default function Preview3D({ parts, colors, size }) {
  const hostRef = useRef(null);
  const engineRef = useRef(null);
  const [state, setState] = useState('chargement');

  // Montage unique du moteur.
  useEffect(() => {
    let disposed = false;
    const host = hostRef.current;
    if (!host) return;

    (async () => {
      try {
        const THREE = await import('three');
        const { OrbitControls } = await import(
          'three/addons/controls/OrbitControls.js'
        );
        if (disposed) return;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#e2e8f0');

        const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 4000);
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        host.appendChild(renderer.domElement);
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;

        // Éclairage rasant : c'est lui qui donne à voir le relief.
        scene.add(new THREE.AmbientLight(0xffffff, 1.5));
        const key = new THREE.DirectionalLight(0xffffff, 2.2);
        key.position.set(-1, -1.4, 2.4);
        scene.add(key);
        const fill = new THREE.DirectionalLight(0xffffff, 0.7);
        fill.position.set(2, 1.5, 1);
        scene.add(fill);

        const group = new THREE.Group();
        scene.add(group);

        // Rayon de la sphère englobant la pièce, tenu à jour par l'effet
        // qui construit la scène.
        const cadrage = { rayon: 50 };

        // Cadrage calculé, et non reculé « à vue » : une plaque allongée
        // par une bande de texte doit entrer dans le champ aussi bien
        // qu'un carré, quelle que soit la forme du volet.
        const fit = () => {
          const vFov = (camera.fov * Math.PI) / 180;
          const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
          const distance = (cadrage.rayon / Math.sin(Math.min(vFov, hFov) / 2)) * 1.08;
          // Trois quarts plongeant : assez haut pour lire le code, assez
          // oblique pour que le relief se voie.
          const direction = new THREE.Vector3(0.08, -0.62, 0.78).normalize();
          camera.position.copy(direction.multiplyScalar(distance));
          camera.up.set(0, 0, 1); // Z vers le haut, comme sur le plateau
          camera.lookAt(0, 0, 0);
          controls.target.set(0, 0, 0);
          controls.update();
        };

        const resize = () => {
          const w = host.clientWidth || 1;
          const h = host.clientHeight || 1;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          fit();
        };
        const observer = new ResizeObserver(resize);
        observer.observe(host);
        resize();

        let raf = 0;
        const loop = () => {
          controls.update();
          renderer.render(scene, camera);
          raf = requestAnimationFrame(loop);
        };
        loop();

        engineRef.current = {
          THREE,
          scene,
          camera,
          renderer,
          controls,
          group,
          cadrage,
          fit,
          dispose: () => {
            cancelAnimationFrame(raf);
            observer.disconnect();
            controls.dispose();
            renderer.dispose();
            renderer.domElement.remove();
          },
        };
        setState('pret');
      } catch (err) {
        console.error(err);
        setState('erreur');
      }
    })();

    return () => {
      disposed = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Reconstruction de la scène à chaque changement de modèle.
  // `state` fait partie des dépendances : au premier rendu le moteur n'est
  // pas encore chargé (import dynamique), et sans cela la scène ne serait
  // jamais peuplée une fois le chargement terminé.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !parts?.length) return;
    const { THREE, group, camera, controls } = engine;

    for (const child of [...group.children]) {
      child.geometry?.dispose();
      child.material?.dispose();
      group.remove(child);
    }

    const bounds = new THREE.Box3();
    for (const part of parts) {
      if (!part.mesh || part.mesh.isEmpty) continue;

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(Float32Array.from(part.mesh.v), 3),
      );
      // Maillage non indexé : chaque sommet n'appartient qu'à une face, donc
      // les normales calculées sont déjà plates. C'est ce qu'il faut ici,
      // un lissage arrondirait les arêtes des modules.
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      bounds.union(geometry.boundingBox);

      const color = part.role === 'dark' ? colors.dark : colors.light;
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(color),
        roughness: part.role === 'dark' ? 0.75 : 0.62,
        metalness: 0,
        // Les pièces se touchent face à face : sans cela, l'affichage
        // scintille à la frontière entre les deux couleurs.
        polygonOffset: part.role === 'dark',
        polygonOffsetFactor: -1,
      });
      group.add(new THREE.Mesh(geometry, material));
    }

    // Recentrage du modèle sur l'origine, pour que l'orbite tourne autour.
    const center = bounds.getCenter(new THREE.Vector3());
    group.position.set(-center.x, -center.y, -center.z);

    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    engine.cadrage.rayon = sphere.radius || 50;
    engine.fit();
  }, [parts, colors, state]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-slate-300 bg-slate-200">
      <div ref={hostRef} className="h-full w-full" style={{ minHeight: 280 }} />
      {state !== 'pret' && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">
          {state === 'erreur'
            ? "Aperçu 3D indisponible — l'aperçu plat ci-dessous reste valable."
            : 'Chargement de l’aperçu 3D…'}
        </div>
      )}
      {state === 'pret' && size && (
        <p className="pointer-events-none absolute bottom-2 left-3 rounded bg-white/80 px-2 py-1 text-xs font-medium text-slate-600">
          {size}
        </p>
      )}
    </div>
  );
}
