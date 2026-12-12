// A timed-out write may still finish on the server. Never automatically retry it.
export function withSoilDeadline<T>(request: Promise<T>, savedRun = false): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () =>
        reject(
          new Error(
            savedRun
              ? "The calculation is saved, but its recipe record could not be confirmed within 30 seconds. Open Saved Runs before trying again."
              : "Soil calculation did not finish within 30 seconds. Check your connection and Saved Runs before trying again; the request may have saved."
          )
        ),
      30000
    );
    request.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}
