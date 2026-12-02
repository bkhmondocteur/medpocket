import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Plugin Vite léger pour injecter automatiquement la liste exacte des fichiers
 * générés dans dist/sw.js afin d'assurer un fonctionnement 100% hors-ligne sur GitHub Pages.
 */
function pwaPrecachePlugin(): Plugin {
  return {
    name: 'medpocket-pwa-precache',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const collectFiles = (dir: string, base = ''): string[] => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        const files: string[] = [];
        for (const entry of entries) {
          const rel = base ? `${base}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            files.push(...collectFiles(path.join(dir, entry.name), rel));
          } else if (entry.name !== 'sw.js' && !entry.name.endsWith('.map')) {
            files.push(`./${rel}`);
          }
        }
        return files;
      };

      const assets = ['./', ...collectFiles(distDir)];
      const version = `medpocket-v${Date.now()}`;
      let swContent = fs.readFileSync(swPath, 'utf-8');
      swContent = swContent
        .replace('__CACHE_NAME__', version)
        .replace(
          /\/\*__PRECACHE_START__\*\/[\s\S]*?\/\*__PRECACHE_END__\*\//,
          JSON.stringify(assets, null, 2)
        );
      fs.writeFileSync(swPath, swContent, 'utf-8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), pwaPrecachePlugin()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
  },
});
