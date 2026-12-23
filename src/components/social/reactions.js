export const reactions = [
    { type: 'like', code: '&#x1F44D;', emoji: '👍', en: 'Like', bn: 'লাইক', color: '#215c49' },
    { type: 'love', code: '&#x2764;', emoji: '❤️', en: 'Love', bn: 'ভালোবাসা', color: '#c93c55' },
    { type: 'care', code: '&#x1F917;', emoji: '🤗', en: 'Care', bn: 'যত্ন', color: '#8a5b15' },
    { type: 'wow', code: '&#x1F62E;', emoji: '😮', en: 'Wow', bn: 'বিস্ময়', color: '#8a5b15' }
];
export function reactionFor(like) {
    if (!like) return null;
    return reactions.find(item => item.type === like.reaction_type || item.code === like.emoji_html_code)
        || (like.emoji_html_code === '&#xe022;' ? reactions[1] : reactions[0]);
}
