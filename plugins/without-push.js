// expo-notifications always adds Apple's push entitlement. Kitty only schedules notifications
// on the phone itself, so drop it: the app then needs no push capability on its App ID.
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = (config) =>
  withEntitlementsPlist(config, (c) => {
    delete c.modResults['aps-environment'];
    return c;
  });
