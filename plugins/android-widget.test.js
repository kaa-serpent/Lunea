import { expect, it } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import withAndroidWidget from './with-android-widget.cjs';

it('génère un raccourci Android privé et conserve les autres receivers au second prébuild', async () => {
  const platformProjectRoot = await mkdtemp(join(tmpdir(), 'lunea-widget-'));
  try {
    const app = { receiver: [{ $: { 'android:name': 'Other' } }] };
    const modRequest = { projectRoot: process.cwd(), platformProjectRoot };
    const mods = withAndroidWidget({ android: { package: 'app.lunea.mobile' } }).mods.android;
    for (let i = 0; i < 2; i++) {
      await mods.manifest({ modRequest, modResults: { manifest: { application: [app] } } });
      await mods.dangerous({ modRequest });
    }
    expect(app.receiver).toHaveLength(2);
    expect(app.receiver[1].$['android:exported']).toBe('false');
    const read = file => readFile(join(platformProjectRoot, 'app/src/main', file), 'utf8');
    const code = await read('java/app/lunea/mobile/LuneaWidget.java');
    expect(code).toContain('PendingIntent.FLAG_IMMUTABLE');
    expect(code).toContain('lunea://journal');
    expect(code).not.toMatch(/SharedPreferences|SQLite|putExtra/);
    expect(code).toContain('setAndAllowWhileIdle');
    expect(code).toContain('setImageViewBitmap');
    const registration = { contents: 'PackageList(this).packages.apply {\n}' };
    for (let i = 0; i < 2; i++) await mods.mainApplication({ modRequest, modResults: registration });
    expect(registration.contents.match(/add\(LuneaWidgetPackage\(\)\)/g)).toHaveLength(1);
    expect(await read('res/xml/lunea_widget.xml')).toContain('android:updatePeriodMillis="0"');
    expect(await read('res/layout/lunea_widget.xml')).toContain('@drawable/lunea_widget_ring');
  } finally {
    await rm(platformProjectRoot, { recursive: true, force: true });
  }
});
