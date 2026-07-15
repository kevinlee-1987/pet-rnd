import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // extension/ 是浏览器扩展代码(chrome.* 全局、非 TS),不走应用的 lint。
  globalIgnores(['.next/**', 'node_modules/**', 'extension/**']),
])

