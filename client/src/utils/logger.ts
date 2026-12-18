export function logWarn(message: string, error?: unknown): void {
  if (error === undefined) {
    console.warn(message);
    return;
  }
  console.warn(message, error);
}

export function logError(message: string, error?: unknown): void {
  if (error === undefined) {
    console.error(message);
    return;
  }
  console.error(message, error);
}
