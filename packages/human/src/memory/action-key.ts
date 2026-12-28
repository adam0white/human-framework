/** The key and action length together identify one action and optional target.
 * Keep plain action IDs unchanged. Count UTF-16 code units, as in slice. */
export type ActionKey = { key: string; actionLength?: number };

export function actionKey(action: string, target?: string): ActionKey {
  if (target !== undefined) return { key: `${action}@${target}`, actionLength: action.length };
  return action.includes('@') ? { key: action, actionLength: action.length } : { key: action };
}

export function sameKey(a: ActionKey, b: ActionKey): boolean {
  return a.key === b.key && a.actionLength === b.actionLength;
}

export function keyIdentity({ key, actionLength }: ActionKey): string {
  return `${actionLength ?? key?.length}:${key}`;
}

/** A legacy separator is recoverable only if exactly one binding fits. */
export function resolveActionKey(
  { key, actionLength }: ActionKey,
  actionKnown: (id: string) => boolean,
  targetKnown: (id: string) => boolean,
): { action: string; target?: string } {
  if (actionLength !== undefined) {
    if (Number.isSafeInteger(actionLength) && actionLength > 0) {
      if (actionLength === key.length) return { action: key };
      if (key[actionLength] === '@' && actionLength + 1 < key.length)
        return { action: key.slice(0, actionLength), target: key.slice(actionLength + 1) };
    }
    throw new RangeError('Invalid action length');
  }
  if (!key.includes('@')) return { action: key };
  let match: { action: string; target?: string } | undefined = actionKnown(key) ? { action: key } : undefined;
  for (let i = key.indexOf('@'); i >= 0; i = key.indexOf('@', i + 1)) {
    const action = key.slice(0, i),
      target = key.slice(i + 1);
    if (!action || !target || !actionKnown(action) || !targetKnown(target)) continue;
    if (match) throw new RangeError('Cannot identify legacy action and target');
    match = { action, target };
  }
  if (!match) throw new RangeError('Cannot identify legacy action and target');
  return match;
}
