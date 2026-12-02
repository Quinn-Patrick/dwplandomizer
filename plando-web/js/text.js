// The game's dialog text format. Keep in sync with encode_text() in
// common/plando.c and tools/make_npc_data.py.
//
//  * letters, digits, space and  [ ] * > : = . , - ? ! ; ) ( `  as themselves
//  * ' is an apostrophe or a closing quote (picked from the letters around it)
//    and .' is one character
//  * a new line is a line break
//  * {name} {item} {amount} {enemy} {spell} {points} {wait} for the game's
//    codes, and {xx} (2 hex digits) for any other byte

const PUNCT = '[]*>:=.,-?!;)(` ';
const TOKENS = ['name', 'item', 'amount', 'enemy', 'spell', 'points', 'wait'];
const isLetter = ch => /^[0-9A-Za-z]$/.test(ch);

/** The length in bytes of some text, or throws an Error saying what's wrong */
export function textBytes(text) {
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      const end = text.indexOf('}', i);
      if (end < 0) throw new Error('"{" without a matching "}"');
      const name = text.slice(i + 1, end);
      if (!TOKENS.includes(name) && !(/^[0-9a-fA-F]{2}$/.test(name) && name.toLowerCase() !== 'fc'))
        throw new Error(`unknown code {${name}}. Use ${TOKENS.map(t => `{${t}}`).join(' ')}`);
      i = end;
    } else if (ch === '.' && text[i + 1] === "'") {
      i++;
    } else if (!(isLetter(ch) || ch === "'" || ch === '\n' || PUNCT.includes(ch))) {
      throw new Error(`the game has no "${ch}" character`);
    }
    n++;
  }
  return n;
}

/** Like textBytes(), but returns {bytes, error} */
export function checkText(text) {
  try { return { bytes: textBytes(text), error: null }; } catch (e) { return { bytes: 0, error: e.message }; }
}

// for the hint the disguised Dragonlord's original NPC gives
export const isTextLetter = isLetter;
