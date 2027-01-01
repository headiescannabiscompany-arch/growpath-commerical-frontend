export async function apiRequest<T>(..._args: unknown[]): Promise<T> {
  throw new Error("No server in the offline simulator test");
}
