const { extra } = require('../app.config.js');

if (!extra.androidPush) {
  console.warn('Thiếu mobile/google-services.json. Bản Android này chỉ có hộp thư trong app. Xem docs/PUSH.md.');
  if (!process.argv.includes('--optional')) process.exitCode = 1;
}
