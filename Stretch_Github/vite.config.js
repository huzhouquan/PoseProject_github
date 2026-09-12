import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  // 👇 新增：开发服务器代理配置
  server: {
    proxy: {
      // 告诉 Vite：只要请求路径以 /api 开头，就转发给后端的 3000 端口
      '/api': {
        target: 'http://localhost:3000', 
        changeOrigin: true,
        secure: false
      }
    }
  }
})