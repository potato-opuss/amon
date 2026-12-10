import {SYSTEM_PROMPT} from './config';
import {readJson, writeJson} from './native';

export type AppSettings = {
  thinking: boolean;
  nCtx: number;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
  voiceReply: boolean;
  speechRate: number;
};

export const CONTEXT_OPTIONS = [1024, 2048, 3072, 4096];
export const TEMPERATURE_MIN = 0.1;
export const TEMPERATURE_MAX = 0.9;
export const MAX_TOKENS_MIN = 96;
export const MAX_TOKENS_MAX = 640;
export const SPEECH_RATE_MIN = 0.6;
export const SPEECH_RATE_MAX = 1.4;

export const DEFAULT_SETTINGS: AppSettings = {
  thinking: false,
  nCtx: 2048,
  temperature: 0.3,
  maxTokens: 256,
  systemPrompt: SYSTEM_PROMPT,
  voiceReply: true,
  speechRate: 1,
};

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function nearestContext(value: number): number {
  return CONTEXT_OPTIONS.reduce((best, option) =>
    Math.abs(option - value) < Math.abs(best - value) ? option : best,
  );
}

export function normalizeSettings(raw: Partial<AppSettings> | null | undefined): AppSettings {
  const source = raw ?? {};
  const systemPrompt =
    typeof source.systemPrompt === 'string'
      ? source.systemPrompt.slice(0, 4000)
      : DEFAULT_SETTINGS.systemPrompt;
  return {
    thinking: source.thinking === true,
    nCtx: nearestContext(
      clamp(source.nCtx ?? DEFAULT_SETTINGS.nCtx, 512, 8192, DEFAULT_SETTINGS.nCtx),
    ),
    temperature: Math.round(
      clamp(
        source.temperature ?? DEFAULT_SETTINGS.temperature,
        TEMPERATURE_MIN,
        TEMPERATURE_MAX,
        DEFAULT_SETTINGS.temperature,
      ) * 10,
    ) / 10,
    maxTokens: Math.round(
      clamp(
        source.maxTokens ?? DEFAULT_SETTINGS.maxTokens,
        MAX_TOKENS_MIN,
        MAX_TOKENS_MAX,
        DEFAULT_SETTINGS.maxTokens,
      ) / 16,
    ) * 16,
    systemPrompt,
    voiceReply: source.voiceReply !== false,
    speechRate: Math.round(
      clamp(
        source.speechRate ?? DEFAULT_SETTINGS.speechRate,
        SPEECH_RATE_MIN,
        SPEECH_RATE_MAX,
        DEFAULT_SETTINGS.speechRate,
      ) * 10,
    ) / 10,
  };
}

export async function loadSettings(): Promise<AppSettings> {
  const raw = await readJson<Partial<AppSettings> | null>('settings', null);
  return normalizeSettings(raw);
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await writeJson('settings', settings);
}
