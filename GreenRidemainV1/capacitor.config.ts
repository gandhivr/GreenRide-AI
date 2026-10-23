import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.greenride.ai',
  appName: 'GreenRide AI',
  webDir: '.output/public',
  server: {
    androidScheme: 'https',
    cleartext: true,
    // Connects directly to your local development server over Wi-Fi
    url: 'https://greenride-ai.vercel.app',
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
