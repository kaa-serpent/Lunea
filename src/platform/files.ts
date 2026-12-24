import type { Files } from '../contracts/platform';

let abandonPick: (() => void) | undefined;

const pick: Files['pick'] = (accept, maxBytes) => new Promise((resolve, reject) => {
  abandonPick?.();
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.style.display = 'none';
  const close = () => {
    abandonPick = undefined;
    window.removeEventListener('pointerdown', cancel, true);
    window.removeEventListener('keydown', onKey, true);
    input.remove();
  };
  const cancel = () => { close(); resolve(null); };
  const onKey = (event: KeyboardEvent) => { if (!event.repeat) cancel(); };
  input.addEventListener('cancel', cancel);
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return cancel();
    close();
    if (file.size > maxBytes) return reject(new Error(`Ce fichier est trop volumineux (${Math.floor(maxBytes / 1048576)} Mo maximum).`));
    file.text().then(text => resolve({ name: file.name, text }),
      () => reject(new Error('Ce fichier n’a pas pu être lu. S’il est dans un service en ligne, téléchargez-le d’abord sur l’appareil.')));
  });
  // Safari before 16.4 has no `cancel` event. The picker is modal, so touching the page again means it was closed.
  // Waiting for `focus` instead would drop files that arrive late, for instance from iCloud.
  window.addEventListener('pointerdown', cancel, true);
  window.addEventListener('keydown', onKey, true);
  abandonPick = cancel;
  document.body.append(input);
  input.click();
});

const save: Files['save'] = async (name, mime, content) => {
  const file = new File([content], name, { type: mime });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; }
    catch (error) {
      // Any other refusal (expired tap, file type unknown to the browser) still leaves the download.
      if ((error as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file), link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // Safari reads the file after the click.
  return 'downloaded';
};

export const files: Files = { pick, save };
