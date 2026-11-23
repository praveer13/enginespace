import type { Category } from '@es/sim/trace'
import { GAP_WORD } from '@/copy/terms'
import { CATEGORY_WORDS } from '@/trace/marks'

/*
 * Trace attribution's words on its page: the four categories as the plates over the lanes and the list's radios print them, with the form's
 * word read from `GAP_WORD` (TR3's design, item 2). A category is never named by its colour alone: every place that names one draws its
 * glyph beside it.
 */

/** A category's name on screen. The stretch in which the GPU idles while the main thread works is `GAP_WORD`'s. */
export const categoryTerm = (category: Category): string => (category === 'cpu-gap' ? GAP_WORD : CATEGORY_WORDS[category].term)

/** What a category means, in a few words. */
export const categoryMeaning = (category: Category): string => CATEGORY_WORDS[category].meaning
