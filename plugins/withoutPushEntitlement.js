/**
 * expo-notifications adds the push entitlement (aps-environment) by default. stack sends no push
 * notifications: its one notification, the trial reminder, is scheduled on the phone. So the
 * entitlement comes out, and the App ID needs no Push Notifications capability.
 */
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = function withoutPushEntitlement(config) {
  return withEntitlementsPlist(config, (cfg) => {
    delete cfg.modResults['aps-environment'];
    return cfg;
  });
};
