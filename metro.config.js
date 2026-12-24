const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const blockList = config.resolver.blockList;
// Local native build caches are not app sources and change while Gradle runs.
config.resolver.blockList = [
  ...(Array.isArray(blockList) ? blockList : blockList ? [blockList] : []),
  /[/\\]\.build(?:[/\\]|$)/,
];

// The ESM build of libsodium uses import.meta, a syntax error in Metro's classic script output.
config.resolver.resolveRequest = (context, name, platform) =>
  context.resolveRequest(/^libsodium(-wrappers)?-sumo$/.test(name) ? { ...context, isESMImport: false } : context, name, platform);

module.exports = config;
