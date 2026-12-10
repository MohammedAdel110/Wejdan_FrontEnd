export interface AppEnvironment {
  readonly production: boolean;
  /**
   * Google OAuth 2.0 Web Client ID for Google Identity Services (GIS).
   * Must match `Google:ClientId` in `Gallery.Api/appsettings*.json`.
   * Leave as placeholder (`CHANGE_ME...`) in local dev to render the graceful fallback state,
   * or override at runtime via `window.__WEJDAN_CONFIG__.googleClientId`.
   */
  readonly googleClientId: string;
}

export const environment: AppEnvironment = {
  production: true,
  googleClientId: '198052065819-b535glnngdb5078mv4j3cg8h5uk5it8o.apps.googleusercontent.com',
};
