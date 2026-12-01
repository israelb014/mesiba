import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ibfix.mesiba',
  appName: 'מסיבה בתחת שלי',
  webDir: 'dist',
  backgroundColor: '#1A0F1F',
  android: {
    backgroundColor: '#1A0F1F',
  },
  loggingBehavior: 'production',
  plugins: {
    SystemBars: {
      style: 'DARK',
      insetsHandling: 'css',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_disco',
      iconColor: '#FF4D8D',
    },
  },
};

export default config;
