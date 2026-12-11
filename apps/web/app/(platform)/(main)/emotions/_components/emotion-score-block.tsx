import { EmotionLabel } from '@repo/shared';
import {
  getEmotionColor,
  getEmotionEmoji,
  getEmotionLabel,
  getDistributionCount,
} from '../lib/emotion-mappers';

const EMOTION_KEYS: EmotionLabel[] = [
  'JOY',
  'SADNESS',
  'ANGER',
  'FEAR',
  'DISGUST',
  'SURPRISE',
  'NEUTRAL',
];

const formatPercent = (value: number) => {
  const pct = value > 1 ? value : value * 100;
  return `${pct.toFixed(1)}%`;
};

const ScoreRow = ({
  emotion,
  value,
}: {
  emotion: EmotionLabel;
  value: number;
}) => {
  const emotionLabel = getEmotionLabel(emotion);
  const emotionEmoji = getEmotionEmoji(emotion);
  const emotionColor = getEmotionColor(emotion);
  const percent = Math.min(value > 1 ? value : value * 100, 100);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm text-slate-700 dark:text-slate-300">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-base leading-none">{emotionEmoji}</span>
          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
            {emotionLabel}
          </span>
        </div>
        <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700">
          {formatPercent(value)}
        </span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-800">
        <div
          className="h-2.5 rounded-full shadow-[0_0_0_1px_rgba(255,255,255,0.35)_inset]"
          style={{
            width: `${percent}%`,
            backgroundColor: emotionColor,
          }}
        />
      </div>
    </div>
  );
};

export const EmotionScoreBlock = ({
  scores,
}: {
  scores: Record<string, number>;
}) => (
  <div className="grid gap-4">
    {EMOTION_KEYS.map((emotion) => (
      <ScoreRow key={emotion} emotion={emotion} value={getDistributionCount(scores, emotion)} />
    ))}
  </div>
);
