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
// The game copies each word, with the character that ends it, into a 24 byte
// buffer without checking its length (TEXT_MAX_WORD in common/plando.c).
export const MAX_WORD = 23;
// the longest a code's text can make a word ({points} is " Points")
const CODE_WIDTH = { name: 8, amount: 5, points: 6, item: 10, enemy: 10, spell: 10 };

function wordError(word) {
  const shown = word.length > 20 ? word.slice(0, 20) + '...' : word;
  return new Error(`"${shown}" is too long for one word (the game's limit is ${MAX_WORD} letters, `
    + 'counting {name} as 8; longer words corrupt the text)');
}

/** Whether the ' at i is a closing quote (byte $40), as encode_text() decides */
function closesQuote(text, i) {
  const prev = i ? text[i - 1] : '', next = text[i + 1] || '';
  if ((isLetter(prev) || prev === '}') && (isLetter(next) || next === ' ')) return false;
  return !(!prev || prev === ' ' || prev === '`' || prev === '\n');
}

/** The length in bytes of some text, or throws an Error saying what's wrong */
export function textBytes(text) {
  let n = 0, width = 0, start = 0;
  const grow = (i, w) => {
    if (!width) start = i;
    width += w;
    if (width > MAX_WORD) {
      const m = /[ \n.,]/.exec(text.slice(start));
      throw wordError(text.slice(start, m ? start + m.index : text.length));
    }
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      const end = text.indexOf('}', i);
      if (end < 0) throw new Error('"{" without a matching "}"');
      const name = text.slice(i + 1, end);
      if (!TOKENS.includes(name) && !(/^[0-9a-fA-F]{2}$/.test(name) && name.toLowerCase() !== 'fc'))
        throw new Error(`unknown code {${name}}. Use ${TOKENS.map(t => `{${t}}`).join(' ')}`);
      if (name === 'wait' || /^f[a-f]$/i.test(name)) width = 0;
      else {
        if (name === 'points') width = 0;
        grow(i, CODE_WIDTH[name] || 1);
      }
      i = end;
    } else if (ch === '.' && text[i + 1] === "'") {
      width = 0;
      i++;
    } else if (!(isLetter(ch) || ch === "'" || ch === '\n' || PUNCT.includes(ch))) {
      throw new Error(`the game has no "${ch}" character`);
    } else if (' .,\n'.includes(ch) || (ch === "'" && closesQuote(text, i))) {
      width = 0;
    } else {
      grow(i, 1);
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
