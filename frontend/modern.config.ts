import { appTools, defineConfig } from '@modern-js/app-tools';
import { tailwindcssPlugin } from '@modern-js/plugin-tailwindcss';

const config = defineConfig({
  runtime: {
    router: false,
  },
  html: {
    title: '大肥鱼AI 对讲',
    disableHtmlFolder: true,
  },
  source: {
    mainEntryName: 'index',
  },
  output: {
    distPath: {
      html: '/',
    },
  },
  plugins: [
    appTools({
      bundler: 'rspack',
    }),
    tailwindcssPlugin(),
  ],
});

export default config;
