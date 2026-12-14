import { expect, it } from 'vitest';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import xcode from 'xcode';
import withIOSWidget from './with-ios-widget.cjs';

it('garde une seule extension et utilise la phase d’intégration dédiée', async () => {
  const platformProjectRoot = await mkdtemp(join(tmpdir(), 'lunea-ios-'));
  try {
    // This installed Xcode project already has a Copy Files phase. Only modify an in-memory copy.
    const project = xcode.project('node_modules/react-native-libsodium/ios/Libsodium.xcodeproj/project.pbxproj');
    project.parseSync();
    const config = { version: '0.1.0', ios: { bundleIdentifier: 'app.lunea.mobile' } };
    const plugin = withIOSWidget(config).mods.ios.xcodeproj;
    for (let i = 0; i < 2; i++) await plugin({ ...config, modRequest: { platformProjectRoot, projectRoot: process.cwd() }, modResults: project });
    const output = join(platformProjectRoot, 'project.pbxproj');
    await writeFile(output, project.writeSync());
    const reread = xcode.project(output);
    reread.parseSync();
    expect(Object.values(reread.pbxNativeTargetSection()).filter(t => t.name?.includes('LuneaWidget'))).toHaveLength(1);
    const entitlements = 'LuneaWidget/LuneaWidget.entitlements';
    expect(Object.values(reread.pbxXCBuildConfigurationSection())
      .filter(item => item.buildSettings?.CODE_SIGN_ENTITLEMENTS === entitlements)).toHaveLength(2);
    expect(await readFile(join(platformProjectRoot, entitlements), 'utf8')).toContain('group.app.lunea.mobile.widget');
    const copies = Object.values(reread.hash.project.objects.PBXCopyFilesBuildPhase)
      .filter(phase => phase.files?.some(file => file.comment?.includes('LuneaWidget.appex')));
    expect(copies).toHaveLength(1);
    expect(Number(copies[0].dstSubfolderSpec)).toBe(13);
  } finally {
    await rm(platformProjectRoot, { recursive: true, force: true });
  }
});

