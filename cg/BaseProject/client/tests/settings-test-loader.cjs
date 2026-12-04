// Preserve the established application test API while sharing the real local TS loader.
const { loadLocalTypeScript } = require('../packages/my-bs-controls/tests/helpers/local-typescript-loader.cjs');
module.exports = { settingsTestLoader: loadLocalTypeScript };
