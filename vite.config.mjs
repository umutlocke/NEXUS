/** Every size in pixels follows the chosen text size. New styles need no special spelling. */
const textSize = {
  postcssPlugin: 'text-size',
  Declaration(rule) {
    if (!/^font(-size)?$/.test(rule.prop) || rule.value.includes('--text')) return
    rule.value = rule.value.replace(/(^|\s)(\d+(?:\.\d+)?px)/, '$1calc($2 * var(--text, 1))')
  },
}
export default { css: { postcss: { plugins: [textSize] } } }
