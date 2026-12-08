import { useEffect, useRef, useState } from 'react';

export default function Preview3D({ parts, colors, size, info, attente = null }) {
  const hostRef = useRef(null);
  const engineRef = useRef(null);
  const [state, setState] = useState('chargement');
  const [view, setView] = useState('presentation');
  useEffect(() => {
    let disposed = false;
    const host = hostRef.current;
    const clearMeshes = (group) => {
      for (const child of [...group.children]) {
        child.geometry?.dispose();
        child.material?.dispose();
        group.remove(child);
      }
    };
    (async () => {
      let renderer;
      try {
        const THREE = await import('three');
        const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
        if (disposed || !host) return;
        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#eeede7');
        const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 5000);
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
        renderer.domElement.setAttribute('aria-label', 'Aperçu 3D. Faites glisser pour tourner ; utilisez les boutons pour voir la face ou le dos.');
        renderer.domElement.setAttribute('role', 'img');
        host.appendChild(renderer.domElement);
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        controls.dampingFactor = 0.1;
        scene.add(new THREE.AmbientLight(0xffffff, 0.9));
        // Une seule lumière projette une ombre, et elle est au-dessus.
        const key = new THREE.DirectionalLight(0xffffff, 2.4);
        key.position.set(-150, -200, 300);
        key.castShadow = true;
        key.shadow.mapSize.set(2048, 2048);
        key.shadow.bias = -0.0004;
        key.shadow.radius = 2.5;
        scene.add(key);
        // Appoint SANS ombre. Il est placé sous la pièce pour déboucher le
        // dessous du socle ; s'il projetait une ombre, celle-ci remonterait
        // sur la plaque — rien n'éclaire un comptoir par en dessous, et
        // deux ombres contradictoires se lisent immédiatement comme une
        // erreur de rendu.
        const fill = new THREE.DirectionalLight(0xffffff, 1.4);
        fill.position.set(-100, -200, -300);
        fill.castShadow = false;
        scene.add(fill);
        const group = new THREE.Group();
        scene.add(group);
        const framing = { radius: 50, direction: new THREE.Vector3(0.1, -0.6, 1), up: new THREE.Vector3(0, 0, 1) };
        let raf = 0;
        const invalidate = () => { if (!raf && !disposed) raf = requestAnimationFrame(render); };
        const render = () => {
          raf = 0;
          const moving = controls.update();
          renderer.render(scene, camera);
          if (moving) invalidate();
        };
        controls.addEventListener('change', invalidate);
        const fit = (preserveAngle = false) => {
          const vFov = camera.fov * Math.PI / 180;
          const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
          const distance = framing.radius / Math.sin(Math.min(vFov, hFov) / 2) * 1.05;
          const direction = preserveAngle && camera.position.distanceTo(controls.target) > 0
            ? camera.position.clone().sub(controls.target).normalize() : framing.direction.clone().normalize();
          if (!preserveAngle) camera.up.copy(framing.up);
          camera.position.copy(direction.multiplyScalar(distance));
          controls.target.set(0, 0, 0);
          camera.lookAt(0, 0, 0);
          controls.update();
          invalidate();
        };
        const resize = () => {
          const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          fit(true);
        };
        const observer = new ResizeObserver(resize);
        observer.observe(host);
        const lost = (event) => { event.preventDefault(); if (!disposed) setState('erreur'); };
        renderer.domElement.addEventListener('webglcontextlost', lost);
        engineRef.current = {
          THREE, group, framing, fit, invalidate, clearMeshes, lights: [key, fill],
          dispose: () => {
            cancelAnimationFrame(raf);
            observer.disconnect();
            controls.removeEventListener('change', invalidate);
            controls.dispose();
            clearMeshes(group);
            key.shadow.map?.dispose();
            fill.shadow.map?.dispose();
            renderer.domElement.removeEventListener('webglcontextlost', lost);
            renderer.dispose();
            renderer.domElement.remove();
          },
        };
        resize();
        setState('pret');
      } catch {
        renderer?.dispose();
        renderer?.domElement.remove();
        if (!disposed) setState('erreur');
      }
    })();
    return () => { disposed = true; engineRef.current?.dispose(); engineRef.current = null; };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const { THREE, group } = engine;
    engine.clearMeshes(group);
    if (!parts?.length) { engine.invalidate(); return; }
    const bounds = new THREE.Box3();
    const assembled = view === 'presentation' && info?.assembly;
    for (const part of parts) {
      if (['face', 'dos'].includes(view) && part.role === 'neutral') continue;
      if (part.mesh.isEmpty) continue;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.mesh.v, 3));
      if (assembled) {
        if (part.role === 'neutral') geometry.translate(info.assembly.standX, 0, 0);
        else {
          geometry.rotateX(info.assembly.angle * Math.PI / 180);
          geometry.translate(0, info.assembly.plateY, info.assembly.plateZ);
        }
      }
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      bounds.union(geometry.boundingBox);
      const material = new THREE.MeshStandardMaterial({ color: part.role === 'dark' ? colors.dark : colors.light, roughness: 0.8, metalness: 0 });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.role = part.role;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    const center = bounds.getCenter(new THREE.Vector3());
    group.position.copy(center.negate());
    engine.framing.radius = bounds.getBoundingSphere(new THREE.Sphere()).radius || 50;
    // Cadrage de l'ombre sur la pièce réelle. Un volume near/far fixe de
    // 1 à 1000 gaspille la précision de profondeur sur une plaque de
    // 10 cm : c'est ce qui fait moirer les grandes faces planes.
    const shadowLight = engine.lights.find((l) => l.castShadow);
    if (shadowLight) {
      const radius = engine.framing.radius * 1.2;
      const distance = shadowLight.position.length();
      Object.assign(shadowLight.shadow.camera, {
        left: -radius, right: radius, top: radius, bottom: -radius,
        near: Math.max(0.5, distance - radius * 2),
        far: distance + radius * 2,
      });
      // Décalage le long de la normale, réglé avec la taille de la pièce :
      // une valeur fixe moire sur une grande plaque et creuse les contacts
      // sur un porte-clés.
      shadowLight.shadow.normalBias = radius * 0.012;
      shadowLight.shadow.camera.updateProjectionMatrix();
    }
    if (engine.lastView !== view) {
      engine.framing.direction.set(...(view === 'dos' ? [0, -0.04, -1] : assembled ? [0.8, -2, 1.05] : view === 'face' ? [0, -0.01, 1] : [0.15, -0.6, 1]));
      engine.framing.up.set(...(view === 'dos' || view === 'face' ? [0, 1, 0] : [0, 0, 1]));
      engine.fit();
      engine.lastView = view;
    } else engine.invalidate();
  }, [parts, state, view, info]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    for (const mesh of engine.group.children) mesh.material.color.set(mesh.userData.role === 'dark' ? colors.dark : colors.light);
    engine.invalidate();
  }, [colors, parts, state]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#eeede7]">
      <div ref={hostRef} className="h-full w-full" />
      {state !== 'pret' && <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-slate-500">{state === 'erreur' ? 'Aperçu 3D indisponible. Le QR plat et les fichiers restent accessibles.' : 'Chargement de l’aperçu 3D…'}</div>}
      {/* Rien à montrer n'est pas la même chose qu'un aperçu cassé : sans ce
          message, la zone reste désespérément grise et on croit à une panne. */}
      {state === 'pret' && !parts?.length && (
        <div className="absolute inset-0 flex items-center justify-center px-8 text-center text-sm leading-relaxed text-slate-500">
          {attente ?? 'Renseignez le contenu à encoder pour voir le modèle.'}
        </div>
      )}
      {state === 'pret' && size && <p className="pointer-events-none absolute left-3 top-3 rounded-lg bg-white/90 px-2 py-1 text-[11px] font-medium text-slate-600">{size}</p>}
      {state === 'pret' && parts?.length > 0 && <div className="absolute bottom-3 left-3 right-3 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Vues du modèle">
        {[['presentation', info?.assembly ? 'Assemblé' : 'Perspective'], ['plateau', 'Sur le plateau'], ['face', 'Face'], ['dos', 'Dos']].map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)} className={`rounded-lg border px-3 py-1.5 text-xs font-medium shadow-sm transition ${view === key ? 'border-teal-700 bg-teal-800 text-white' : 'border-stone-200 bg-white/95 text-slate-600 hover:bg-white'}`}>{label}</button>)}
        <button type="button" onClick={() => engineRef.current?.fit(true)} className="rounded-lg border border-stone-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">Recentrer</button>
      </div>}
    </div>
  );
}
