import type { useNavigationContainerRef } from "expo-router";

type NavigationRef = ReturnType<typeof useNavigationContainerRef>;

function makeDetachableListener() {
  let callback: (() => void) | undefined;
  return {
    listen: () => callback?.(),
    attach(next: () => void) {
      callback = next;
    },
    detach() {
      callback = undefined;
    }
  };
}

export function runWhenCourseGiftNavigationReady(
  navigation: NavigationRef,
  onReady: () => void
): void | (() => void) {
  if (navigation.isReady()) {
    onReady();
    return;
  }

  const queuedBeforeAttachment = navigation.current === null;
  const mountedContainers = new Set<NonNullable<NavigationRef["current"]>>();
  const listener = makeDetachableListener();
  let active = true;
  const unsubscribe = navigation.addListener("state", listener.listen);

  function observeAttachment() {
    const current = navigation.current;
    if (queuedBeforeAttachment && current) mountedContainers.add(current);
  }

  function cancel() {
    if (!active) return;
    active = false;
    // An unobserved retired container may keep the forwarded callback. Drop the
    // work it closes over even when the ref can no longer expose that container.
    listener.detach();
    unsubscribe();
    observeAttachment();
    for (const mounted of mountedContainers) {
      mounted.removeListener("state", listener.listen);
    }
  }

  function onState() {
    if (!active) return;
    observeAttachment();
    if (!navigation.isReady()) return;
    cancel();
    onReady();
  }

  listener.attach(onState);
  onState();
  return cancel;
}
