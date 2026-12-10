import {initLlama, LlamaContext} from 'llama.rn';
import {AppSettings, DEFAULT_SETTINGS} from './settings';

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

let context: LlamaContext | null = null;
let loadedPath: string | null = null;
let loadedContextSize: number | null = null;
let loading: Promise<LlamaContext> | null = null;

export function isLoaded(path?: string): boolean {
  return (
    !!context &&
    (!path || path === loadedPath) &&
    (path === undefined || loadedContextSize !== null)
  );
}

/**
 * Modelin düşünme bloklarını ve şablon kalıntılarını temizler.
 * Akış sırasında kapanmamış bir düşünme bloğu varsa, görünür cevabı
 * erken göstermemek için blok sonuna kadar gizler.
 */
export function cleanModelText(text: string): string {
  let out = text
    .replace(/<\|?think\|?>[\s\S]*?<\|?\/think\|?>/gi, '')
    .replace(/<\|?thinking\|?>[\s\S]*?<\|?\/thinking\|?>/gi, '')
    .replace(/<\|im_start\|>[\s\S]*$/gi, '')
    .replace(/<\|im_end\|>/gi, '')
    .replace(/<\|endoftext\|>/gi, '')
    .replace(/<\|eot_id\|>/gi, '');

  const openThink = out.search(/<\|?think\|?>|<\|?thinking\|?>/i);
  if (openThink >= 0) {
    out = out.slice(0, openThink);
  }

  return out
    .replace(/^\s*(Amon|Asistan)\s*:\s*/i, '')
    .replace(/^\s*```[a-zA-Z]*\s*\n?/, '')
    .replace(/\n?\s*```\s*$/, '')
    .trim();
}

export async function unloadModel(): Promise<void> {
  if (loading) {
    await loading.catch(() => undefined);
  }
  if (context) {
    const current = context;
    context = null;
    loadedPath = null;
    loadedContextSize = null;
    try {
      await current.release();
    } catch {
      // Bağlam zaten bırakılmış olabilir.
    }
  }
}

export async function loadModel(path: string, nCtx: number): Promise<void> {
  if (context && loadedPath === path && loadedContextSize === nCtx) return;
  if (loading) {
    await loading.catch(() => undefined);
    if (context && loadedPath === path && loadedContextSize === nCtx) return;
  }
  await unloadModel();

  loading = initLlama({
    model: path,
    n_ctx: nCtx,
    n_batch: 256,
    n_threads: 4,
    n_gpu_layers: 0,
    use_mlock: false,
    use_mmap: true,
    embedding: false,
  });
  try {
    context = await loading;
    loadedPath = path;
    loadedContextSize = nCtx;
  } finally {
    loading = null;
  }
}

export async function stopGeneration(): Promise<void> {
  try {
    await context?.stopCompletion();
  } catch {
    // Zaten durmuş olabilir.
  }
}

type GenerateOptions = {
  path: string;
  history: ChatMessage[];
  settings?: AppSettings;
  onToken?: (text: string) => void;
};

export async function generate({
  path,
  history,
  settings = DEFAULT_SETTINGS,
  onToken,
}: GenerateOptions): Promise<{text: string; cancelled: boolean}> {
  await loadModel(path, settings.nCtx);
  if (!context) throw new Error('Model yüklenemedi.');

  const system = (settings.systemPrompt?.trim() || DEFAULT_SETTINGS.systemPrompt).slice(
    0,
    Math.max(500, settings.nCtx * 2),
  );
  const charBudget = Math.max(600, settings.nCtx * 2 - system.length);
  let used = 0;
  const recent: ChatMessage[] = [];
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const message = history[i];
    if (message.role === 'system') continue;
    const content = message.content.slice(0, 4000);
    if (used + content.length > charBudget && recent.length > 0) break;
    recent.unshift({role: message.role, content});
    used += content.length;
    if (recent.length >= 16) break;
  }

  const messages: ChatMessage[] = [{role: 'system', content: system}, ...recent];
  let streamed = '';
  let cancelled = false;

  try {
    const result = await context.completion(
      {
        messages,
        enable_thinking: settings.thinking,
        jinja: true,
        chat_template_kwargs: {enable_thinking: settings.thinking},
        n_predict: settings.maxTokens,
        temperature: settings.temperature,
        top_k: 30,
        top_p: 0.9,
        min_p: 0.05,
        penalty_repeat: 1.15,
        penalty_last_n: 128,
        stop: ['<|im_end|>', '<|endoftext|>', '<|im_start|>', '<|eot_id|>'],
      },
      data => {
        if (data.token) {
          streamed += data.token;
          onToken?.(cleanModelText(streamed));
        }
      },
    );
    const finalText = cleanModelText(result.text || streamed);
    return {text: finalText, cancelled};
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/stop|cancel|abort|i̇ptal|iptal/i.test(message)) {
      cancelled = true;
      return {text: cleanModelText(streamed), cancelled};
    }
    throw error;
  }
}
