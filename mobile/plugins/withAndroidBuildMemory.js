const { withGradleProperties, withProjectBuildGradle } = require('expo/config-plugins');

const marker = '// Limit Skia native compilation memory on EAS builders.';
const skiaBuildLimit = `
${marker}
subprojects { subproject ->
    if (subproject.name == 'react-native-skia') {
        subproject.plugins.withId('com.android.library') {
            subproject.android.defaultConfig.externalNativeBuild.cmake.arguments.addAll([
                '-DCMAKE_JOB_POOLS=skia_compile=1',
                '-DCMAKE_JOB_POOL_COMPILE=skia_compile'
            ])
        }
    }
}
`;

module.exports = function withAndroidBuildMemory(config) {
  config = withGradleProperties(config, mod => {
    for (const [key, value] of [
      ['org.gradle.parallel', 'false'],
      ['org.gradle.workers.max', '2'],
    ]) {
      mod.modResults = mod.modResults.filter(entry => entry.key !== key);
      mod.modResults.push({ type: 'property', key, value });
    }
    return mod;
  });
  return withProjectBuildGradle(config, mod => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error('Android build memory configuration requires a Groovy build.gradle');
    }
    if (!mod.modResults.contents.includes(marker)) {
      mod.modResults.contents += skiaBuildLimit;
    }
    return mod;
  });
};
