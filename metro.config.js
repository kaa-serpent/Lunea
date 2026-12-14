const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const blockList = config.resolver.blockList;
// Local native build caches are not app sources and change while Gradle runs.
config.resolver.blockList = [
  ...(Array.isArray(blockList) ? blockList : blockList ? [blockList] : []),
  /[/\\]\.build(?:[/\\]|$)/,
];

module.exports = config;
