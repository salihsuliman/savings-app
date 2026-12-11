// Test builds only (KITTY_LOCAL_TEST=1): lets Android reach the local database over plain HTTP,
// which Android refuses by default. Real builds never set the variable, so nothing changes.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = (config) =>
  process.env.KITTY_LOCAL_TEST !== '1'
    ? config
    : withAndroidManifest(config, (c) => {
        c.modResults.manifest.application[0].$['android:usesCleartextTraffic'] = 'true';
        return c;
      });
