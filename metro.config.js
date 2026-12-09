const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// The end-to-end folder is not app code. Watching it makes Metro push a reload to every connected
// app whenever a flow adds media to it, and the dev loading view that shows takes the next taps.
const e2e = new RegExp(`^${path.join(__dirname, '.maestro').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[/\\\\].*`);
const existing = config.resolver.blockList;
config.resolver.blockList = [...(Array.isArray(existing) ? existing : existing ? [existing] : []), e2e];

module.exports = config;
