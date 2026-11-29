import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.greenride.ai",
  appName: "GreenRide AI",
  webDir: ".output/public",
  server: {
    androidScheme: "https",
    // HTTPS only. Set to true temporarily ONLY when testing against a plain-http LAN backend.
    cleartext: false,
    // Loads the live Vercel deployment in the native shell, so the app talks to the
    // production Render API and web updates ship without rebuilding the APK.
    url: "https://greenride-ai.vercel.app",
  },
  plugins: {
    CapacitorCookies: {
      enabled: true,
    },
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
