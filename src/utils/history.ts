export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
  maxEntries: number;
}

export function createHistory<T>(initial: T, maxEntries = 40): HistoryState<T> {
  return {
    past: [],
    present: initial,
    future: [],
    maxEntries,
  };
}

export function pushHistory<T>(state: HistoryState<T>, next: T): HistoryState<T> {
  if (Object.is(state.present, next)) {
    return state;
  }
  const past = [...state.past, state.present];
  const trimmedPast = past.length > state.maxEntries ? past.slice(past.length - state.maxEntries) : past;
  return {
    ...state,
    past: trimmedPast,
    present: next,
    future: [],
  };
}

export function undoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.past.length === 0) {
    return state;
  }
  const previous = state.past[state.past.length - 1];
  const newPast = state.past.slice(0, -1);
  return {
    ...state,
    past: newPast,
    present: previous,
    future: [state.present, ...state.future],
  };
}

export function redoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.future.length === 0) {
    return state;
  }
  const next = state.future[0];
  const newFuture = state.future.slice(1);
  return {
    ...state,
    past: [...state.past, state.present],
    present: next,
    future: newFuture,
  };
}

export function canUndo<T>(state: HistoryState<T>): boolean {
  return state.past.length > 0;
}

export function canRedo<T>(state: HistoryState<T>): boolean {
  return state.future.length > 0;
}
