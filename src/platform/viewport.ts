import { useEffect, useState } from 'react';

/** Area left visible by the virtual keyboard, or null when it is closed. Browsers otherwise let it cover the page. */
export function useKeyboardArea() {
  const [area, setArea] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const read = () => {
      const { height, offsetTop: top, scale } = view;
      // A pinch zoom also shrinks the visible area, without any keyboard.
      const open = scale < 1.05 && document.documentElement.clientHeight - height > 120;
      setArea(previous => !open ? null : previous?.height === height && previous.top === top ? previous : { height, top });
    };
    view.addEventListener('resize', read);
    view.addEventListener('scroll', read);
    return () => { view.removeEventListener('resize', read); view.removeEventListener('scroll', read); };
  }, []);
  const height = area?.height;
  useEffect(() => {
    if (height && document.activeElement instanceof HTMLElement) document.activeElement.scrollIntoView({ block: 'nearest' });
  }, [height]);
  return area;
}
