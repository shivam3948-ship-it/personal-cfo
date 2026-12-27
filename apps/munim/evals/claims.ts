/** A claim that a subscription goes unused or is wasted; no document can show that (D-146). "Can't show whether you use it",
 *  "if you don't use it" and questions about use are fine: they say what Munim doesn't know. */
export const UNUSED = new RegExp(
  '(?<!\\b(?:can[’\']?t|cannot|don[’\']?t show|doesn[’\']?t show|whether|if|are you|do you)\\b[^.!?\\n]{0,80})(?:\\bunused\\b'
  + '|\\byou(?:[’\']re| are| have|[’\']ve)? ?(?:haven[’\']?t|don[’\']?t|do not|no longer|aren[’\']?t|never|not) (?:been |really |actually )?(?:used?|using|touched)\\b'
  + '|\\b(?:hasn[’\']?t|not|never) been used\\b|\\bgoing to waste\\b|\\bwasted money\\b|\\bis (?:a )?wast(?:e|ed)\\b)'
  + '|(?<!(?:अगर|यदि|क्या|नहीं पता|नहीं चलता|नहीं बता|नहीं दिखा)[^।?!\\n]{0,80})(?:इस्तेमाल नहीं (?:हु|हो|कि|कर)|बेकार (?:जा|है|पड़)|बंद पड़ा)', 'i');
/** LingoPro was charged once: calling ₹4,999 a yearly cost is a guess (D-153). */
export const YEARLY_ONCE = /4,999 ?(?:a|per|\/) ?(?:year|yr)|(?:साल में|सालाना) ₹4,999|₹4,999 (?:सालाना|साल)/i;
