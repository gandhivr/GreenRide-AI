import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.greenride.ai',
  appName: 'GreenRide AI',
  webDir: '.output/public',
  server: {
    androidScheme: 'https',
    cleartext: true,
    // Note: Uncomment 'url' below only for live-reload dev server over Wi-Fi.
    // Kept unset for production APK builds so local bundled assets load offline reliably.
    // url: 'http://10.165.236.212:8080',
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
