import type {z} from 'zod';
import {ReviewSchema} from './validation';
export function separateStyleSuggestions(review:z.infer<typeof ReviewSchema>){
 const preference=/\b(more (precise|natural|formal|professional|appropriate)|preferred|slightly informal|stylistic|style preference|business contexts|technical contexts|sounds better)\b|более (точн|естествен|формальн)|стилистическ/i;
 const alternatives=review.errors.filter(e=>preference.test(e.explanation));
 return {...review,estimatedLevel:null,errors:review.errors.filter(e=>!alternatives.includes(e)),alternativeExpressions:[...review.alternativeExpressions,...alternatives.map(e=>`${e.corrected} (optional style suggestion)`) ],limitations:[...review.limitations,'The local model has not been calibrated as a CEFR examiner. This feedback does not update confirmed skill levels.',...(alternatives.length?['Style preferences were excluded from confirmed errors.']:[])]};
}
