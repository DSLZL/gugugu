/**
 * 国家码中文名（Intl.DisplayNames，失败退回原始码）。
 */
export function fmtCountry(code: string): string {
  try {
    return new Intl.DisplayNames(["zh-CN"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}
