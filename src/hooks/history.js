export const initialHistory = (present) => ({ present, past: [], future: [], group: null, at: 0 });

export function historyReducer(state, action) {
  if (action.type === 'undo') {
    if (!state.past.length) return state;
    return { present: state.past.at(-1), past: state.past.slice(0, -1), future: [state.present, ...state.future], group: null, at: 0 };
  }
  if (action.type === 'redo') {
    if (!state.future.length) return state;
    return { present: state.future[0], past: [...state.past, state.present].slice(-30), future: state.future.slice(1), group: null, at: 0 };
  }
  const present = typeof action.value === 'function' ? action.value(state.present) : action.value;
  if (present === state.present) return state;
  const grouped = action.group && state.group === action.group && action.at - state.at < 800;
  return { present, past: grouped ? state.past : [...state.past, state.present].slice(-30), future: [], group: action.group, at: action.at };
}
