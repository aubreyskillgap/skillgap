const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

// Define paths
const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Add monorepo support
config.watchFolders = [workspaceRoot];

// SVG transformer
config.transformer.babelTransformerPath = require.resolve('react-native-svg-transformer');

// Asset and source extensions
config.resolver.assetExts = config.resolver.assetExts.filter((ext) => ext !== 'svg');
config.resolver.sourceExts = [...config.resolver.sourceExts, 'svg'];

// Node modules paths for monorepo
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// Block Next.js and web-specific packages
config.resolver.blockList = [
  /.*\/apps\/website\/.*/,
  /.*\/apps\/legacy-website\/.*/,
  /.*\/node_modules\/next\/.*/,
  /.*\/@next\/.*/,
];

module.exports = config;