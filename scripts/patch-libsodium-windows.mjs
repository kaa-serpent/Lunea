import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

if (process.platform === 'win32') {
  const file = join(process.cwd(), 'node_modules', 'react-native-libsodium', 'android', 'build.gradle');
  try {
    const source = await readFile(file, 'utf8');
    const before = 'def nodeModules = findNodeModules(projectDir)';
    const after = "def nodeModules = findNodeModules(projectDir).replace('\\\\', '/')";
    if (!source.includes(after) && source.includes(before)) await writeFile(file, source.replace(before, after));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
