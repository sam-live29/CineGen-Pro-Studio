import type {
  AspectRatio,
  CameraMove,
  ColorGrade,
  FrameRate,
  PlatformPresetId,
  TextAnimation,
  TransitionType,
  VideoStyleId,
} from '../types/studio';
import { PLATFORM_PRESETS } from '../data/platformPresets';
import { VIDEO_STYLES } from '../data/videoStyles';

export interface GenreArcBlueprint {
  id: string;
  label: string;
  beatCount: number;
  defaultDurationSec: number;
  negativeSpace: 'bottom' | 'left' | 'lower-half' | 'centered';
  endFrameStatic: boolean;
  keywords: string[];
  arcSummary: string;
}

export const GENRE_ARCS: GenreArcBlueprint[] = [
  { id: 'saas-launch', label: 'SaaS Product Launch', beatCount: 5, defaultDurationSec: 15, negativeSpace: 'bottom', endFrameStatic: true, keywords: ['saas', 'software', 'app', 'launch', 'startup'], arcSummary: 'Hook → Core UI → Workflow → Payoff → Logo CTA' },
  { id: 'social-app-ad', label: 'Social App Ad', beatCount: 5, defaultDurationSec: 10, negativeSpace: 'bottom', endFrameStatic: true, keywords: ['social', 'feed', 'chat', 'community', 'reels'], arcSummary: 'Feed → Moments → Community → Conversations → Logo' },
  { id: 'hardware-reveal', label: 'Hardware Keynote Reveal', beatCount: 4, defaultDurationSec: 15, negativeSpace: 'centered', endFrameStatic: true, keywords: ['hardware', 'device', 'phone', 'laptop', 'keynote'], arcSummary: 'Silhouette → Macro Detail → Form → End Slate' },
  { id: 'luxury-spotlight', label: 'Luxury Product Spotlight', beatCount: 5, defaultDurationSec: 20, negativeSpace: 'left', endFrameStatic: true, keywords: ['luxury', 'watch', 'fragrance', 'jewelry', 'premium'], arcSummary: 'Mood → Craft → Detail → Lifestyle → Mark' },
  { id: 'tutorial-explainer', label: 'Step-by-Step Explainer', beatCount: 5, defaultDurationSec: 25, negativeSpace: 'bottom', endFrameStatic: true, keywords: ['explainer', 'tutorial', 'guide', 'how-to', 'course'], arcSummary: 'Goal → Step 1 → Step 2 → Step 3 → Summary' },
  { id: 'founder-story', label: 'Founder & Craft Story', beatCount: 5, defaultDurationSec: 30, negativeSpace: 'bottom', endFrameStatic: true, keywords: ['founder', 'story', 'brand', 'craft', 'documentary'], arcSummary: 'Origin → Process → Turning Point → Belief → Mark' },
  { id: 'changelog-update', label: 'Feature / Changelog Drop', beatCount: 4, defaultDurationSec: 12, negativeSpace: 'bottom', endFrameStatic: true, keywords: ['changelog', 'update', 'release', 'feature', 'version'], arcSummary: 'Release Hook → Highlight A → Highlight B → CTA' },
  { id: 'event-teaser', label: 'Event & Launch Teaser', beatCount: 4, defaultDurationSec: 15, negativeSpace: 'centered', endFrameStatic: true, keywords: ['event', 'teaser', 'trailer', 'summit', 'countdown'], arcSummary: 'Tension → Scale → Date/Reveal → RSVP' },
  { id: 'lifestyle-showcase', label: 'Lifestyle & Hospitality', beatCount: 5, defaultDurationSec: 15, negativeSpace: 'bottom', endFrameStatic: true, keywords: ['cafe', 'coffee', 'food', 'wellness', 'skincare', 'travel'], arcSummary: 'Atmosphere → Sensory Detail → Ritual → Space → Brand' },
  { id: 'fintech-trust-spot', label: 'Trust & Enterprise Promo', beatCount: 4, defaultDurationSec: 20, negativeSpace: 'left', endFrameStatic: true, keywords: ['fintech', 'finance', 'b2b', 'enterprise', 'security'], arcSummary: 'Clarity Hook → Proof → Control → CTA' },
  { id: 'minimal-manifesto', label: 'Minimalist Brand Manifesto', beatCount: 4, defaultDurationSec: 15, negativeSpace: 'centered', endFrameStatic: true, keywords: ['manifesto', 'minimal', 'brand', 'lookbook', 'vision'], arcSummary: 'Opening Line → Contrast → Principle → Wordmark' },
];

export interface SkillRecipe {
  id: string; // e.g. "clean-saas__instagram-reels__social-app-ad"
  title: string;
  styleId: VideoStyleId;
  platformId: PlatformPresetId;
  genreId: string;
  aspectRatio: AspectRatio;
  resolution: string;
  frameRate: FrameRate;
  durationSec: number;
  beatCount: number;
  colorGrade: ColorGrade;
  transition: TransitionType;
  textAnimation: TextAnimation;
  overlayTone: 'light' | 'dark';
  vignette: boolean;
  cameraMoves: CameraMove[];
  negativeSpace: 'bottom' | 'left' | 'lower-half' | 'centered';
  arcSummary: string;
  searchText: string;
}

let cachedCatalog: SkillRecipe[] | null = null;

/**
 * Generates all 1,056 deterministic, executable video production recipes
 * (12 styles × 8 platforms × 11 genre arcs) using zero external bloat.
 */
export function listSkillRecipes(): SkillRecipe[] {
  if (cachedCatalog) return cachedCatalog;

  const styles = Object.values(VIDEO_STYLES);
  const platforms = Object.values(PLATFORM_PRESETS);
  const recipes: SkillRecipe[] = [];

  for (const style of styles) {
    for (const platform of platforms) {
      for (const genre of GENRE_ARCS) {
        const cameraMoves: CameraMove[] = [];
        for (let i = 0; i < genre.beatCount; i++) {
          if (genre.endFrameStatic && i === genre.beatCount - 1) {
            cameraMoves.push('static');
          } else {
            cameraMoves.push(style.defaultCameraMoves[i % style.defaultCameraMoves.length]);
          }
        }

        const id = `${style.id}__${platform.id}__${genre.id}`;
        const title = `${style.label} · ${platform.label} · ${genre.label}`;
        const searchText = [
          id,
          style.label,
          ...style.keywords,
          platform.label,
          platform.aspectRatio,
          ...platform.keywords,
          genre.label,
          ...genre.keywords,
          style.colorGrade,
          style.defaultTransition,
        ]
          .join(' ')
          .toLowerCase();

        recipes.push({
          id,
          title,
          styleId: style.id,
          platformId: platform.id,
          genreId: genre.id,
          aspectRatio: platform.aspectRatio,
          resolution: platform.resolution,
          frameRate: platform.frameRate,
          durationSec: genre.defaultDurationSec,
          beatCount: genre.beatCount,
          colorGrade: style.colorGrade,
          transition: style.defaultTransition,
          textAnimation: style.textAnimation,
          overlayTone: style.tone,
          vignette: style.vignette,
          cameraMoves,
          negativeSpace: genre.negativeSpace,
          arcSummary: genre.arcSummary,
          searchText,
        });
      }
    }
  }

  cachedCatalog = recipes;
  return recipes;
}

/**
 * Searches the 1,056-recipe catalog by natural-language keywords (style, platform, ratio, or genre).
 */
export function searchSkillRecipes(query: string, limit = 10): SkillRecipe[] {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0);
  const catalog = listSkillRecipes();
  if (tokens.length === 0) return catalog.slice(0, Math.max(1, limit));

  return catalog
    .map((recipe) => {
      let score = 0;
      for (const tok of tokens) {
        if (recipe.searchText.includes(tok)) score += 1;
        if (recipe.styleId.includes(tok) || recipe.platformId.includes(tok) || recipe.genreId.includes(tok)) {
          score += 0.5;
        }
      }
      return { recipe, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, limit))
    .map((entry) => entry.recipe);
}
