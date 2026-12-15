// IIS/ASP.NET can reject an encoded colon in the URL path before Express/CORS.
// Keep source IDs unchanged in state and use an ASCII-only key on the wire.
export function toLegacyUrlKey(value) {
  const match = /^(PROCESS|PRODUCT|GUIDE|FORM)[:-]([1-9]\d*)$/.exec(String(value));
  if (!match || !Number.isSafeInteger(Number(match[2])) || Number(match[2]) > 2147483647) {
    throw new Error('ID tài liệu cũ không hợp lệ.');
  }
  return `${match[1]}-${match[2]}`;
}
