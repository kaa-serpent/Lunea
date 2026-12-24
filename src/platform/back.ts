import { useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { backOrder, createBackStack } from './backStack';

let stack: ReturnType<typeof createBackStack> | undefined;
const getStack = () => stack ??= createBackStack({
  history: window.history, onPop: listener => window.addEventListener('popstate', listener), flush: action => flushSync(action),
});

/** While `active`, the back button or gesture calls `back` instead of leaving the app. */
export function useBackStep(active: boolean, order: keyof typeof backOrder, back: () => void) {
  const latest = useRef(back);
  useLayoutEffect(() => { latest.current = back; });
  useLayoutEffect(() => {
    // Created even without any step, to tidy up the entries left by a reload.
    const current = getStack();
    return active ? current.add({ order: backOrder[order], back: () => latest.current() }) : undefined;
  }, [active, order]);
}
