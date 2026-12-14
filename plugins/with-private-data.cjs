const { withAndroidManifest, withDangerousMod, withAppDelegate } = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');
const roots = ['root', 'file', 'database', 'sharedpref', 'external', 'device_root', 'device_file', 'device_database', 'device_sharedpref'];
const excludes = roots.map(domain => `<exclude domain="${domain}" path="." />`).join('\n');
module.exports = function withPrivateData(config) {
  config = withAndroidManifest(config, mod => {
    const app = mod.modResults.manifest.application[0].$;
    app['android:allowBackup'] = 'false';
    app['android:fullBackupContent'] = '@xml/lunea_backup_rules';
    app['android:dataExtractionRules'] = '@xml/lunea_data_extraction_rules';
    return mod;
  });
  config = withDangerousMod(config, ['android', async mod => {
    const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'lunea_backup_rules.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<full-backup-content>\n${excludes}\n</full-backup-content>`);
    await fs.writeFile(path.join(dir, 'lunea_data_extraction_rules.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<data-extraction-rules><cloud-backup disableIfNoEncryptionCapabilities="true">${excludes}</cloud-backup><device-transfer>${excludes}</device-transfer></data-extraction-rules>`);
    return mod;
  }]);
  return withAppDelegate(config, mod => {
    if (mod.modResults.language !== 'swift') throw new Error('Lunea requires the Expo Swift AppDelegate template');
    const marker = '// LUNEA_BACKUP_EXCLUSION';
    if (!mod.modResults.contents.includes(marker)) {
      const anchor = 'let delegate = ReactNativeDelegate()';
      if (!mod.modResults.contents.includes(anchor)) throw new Error('Lunea backup exclusion: AppDelegate template changed; review native launch hook');
      mod.modResults.contents = mod.modResults.contents.replace(anchor, `${marker}
    // Exclude the enclosing directories before React Native can create a database.
    for directory in [FileManager.SearchPathDirectory.documentDirectory, .applicationSupportDirectory] {
      if var url = FileManager.default.urls(for: directory, in: .userDomainMask).first {
        do {
          try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
          var values = URLResourceValues()
          values.isExcludedFromBackup = true
          try url.setResourceValues(values)
        } catch {
          // Fail closed: never launch the journal when exclusion could not be applied.
          fatalError("Unable to protect local journal directories")
        }
      }
    }
    ${anchor}`);
    }
    return mod;
  });
};
