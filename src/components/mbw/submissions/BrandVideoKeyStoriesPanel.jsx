import { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Cog,
  Mountain,
  Plus,
} from 'lucide-react';
import {
  BRAND_VIDEO_PRACTICE_STORY,
  BRAND_VIDEO_STORY_FRAMEWORK,
  STORY_YEAR_OPTIONS,
  storyHasContent,
} from '../../../data/formTemplates/brandVideoScriptTemplate';

const STORY_ICONS = {
  mountain: Mountain,
  cog: Cog,
  chart: BarChart3,
  award: Award,
};

function whatYouDidValue(fields, n) {
  const meth = String(fields[`story${n}Methodology`] || '').trim();
  const hero = String(fields[`story${n}Heroine`] || '').trim();
  if (meth && hero) return `${hero}\n\n${meth}`;
  return meth || hero;
}

export default function BrandVideoKeyStoriesPanel({
  fields,
  locked,
  changed,
  onUpdate,
  onPatch,
  onActiveStoryChange,
}) {
  const [activeStory, setActiveStory] = useState(1);
  const [showStory3, setShowStory3] = useState(() => storyHasContent(fields, 3));

  useEffect(() => {
    if (storyHasContent(fields, 3)) setShowStory3(true);
  }, [fields]);

  useEffect(() => {
    onActiveStoryChange?.(activeStory);
  }, [activeStory, onActiveStoryChange]);

  const stories = showStory3 || storyHasContent(fields, 3) ? [1, 2, 3] : [1, 2];
  const n = activeStory;

  const pickStory = (id) => setActiveStory(id);

  const applyPracticeStory = () => {
    if (locked) return;
    onPatch(BRAND_VIDEO_PRACTICE_STORY);
    setActiveStory(1);
    setShowStory3(false);
  };

  const setWhatYouDid = (value) => {
    onUpdate(`story${n}Methodology`, value);
    if (fields[`story${n}Heroine`]) onUpdate(`story${n}Heroine`, '');
  };

  return (
    <div className="brand-video-stories">
      <div className="brand-video-stories__tabs" role="tablist" aria-label="Story number">
        {[1, 2].map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeStory === id}
            className={`brand-video-stories__tab${activeStory === id ? ' is-active' : ''}`}
            onClick={() => pickStory(id)}
          >
            Story {id}
          </button>
        ))}
        {stories.includes(3) ? (
          <button
            type="button"
            role="tab"
            aria-selected={activeStory === 3}
            className={`brand-video-stories__tab${activeStory === 3 ? ' is-active' : ''}`}
            onClick={() => pickStory(3)}
          >
            Story 3
          </button>
        ) : (
          <button
            type="button"
            className="brand-video-stories__tab brand-video-stories__tab--ghost"
            disabled={locked}
            onClick={() => {
              setShowStory3(true);
              pickStory(3);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            Add third story
          </button>
        )}
        <button
          type="button"
          className="brand-video-stories__practice btn btn-outline btn-sm"
          disabled={locked}
          onClick={applyPracticeStory}
        >
          <BookOpen size={16} aria-hidden="true" />
          Use a practice story
        </button>
      </div>

      <div className="brand-video-stories__meta">
        <label className="brand-video-stories__meta-field">
          <span>Year</span>
          <select
            id={`story${n}Year`}
            disabled={locked}
            value={fields[`story${n}Year`] || ''}
            onChange={(e) => onUpdate(`story${n}Year`, e.target.value)}
            required={n < 3 && !locked}
          >
            <option value="">Select year</option>
            {STORY_YEAR_OPTIONS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label className="brand-video-stories__meta-field brand-video-stories__meta-field--grow">
          <span>Story heading</span>
          <input
            id={`story${n}YearHeading`}
            type="text"
            readOnly={locked}
            value={fields[`story${n}YearHeading`] || ''}
            placeholder="e.g. Cut month-end close from 10 to 6 days"
            onChange={(e) => onUpdate(`story${n}YearHeading`, e.target.value)}
            required={n < 3 && !locked}
          />
        </label>
      </div>

      {BRAND_VIDEO_STORY_FRAMEWORK.map((row) => {
        const key = `story${n}${row.suffix}`;
        const Icon = STORY_ICONS[row.icon];
        const value =
          row.suffix === 'Methodology' ? whatYouDidValue(fields, n) : fields[key] || '';

        return (
          <div
            key={row.suffix}
            className={`brand-video-field brand-video-stories__field${changed?.has(key) ? ' is-changed' : ''}`}
          >
            <div className="brand-video-field__head">
              <span className="brand-video-field__icon" aria-hidden="true">
                <Icon size={18} />
              </span>
              <label className="brand-video-field__label" htmlFor={key}>
                {row.label}
              </label>
            </div>
            <textarea
              id={key}
              rows={row.rows || 3}
              readOnly={locked}
              value={value}
              placeholder={locked ? '' : row.placeholder}
              onChange={(e) =>
                row.suffix === 'Methodology'
                  ? setWhatYouDid(e.target.value)
                  : onUpdate(key, e.target.value)
              }
              required={n < 3 && !locked && row.required !== false}
            />
          </div>
        );
      })}
    </div>
  );
}