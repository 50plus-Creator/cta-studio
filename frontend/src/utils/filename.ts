export function validateFilename(name: string) {
  if (!name.trim() || name.length > 180 || name.trim() !== name || name.startsWith('.') || name.endsWith('.')
    || /[<>:"/\\|?*]/.test(name) || Array.from(name).some((character) => character.charCodeAt(0) < 32)
    || /^(CON|PRN|AUX|NUL|COM[1-9\u00b9\u00b2\u00b3]|LPT[1-9\u00b9\u00b2\u00b3]|CONIN\$|CONOUT\$)(\.|$)/i.test(name)) {
    throw new Error('Enter a valid filename without reserved characters, names, or leading or trailing spaces.')
  }
  return name
}
