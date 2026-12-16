// Some connections stall without rejecting the import.
export async function download<T>(request: Promise<T>): Promise<T> {
  let timer: number | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => {
          reject(new Error('Failed to fetch the file in time'));
        }, 20000);
      }),
    ]);
  } finally {
    window.clearTimeout(timer);
  }
}
