// Minimal stand-in for react-native in node tests: client.ts only uses Platform.
module.exports = {
  Platform: { OS: 'web', select: (obj) => (obj.web !== undefined ? obj.web : obj.default) },
};
