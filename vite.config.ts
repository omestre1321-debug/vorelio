import{defineConfig}from'vite';import react from'@vitejs/plugin-react';
const repository=process.env.GITHUB_REPOSITORY?.split('/')[1];
const base=process.env.GITHUB_ACTIONS==='true'&&repository&&!repository.endsWith('.github.io')?`/${repository}/`:'/';
export default defineConfig({base,plugins:[react()],server:{port:5173,strictPort:true},build:{target:'es2022',rollupOptions:{output:{manualChunks(id){const firebase=id.split('/node_modules/@firebase/')[1]?.split('/')[0];if(firebase)return`firebase-${firebase}`;if(id.includes('node_modules/firebase/'))return'firebase-entry';if(id.includes('node_modules/lucide-react/'))return'lucide';}}}}});
