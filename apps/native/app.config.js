module.exports = ({ config }) => {
  const buildProfile = process.env.EAS_BUILD_PROFILE || process.env.APP_VARIANT;
  const isProduction = buildProfile
    ? buildProfile === 'production'
    : process.env.NODE_ENV === 'production';

  const plugins = (config.plugins || []).map((plugin) => {
    if (Array.isArray(plugin) && plugin[0] === 'expo-build-properties') {
      const [name, pluginConfig = {}] = plugin;
      return [
        name,
        {
          ...pluginConfig,
          android: {
            ...(pluginConfig.android || {}),
            usesCleartextTraffic: !isProduction,
          },
        },
      ];
    }
    return plugin;
  });

  return {
    ...config,
    ios: {
      ...config.ios,
      googleServicesFile:
        process.env.GOOGLE_SERVICE_INFO_PLIST || config.ios?.googleServicesFile,
      entitlements: {
        ...(config.ios?.entitlements || {}),
        'aps-environment': isProduction ? 'production' : 'development',
      },
    },
    android: {
      ...config.android,
      usesCleartextTraffic: !isProduction,
      googleServicesFile:
        process.env.GOOGLE_SERVICES_JSON || config.android?.googleServicesFile,
    },
    plugins,
  };
};
