// ボタンのクリック記録は、ここ1か所にまとめる。
// 今は外部の解析にはつないでいない（コンソールに出すだけ）。
// あとでつなぐときは、この関数の中だけ直せばOK。
export function track(name, props = {}) {
  if (location.search.includes('debug')) console.debug('[track]', name, props);
}
