import { type ExperimentId, EXPERIMENTS } from '../../samples';
import { type Language, LANGUAGES, type Text } from '../../text';
import { Segments } from './Button';

const LANGUAGE_CHOICES = (Object.keys(LANGUAGES) as Language[]).map((key) => ({ key, label: key.toUpperCase(), name: LANGUAGES[key], lang: key }));

interface HeaderProps {
  readonly text: Text;
  readonly language: Language;
  readonly onLanguage: (language: Language) => void;
  readonly experiment: ExperimentId;
  readonly onExperiment: (experiment: ExperimentId) => void;
}

/** 題名と、実験と言語を選ぶ欄 */
export function Header({ text, language, onLanguage, experiment, onExperiment }: HeaderProps) {
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-1 max-[32rem]:gap-x-1">
      <h1 className="text-lg leading-7 font-bold whitespace-nowrap max-md:text-base max-[32rem]:text-sm">{text.title}</h1>
      <label className="flex min-w-0 items-center gap-1.5 text-sm text-muted">
        <span className="max-[26rem]:sr-only">{text.experiment}</span>
        <select value={experiment} onChange={({ target }) => onExperiment(target.value as ExperimentId)} className="min-w-0 rounded border border-line bg-raised px-1.5 py-0.5 text-sm font-semibold text-ink max-[32rem]:px-1 max-[32rem]:text-[0.8125rem]">
          {EXPERIMENTS.map(({ id }) => (
            <option key={id} value={id}>
              {text.experiments[id]}
            </option>
          ))}
        </select>
      </label>
      <div className="ml-auto shrink-0">
        <Segments label={text.language} current={language} choices={LANGUAGE_CHOICES} onChoose={onLanguage} />
      </div>
    </header>
  );
}
