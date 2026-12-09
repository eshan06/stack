/**
 * Local StoreKit testing in debug simulator builds (modules/store-kit/ios/StoreKitModule.swift
 * starts a StoreKit test session on store/Stack.storekit).
 *
 * On iOS 26.5 the simulator's StoreKit daemon accepts a test configuration only from an app
 * installed for development, which it reads from the get-task-allow entitlement; Xcode 26 signs
 * simulator builds without it unless Xcode itself runs them (Apple FB22237318). So Debug builds
 * for the simulator get their own copy of the app's entitlements with get-task-allow added.
 * Device builds, Release builds, archives and TestFlight are untouched.
 */
const fs = require('fs');
const path = require('path');
const plist = require('@expo/plist').default;
const { withEntitlementsPlist, withXcodeProject } = require('expo/config-plugins');

const SETTING = '"CODE_SIGN_ENTITLEMENTS[sdk=iphonesimulator*]"';

function withLocalStoreKit(config) {
  config = withXcodeProject(config, (cfg) => {
    const name = cfg.modRequest.projectName;
    const configs = cfg.modResults.pbxXCBuildConfigurationSection();
    for (const entry of Object.values(configs)) {
      const settings = entry && entry.buildSettings;
      if (!settings || entry.name !== 'Debug' || !settings.PRODUCT_BUNDLE_IDENTIFIER) continue;
      settings[SETTING] = `${name}/${name}.simulator.entitlements`;
    }
    return cfg;
  });
  return withEntitlementsPlist(config, (cfg) => {
    const name = cfg.modRequest.projectName;
    const file = path.join(cfg.modRequest.platformProjectRoot, name, `${name}.simulator.entitlements`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, plist.build({ ...cfg.modResults, 'get-task-allow': true }));
    return cfg;
  });
}

module.exports = withLocalStoreKit;
