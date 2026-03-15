import type { Config } from 'notreble'
const config: Config = {
  // Set to false to disable the CSS Modules transform entirely
  enabled: true,

  // Glob patterns (relative to project root) to skip.
  // Useful if you have components you want to keep as inline Tailwind.
  exclude: [
    // 'src/components/ui/chart.tsx',
    // 'src/components/ui/sidebar*',
  ],

  // "modules"    → rewrites className props + generates .module.css (default)
  // "apply-only" → generates .module.css but does NOT rewrite the .tsx
  //                (useful for inspection without changing source)
  cssMode: 'modules',

  // Set to true to keep the original className string as a comment
  // above each transformed element — handy when migrating gradually.
  keepOriginalAsComment: false,
}

export default config
