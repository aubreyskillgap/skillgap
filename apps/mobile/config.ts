const devEnvironment = {
  // Use /api/v1 to match the backend's setGlobalPrefix('api') and defaultVersion: '1'
  API: "https://api.skillgap.co/api/v1",
  AUTHORITY_URL:
    "https://skillgapmobile.b2clogin.com/skillgapmobile.onmicrosoft.com/B2C_1_SKILLGAP_MOBILE_ROPC/",
  CLIENT_ID: "16f3b923-9d1d-458d-be63-ab4aeb7d9462",
  SCOPE:
    "https://skillgapmobile.onmicrosoft.com/api/SkillGapMobileAPI openid offline_access",
};
const ENV = devEnvironment;
export default ENV;
