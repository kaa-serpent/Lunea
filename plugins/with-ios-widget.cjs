const { withXcodeProject } = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');
const plist = require('@expo/plist').default;
const name = 'LuneaWidget';

module.exports = config => withXcodeProject(config, async mod => {
  const project = mod.modResults;
  const dir = path.join(mod.modRequest.platformProjectRoot, name);
  await fs.mkdir(dir, { recursive: true });
  await fs.copyFile(path.join(__dirname, 'widget-ios', name + '.swift'), path.join(dir, name + '.swift'));
  await fs.writeFile(path.join(dir, name + '-Info.plist'), plist.build({
    CFBundleDisplayName: 'Journal',
    CFBundleExecutable: '$(EXECUTABLE_NAME)',
    CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)',
    CFBundleInfoDictionaryVersion: '6.0',
    CFBundleName: '$(PRODUCT_NAME)',
    CFBundlePackageType: 'XPC!',
    CFBundleShortVersionString: mod.version,
    CFBundleVersion: mod.ios.buildNumber || '1',
    NSExtension: { NSExtensionPointIdentifier: 'com.apple.widgetkit-extension' },
  }));
  await fs.writeFile(path.join(dir, name + '.entitlements'), plist.build({
    'com.apple.security.application-groups': ['group.app.lunea.mobile.widget'],
  }));
  const existing = Object.values(project.pbxNativeTargetSection()).some(t => t.name?.replaceAll('"', '') === name);
  if (!existing) addWidgetTarget(project, mod.ios.bundleIdentifier);
  for (const item of Object.values(project.pbxXCBuildConfigurationSection())) {
    if (item.buildSettings?.PRODUCT_NAME?.replaceAll('"', '') !== name) continue;
    Object.assign(item.buildSettings, {
      IPHONEOS_DEPLOYMENT_TARGET: '15.1', SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: '"1,2"', APPLICATION_EXTENSION_API_ONLY: 'YES',
      CODE_SIGN_STYLE: 'Automatic', CODE_SIGN_ENTITLEMENTS: 'LuneaWidget/LuneaWidget.entitlements',
    });
  }
  return mod;
});

function addWidgetTarget(project, bundle) {
  const objects = project.hash.project.objects;
  const previous = new Set(Object.keys(objects.PBXCopyFilesBuildPhase || {}));
  const target = project.addTarget(name, 'app_extension', name, bundle + '.widget');
  // xcode may append the product to an unrelated existing copy phase.
  const phases = objects.PBXCopyFilesBuildPhase;
  const embed = Object.entries(phases).find(([key, phase]) => !previous.has(key) && phase.isa === 'PBXCopyFilesBuildPhase')[1];
  for (const key of previous) {
    const phase = phases[key];
    if (!phase.files) continue;
    const widget = phase.files.filter(file => objects.PBXBuildFile[file.value]?.fileRef === target.pbxNativeTarget.productReference);
    phase.files = phase.files.filter(file => !widget.includes(file));
    embed.files.push(...widget);
  }
  project.addBuildPhase([name + '/' + name + '.swift'], 'PBXSourcesBuildPhase', 'Sources', target.uuid);
  project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid);
  for (const file of Object.values(objects.PBXFileReference)) {
    if (typeof file !== 'object' || !file.path?.includes(name)) continue;
    for (const key of Object.keys(file)) if (file[key] === undefined) delete file[key];
    if (file.path.includes('.swift')) file.sourceTree = 'SOURCE_ROOT';
  }
}
