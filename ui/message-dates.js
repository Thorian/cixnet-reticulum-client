export function dayKey(timestamp) {
  const date = new Date(timestamp * 1000);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function dayLabel(timestamp, now = new Date()) {
  if (dayKey(timestamp) === dayKey(now.getTime() / 1000)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(timestamp) === dayKey(yesterday.getTime() / 1000))
    return "Yesterday";
  const date = new Date(timestamp * 1000);
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

export function dateSeparator(timestamp) {
  const row = document.createElement("div");
  row.className = "message-date";
  const time = document.createElement("time");
  time.dateTime = new Date(timestamp * 1000).toISOString();
  time.textContent = dayLabel(timestamp);
  row.append(time);
  return row;
}
