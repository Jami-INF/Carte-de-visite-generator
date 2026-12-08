import { useEffect, useRef, useState } from 'react';
import { Mesh } from '../geometry/mesh.js';

const revive = (raw) => Object.assign(new Mesh(raw.name), raw);

export default function useModel(input) {
  const workerRef = useRef(null);
  const jobRef = useRef(0);
  const busyRef = useRef(false);
  const [result, setResult] = useState({ input: null, model: null, lastModel: null, error: null });
  const [workerError, setWorkerError] = useState(null);
  const makeWorker = () => {
    const worker = new Worker(new URL('../geometry/geometry.worker.js', import.meta.url), { type: 'module' });
    worker.onerror = () => { busyRef.current = false; setWorkerError('Le calcul 3D n’a pas pu démarrer. Rechargez la page dans un navigateur récent.'); };
    workerRef.current = worker;
    return worker;
  };
  useEffect(() => {
    let worker;
    try {
      worker = makeWorker();
    } catch {
      setWorkerError('Le calcul 3D est indisponible dans ce navigateur.');
    }
    return () => { workerRef.current?.terminate(); workerRef.current = null; };
  }, []);
  useEffect(() => {
    const id = ++jobRef.current;
    let worker = workerRef.current;
    if (!input || !worker) return;
    // Un calcul ancien et coûteux ne doit pas retarder la dernière saisie.
    if (busyRef.current) {
      worker.terminate();
      try { worker = makeWorker(); } catch { setWorkerError('Le calcul 3D est indisponible. Rechargez la page.'); return; }
    }
    busyRef.current = true;
    worker.onmessage = ({ data }) => {
      if (data.id !== jobRef.current) return;
      busyRef.current = false;
      if (data.error) setResult((previous) => ({ input, model: null, lastModel: previous.lastModel, error: data.error }));
      else {
        data.model.parts = data.model.parts.map((p) => ({ ...p, mesh: revive(p.mesh) }));
        data.model.completeMesh = revive(data.model.completeMesh);
        setResult({ input, model: data.model, lastModel: data.model, error: null });
      }
    };
    worker.postMessage({ id, input });
  }, [input]);
  return {
    model: result.input === input ? result.model : null,
    previousModel: result.lastModel,
    error: workerError ?? (result.input === input ? result.error : null),
    pending: !!input && !workerError && result.input !== input,
  };
}
