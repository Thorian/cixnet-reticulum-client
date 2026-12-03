/** Room directories arrive as notices; they belong in the directory, not chat. */
export function publicRooms(entries = []) {
  const rooms = new Map();
  for (const entry of entries) {
    const name = entry.name?.trim().toLowerCase();
    if (name && !rooms.has(name)) rooms.set(name, { ...entry, name });
  }
  return [...rooms.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function directoryNotice(message, rooms) {
  if (message.kind !== 21 || typeof message.body !== "string") return false;
  const text = message.body.trim();
  if (
    text === "No public rooms registered" ||
    text.startsWith("Registered public rooms:")
  )
    return true;
  return rooms.some(
    (room) => text === room.name || text === `${room.name} - ${room.topic}`,
  );
}

export function roomMatches(room, query) {
  return `${room.name} ${room.topic || ""}`
    .toLowerCase()
    .includes(query.trim().toLowerCase());
}
export function hubMatches(hub, query) {
  return (
    `${hub.name} ${hub.address}`.toLowerCase().includes(query) ||
    (hub.rooms || []).some((name) => roomMatches({ name }, query)) ||
    publicRooms(hub.availableRooms).some((room) => roomMatches(room, query))
  );
}

/** Joined rooms form one inbox, independent of their hub's directory. */
export function joinedRooms(hubs, query = "") {
  const entries = [];
  for (const hub of hubs) {
    if (hub.saved === false) continue;
    for (const room of new Set(hub.rooms || [])) {
      if (!`${room} ${hub.name}`.toLowerCase().includes(query.toLowerCase()))
        continue;
      entries.push({ hub, room, unread: hub.unread?.[room] || 0 });
    }
  }
  return entries.sort(
    (a, b) =>
      (b.hub.activity?.[b.room] || 0) - (a.hub.activity?.[a.room] || 0) ||
      a.room.localeCompare(b.room) ||
      a.hub.name.localeCompare(b.hub.name),
  );
}
