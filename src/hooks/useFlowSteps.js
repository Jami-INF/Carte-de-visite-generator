import { useCallback, useEffect, useRef, useState } from 'react';

const valid = (value) => Number.isInteger(value) && value >= 0 && value <= 2;

export default function useFlowSteps(tool, title, labels) {
  const [step, setStep] = useState(() => {
    const saved = window.history.state?.jamiFlow;
    return saved?.tool === tool && valid(saved.step) ? saved.step : 0;
  });
  const headingRef = useRef(null);
  useEffect(() => {
    window.history.replaceState({ ...window.history.state, jamiFlow: { tool, step } }, '');
    const pop = (event) => {
      const saved = event.state?.jamiFlow;
      if (saved?.tool === tool && valid(saved.step)) setStep(saved.step);
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, [tool]);
  useEffect(() => {
    document.title = `${step + 1}/3 · ${labels[step]} — ${title}`;
    headingRef.current?.focus({ preventScroll: true });
  }, [step, title, labels[step]]);
  const go = useCallback((next) => {
    if (!valid(next)) return;
    if (window.history.state?.jamiFlow?.step !== next) window.history.pushState({ ...window.history.state, jamiFlow: { tool, step: next } }, '');
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [tool]);
  return [step, go, headingRef];
}
