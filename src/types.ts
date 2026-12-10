export type UIMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
};

export function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
