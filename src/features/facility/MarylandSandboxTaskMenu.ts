import growActions from "./marylandGrowActions.json";
import labels from "./marylandTaskLabels.json";

type Label = Readonly<(typeof labels)[number]>;
export type MarylandTaskMenuProps = {
  workspaceType: string;
  workspaceId: string;
  actorId: string;
  revision: string;
  menu: unknown;
  loading?: boolean;
  error?: boolean;
  disabled?: boolean;
  onReview?: (selector: string) => void;
};

const bySelector = new Map(labels.map(row => [row.selector, Object.freeze({ ...row })]));
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// The sandbox authority can approve at most one current decision per operator.
// Resolve the selector only against local labels, with no free-form fallback.
export function approvedTask(props: MarylandTaskMenuProps): Label | null | undefined {
  const { workspaceType, workspaceId, actorId, revision, menu } = props;
  if (props.loading || props.error || workspaceType !== "facility" ||
      typeof workspaceId !== "string" || !/^[A-Za-z0-9_-]+$/.test(workspaceId) ||
      typeof actorId !== "string" || !/^[A-Za-z0-9_-]+$/.test(actorId) ||
      typeof revision !== "string" || !revision.trim() ||
      !record(menu) || menu.workspaceType !== workspaceType || menu.workspaceId !== workspaceId ||
      menu.actorId !== actorId || menu.revision !== revision || !Array.isArray(menu.actions)) return;
  if (menu.actions.length === 0) return null;
  if (menu.actions.length !== 1) return;
  const item = menu.actions[0];
  if (!record(item) || typeof item.selector !== "string") return;
  if (!growActions.includes(item.selector)) return;
  const label = bySelector.get(item.selector);
  if (label && item.surface === label.surface && item.title === label.title && item.group === label.group)
    return label;
}
