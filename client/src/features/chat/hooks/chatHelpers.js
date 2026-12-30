export function mergeConversation(current, fetched, hiddenIds) {
  const currentById = new Map(current.map((m) => [m.id, m]));
  const visibleFetched = fetched.filter((m) => !hiddenIds.has(m.id));
  const fetchedIds = new Set(visibleFetched.map((m) => m.id));

  const merged = visibleFetched.map((m) => {
    const live = currentById.get(m.id);
    return live
      ? {
          ...m,
          body: m.deleted_for_everyone_at
            ? m.body
            : live.edited_at
              ? live.body
              : m.body,
          edited_at: m.deleted_for_everyone_at ? null : live.edited_at || m.edited_at,
          deleted_for_everyone_at:
            m.deleted_for_everyone_at || live.deleted_for_everyone_at || null,
          clientId: live.clientId,
          delivered_at: m.delivered_at || live.delivered_at || null,
          read_at: m.read_at || live.read_at || null,
        }
      : m;
  });

  const extras = current.filter((m) => !fetchedIds.has(m.id));
  return [...merged, ...extras];
}

export function upsertMessage(list, message) {
  const idx = list.findIndex(
    (m) => m.id === message.id || (message.clientId && m.clientId === message.clientId)
  );
  if (idx === -1) return [...list, message];

  const prev = list[idx];
  const merged = {
    ...prev,
    ...message,
    delivered_at: message.delivered_at || prev.delivered_at || null,
    read_at: message.read_at || prev.read_at || null,
    pending: false,
    failed: false,
  };

  const next = [];
  list.forEach((m, i) => {
    if (i === idx) next.push(merged);
    else if (!(message.clientId && m.clientId === message.clientId)) next.push(m);
  });
  return next;
}

export function prependOlder(current, older) {
  const ids = new Set(current.map((message) => message.id));
  return [
    ...older.filter((message) => !ids.has(message.id)),
    ...current,
  ];
}
