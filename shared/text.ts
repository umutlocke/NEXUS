// Characters that change how text looks or carry content nobody can see.
const steering = /[\u202a-\u202e\u2066-\u2069\u{e0000}-\u{e007f}]/gu
const invisible = /[\p{Cc}\u061c\u200b\u200e\u200f\u2028\u2029\u2060\ufeff]/gu
// Regional flags are the one legitimate use of tag characters.
const flags = /\u{1f3f4}[\u{e0030}-\u{e0039}\u{e0061}-\u{e007a}]{2,6}\u{e007f}/gu

export const steeringCount = (text: string) => text.replace(flags, '').match(steering)?.length ?? 0
/** For names, which appear in approvals and have to be told apart. */
export const clearName = (text: string) => !steeringCount(text) && text.search(invisible) < 0
/** For longer texts from files. Line breaks and tabs are fine. */
export const clearText = (text: string) =>
  !steeringCount(text) && !/[\0-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text)
/** Makes such characters visible in native dialogs. */
export const plain = (text: string) =>
  text.replace(steering, '�').replace(invisible, (c) => (c === '\n' ? c : '�'))
