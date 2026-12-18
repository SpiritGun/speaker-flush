// Persist application-target settings through Expo's generated iOS project.
const { withXcodeProject, IOSConfig } = require('expo/config-plugins');

module.exports = function withIosReleaseSettings(config) {
  return withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const app = project.getTarget('com.apple.product-type.application');
    if (!app) throw new Error('Speaker Flush iOS application target was not found.');
    const configurations = IOSConfig.XcodeUtils.getBuildConfigurationsForListId(
      project,
      app.target.buildConfigurationList,
    );
    for (const [, { buildSettings }] of configurations) {
      // CocoaPods' resources script writes a temporary file within Pods. Restrict
      // the workaround to build scripts for this application target (not app sandboxing).
      buildSettings.ENABLE_USER_SCRIPT_SANDBOXING = 'NO';
      buildSettings.MARKETING_VERSION = mod.version;
      buildSettings.CURRENT_PROJECT_VERSION = mod.ios.buildNumber;
    }
    return mod;
  });
};
