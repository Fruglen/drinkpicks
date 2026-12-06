// Metro: ship the world drinks library (assets/data/drinks.tsv) as a file in the app, not as code.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('tsv');

module.exports = config;
