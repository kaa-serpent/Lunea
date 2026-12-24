/** Lower orders lie underneath: going back undoes the highest one first. */
export const backOrder = { draft: 0, tab: 1, tool: 2, panel: 3, dialog: 4 } as const;
export interface BackStep { order: number; back: () => void }
interface Browser {
  history: Pick<History, 'state' | 'pushState' | 'replaceState' | 'go'>;
  onPop(listener: () => void): void;
  /** Runs an action and waits for the screen to follow, so that the steps are up to date afterwards. */
  flush(action: () => void): void;
}

/**
 * Keeps one history entry per step that can be undone, and none at the root, so that the next back leaves the app.
 * An entry is added when a screen opens rather than after a return: Chrome skips entries added without a tap.
 */
export function createBackStack({ history, onPop, flush }: Browser) {
  const steps: BackStep[] = [];
  const depth = () => { const value = history.state?.lunea; return Number.isInteger(value) && value > 0 ? value as number : 0; };
  let known = depth(), scheduled = false;
  /** Set while a move asked by the app itself is under way. */
  let moving: ReturnType<typeof setTimeout> | undefined;

  function align() {
    scheduled = false;
    if (moving) return;
    known = depth();
    try { while (known < steps.length) { history.pushState({ lunea: known + 1 }, ''); known += 1; } }
    catch { return; /* Too many changes at once for Safari: the next change retries. */ }
    if (known === steps.length) return;
    // The browser may ignore the move; carry on from where it stands rather than wait forever.
    moving = setTimeout(() => { moving = undefined; if (depth() > steps.length) history.replaceState({ lunea: steps.length }, ''); known = depth(); }, 1000);
    history.go(steps.length - known);
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(align, 0);
  }
  onPop(() => {
    const before = known;
    known = depth();
    if (moving) { clearTimeout(moving); moving = undefined; }
    else for (let left = before - known; left > 0 && steps.length; left--) flush(steps[steps.length - 1].back);
    schedule();
  });
  // A reload keeps the entries but restarts at the root.
  schedule();

  return {
    add(step: BackStep) {
      const index = steps.findIndex(other => other.order > step.order);
      steps.splice(index < 0 ? steps.length : index, 0, step);
      schedule();
      return () => { steps.splice(steps.indexOf(step), 1); schedule(); };
    },
  };
}
