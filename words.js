// Works out what a song is about from its words. The words are read, counted and thrown away: never shown, never kept.
const T = (list) => list.map(([re, n]) => [new RegExp(re, 'giu'), n]);
const LOVE = T([
  ['\\b(love|loves|lovin|loving|lover|lovers)\\b', 1], ['\\b(in love|love you|i love|my love|loving you|fall(ing)? for you)\\b', 1.2], ['\\b(kiss|kisses|kissing|adore|darling|sweetheart|soulmate|valentine)\\b', 1], ['\\b(marry|married|bride|wedding|vows?)\\b', 1.5],
  ['\\b(baby|honey|heart|forever|the one|always)\\b', 0.4], ['\\b(beautiful|gorgeous|all of (me|you)|(crazy|mad|wild) (about|for) you|the way you|(her|his|your) (eyes|hair|lips|laugh|smile|face|skin|arms|touch|kiss|heart|love)|perfect|amazing|you re the (one|best)|my (girl|man|wife|baby|everything|world))\\b', 0.8], ['\\b(hold you|hold me|be mine|you re mine|i m yours|all yours|next to you|beside you|with you|need you|want you|stay with me)\\b', 0.8],
  ['\\b(amor|amores|amo|amar|amarte|te quiero|te amo|enamorad[oa]|beso|besos|besarte|contigo|corazon|mi vida|abrazo|abrazarte|casarme)\\b', 1], ['\\b(je t aime|mon amour|amour|baiser|ti amo|amore|bacio|te adoro|meu amor|beijo|ich liebe|liebe)\\b', 1],
  ['愛|爱|戀|恋|喜歡|喜欢|鍾意|钟意|吻|擁抱|拥抱|嫁|娶|情人|溫柔|温柔|好き|キス|사랑|좋아해|키스', 1], ['永遠|永远|陪你|陪我|牽手|牵手|你的眼|抱', 0.7]]);
const LOSS = T([
  ['\\b(goodbyes?|heartbreak|heartbroken|broken heart|bro?ke my heart|break(ing)? my heart|over you|get over|moved on|move on|br(ea|o)ke? up|breakup|it s over|isn t over|we re over|my ex)\\b', 1.6], ['\\b((don|didn|doesn) t love (me|you)|never loved|stopped loving|used to love|not in love|fell out of love|fall out of love|hate you|loved you|you loved|still love you|love me better|love myself)\\b', 1.8],
  ['\\b(without you|miss you|missing you|let you go|letting go|let me go|left me|leave me|leaving|you left|you re gone|i m gone|when you were|used to|someone else|somebody else|somebody new|someone like you|blonde girl|forget (me|you)|don t forget|nothing but the best|how (could you|you could|can you)|you (said|promised|told me)|(we|you) (were|had) (right|gold|good|happy|perfect)|settled down|second best|wasn t enough|not enough|fall(ing|s)? apart|too late|come back|all alone|by myself)\\b', 1], ['\\b(tears|cry|cried|crying|hurts?|hurting|lonely|gone|lied|lies|liar|sorry|regrets?|pain|alone|broke|broken|memories|bittersweet|fool|empty|numb|i heard|i guess|i wish|wish you|i thought|remember when)\\b', 0.7],
  ['\\b(adios|sin ti|te extrano|me dejaste|te fuiste|olvidar|olvidarte|llorar|lloro|lagrimas|dolor|soledad|mentira|mentiras)\\b', 1], ['分手|離開|离开|再見|再见|眼淚|眼泪|淚|泪|寂寞|孤單|孤单|忘記|忘记|失去|傷心|伤心|心碎|放手|さよなら|涙|이별|눈물|안녕', 1]]);
const tidy = (s) => s.toLowerCase().normalize('NFKD').replace(/(?<=\p{Script=Latin})\p{M}/gu, '').normalize('NFC').replace(/[’'`]/g, ' ').replace(/[^\p{L}\p{N}\n]+/gu, ' ');
export function about(text, title = '') {
  const s = tidy(text), cjk = (s.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu) || []).length, n = s.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu, ' ').split(/\s+/).filter(Boolean).length + cjk / 1.7;
  if (n < 25) return null; // too few words to say
  const sum = (l, x) => l.reduce((t, [re, w]) => t + (x.match(re) || []).length * w, 0), t = tidy(title);
  return { love: (sum(LOVE, s) + sum(LOVE, t) * 2) / n * 100, loss: (sum(LOSS, s) + sum(LOSS, t) * 2) / n * 100 };
}
// A love song, or with `sad` also one about losing it. The bar is where quiet love songs that never say "love" much still pass, and songs about
// something else mostly don't. `bar` is higher for telling whether a whole playlist is about love.
export const isLove = (a, sad = false, bar = 1.2) => !!a && (sad ? a.love + a.loss * 0.6 >= 2.6 && a.love >= 1 : a.love >= bar && a.love > a.loss * 1.6);
const NAME = /\b(love|lover|lovers|loving)\b|amor|romance|romantic|romantik|wedding|valentine|crush|sweetheart|date night|in my feels|soulmate|anniversary|boda|enamorad|愛|爱|戀|恋|情歌|情人|婚|사랑|❤|💕|💖|💗|💘|💞|💓|🥰|😍|💍|💌|♥/iu;
export const named = (name) => NAME.test(name) && !/love (of|for) (music|dance|running)|lovely|beloved/i.test(name);
