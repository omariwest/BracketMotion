// BERT's uncased WordPiece, as all-MiniLM-L6-v2 expects it. Compared with the
// reference tokenizer by parity.py and semantic.mjs.
const PUNCTUATION = /[!-/:-@[-`{-~\p{P}]/u;
export function wordpiece(vocabText) {
  const vocab = new Map(vocabText.split(/\r?\n/).map((word, i) => [word, i]));
  const [cls, sep, unk] = ["[CLS]", "[SEP]", "[UNK]"].map((word) => vocab.get(word));
  return (text, most = 128) => {
    const cleaned = [...text.normalize("NFD")].flatMap((c) => (/\p{Mn}/u.test(c) ? [] : /\s/u.test(c) ? [" "] : /[\p{Cc}\p{Cf}\ufffd]/u.test(c) ? [] : [c])).join("").toLowerCase();
    const words = [];
    for (const part of cleaned.split(/\s+/).filter(Boolean)) {
      let word = "";
      for (const c of part) {
        const cjk = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u.test(c);
        if (PUNCTUATION.test(c) || cjk) { if (word) words.push(word); words.push(c); word = ""; } else word += c;
      }
      if (word) words.push(word);
    }
    const ids = [];
    for (const word of words) {
      const letters = [...word];
      const pieces = [];
      for (let at = 0; at < letters.length;) {
        let end = letters.length, id;
        for (; end > at; end--) if ((id = vocab.get((at ? "##" : "") + letters.slice(at, end).join(""))) !== undefined) break;
        if (end === at || letters.length > 100) { pieces.length = 0; pieces.push(unk); break; }
        pieces.push(id);
        at = end;
      }
      ids.push(...pieces);
    }
    return [cls, ...ids.slice(0, most - 2), sep];
  };
}
