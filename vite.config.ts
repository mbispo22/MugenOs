import { defineConfig } from 'vite';

export default defineConfig({
  // O app Tauri abre este endereço no desenvolvimento, então a porta é fixa.
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  build: {
    rollupOptions: { input: ['index.html', 'Project.html', 'Editor.html', 'Terminal.html', 'Finance.html', 'Radar.html', 'Habits.html', 'Devotional.html', 'Alarm.html', 'Settings.html'] }
  }
});
