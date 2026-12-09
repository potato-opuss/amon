import {initLlama, LlamaContext} from 'llama.rn';
import {SYSTEM_PROMPT} from './config';

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

let context: LlamaContext | null = null;
let loadedPath: string | null = null;
let loading: Promise<LlamaContext> | null = null;

export function isLoaded(path?: string): boolean {
  return !!context && (!path || path === loadedPath);
}

export function cleanModelText(text: string): string {
  return text
    .replace(/<\|?think\|?>[\s\S]*?<\|?\/think\|?>/gi, '')
    .replace(/<\|im_start\|>[\s\S]*$/gi, '')
    .replace(/<\|im_end\|>/gi, '')
    .replace(/^\s*(Amon|Asistan)\s*:\s*/i, '')
    .trim();
}

export async function loadModel(path: string): Promise<void> {
  if (context && loadedPath === path) return;
  if (loading) {
    await loading.catch(() => undefined);
    if (context && loadedPath === path) return;
  }
  if (context) {
    await context.release();
    context = null;
    loadedPath = null;
  }
  loading = initLlama({
    model: path,
    n_ctx: 2048,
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
  } finally {
    loading = null;
  }
}

export async function unloadModel(): Promise<void> {
  if (loading) {
    await loading.catch(() => undefined);
  }
  if (context) {
    await context.release();
    context = null;
    loadedPath = null;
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
  onToken: (text: string) => void;
  onLoadProgress?: (progress: number) => void;
};

export async function generate({
  path,
  history,
  onToken,
}: GenerateOptions): Promise<{text: string; cancelled: boolean}> {
  if (!context || loadedPath !== path) {
    await loadModel(path);
  }
  if (!context) throw new Error('Model yüklenemedi.');

  const messages: ChatMessage[] = [
    {role: 'system', content: SYSTEM_PROMPT},
    ...history
      .filter(message => message.role !== 'system')
      .slice(-12)
      .map(message => ({
        role: message.role,
        content: message.content.slice(0, 4000),
      })),
  ];

  let streamed = '';
  let cancelled = false;

  try {
    const result = await context.completion(
      {
        messages,
        enable_thinking: false,
        jinja: true,
        chat_template_kwargs: {enable_thinking: false},
        n_predict: 320,
        temperature: 0.7,
        top_k: 40,
        top_p: 0.9,
        min_p: 0.05,
        penalty_repeat: 1.08,
        stop: ['<|im_end|>', '<|endoftext|>', '<|im_start|>'],
      },
      data => {
        if (data.token) {
          streamed += data.token;
          onToken(streamed);
        }
      },
    );
    const finalText = cleanModelText(result.text || streamed);
    return {text: finalText, cancelled};
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/stop|cancel|abort/i.test(message)) {
      cancelled = true;
      return {text: cleanModelText(streamed), cancelled};
    }
    throw error;
  }
}
