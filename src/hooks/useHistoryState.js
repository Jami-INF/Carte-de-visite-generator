import { useCallback, useReducer } from 'react';
import { historyReducer, initialHistory } from './history.js';

export default function useHistoryState(initial) {
  const [history, dispatch] = useReducer(historyReducer, null, () => initialHistory(typeof initial === 'function' ? initial() : initial));
  const set = useCallback((value, group = null) => dispatch({ type: 'set', value, group, at: Date.now() }), []);
  return [history.present, set, { undo: () => dispatch({ type: 'undo' }), redo: () => dispatch({ type: 'redo' }), canUndo: !!history.past.length, canRedo: !!history.future.length }];
}
