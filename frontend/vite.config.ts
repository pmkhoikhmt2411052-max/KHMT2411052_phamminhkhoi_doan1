import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Ảnh banner tĩnh không cần HMR. Trên Windows, watcher có thể crash EBUSY khi
    // file ảnh đang bị tiến trình khác (antivirus/đang ghi) khoá, nên bỏ theo dõi.
    watch: {
      ignored: ['**/public/banners/**'],
    },
    // Mọi request /api được Vite chuyển tiếp sang backend; frontend không cần CORS hay biến môi trường.
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
