import { expect, it } from 'vitest';
import { emptySnapshot } from './repository';
import { createFreeRing, seal, sealDraft, unseal, unsealDraft } from './sealing';

it('ne confond pas une valeur inconnue avec un journal abîmé', async () => {
  const key = await createFreeRing(), data = emptySnapshot();
  const later = await seal(key, 1, { ...data, settings: { ...data.settings, theme: 'ocean' as never } });
  await expect(unseal(key, later)).rejects.toMatchObject({ code: 'newer' });
  later.cipher[0] ^= 1;
  await expect(unseal(key, later)).rejects.toMatchObject({ code: 'unreadable' });
});

it('scelle un brouillon sous la clé du journal seulement', async () => {
  const key = await createFreeRing(), other = await createFreeRing(), draft = await sealDraft(key, 'saisie fictive');
  expect(await unsealDraft(key, draft)).toBe('saisie fictive');
  await expect(unsealDraft(other, draft)).rejects.toMatchObject({ code: 'unreadable' });
  await expect(unsealDraft(key, { ...draft, cipher: draft.cipher.map((byte, i) => i ? byte : byte ^ 1) })).rejects.toThrow();
});
