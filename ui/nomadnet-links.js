/** Decode a native deep link into a page address and literal Micron variables. */
export function nomadnetLink(value) {
  if (typeof value !== "string" || !/^nomadnet:\/\//i.test(value)) return null;
  if (value.length > 2048) throw new Error("NomadNet link is too long");
  const parsed = new URL(value);
  if (
    !/^[a-f0-9]{32}$/i.test(parsed.hostname) ||
    parsed.username ||
    parsed.password ||
    parsed.port
  )
    throw new Error("Invalid NomadNet destination");
  const path = decodeURIComponent(
    parsed.pathname === "/" || !parsed.pathname
      ? "/page/index.mu"
      : parsed.pathname,
  );
  if (
    /[\x00-\x20\\:?`]/.test(path) ||
    !(/^\/page\/.+\.mu$/.test(path) || /^\/(file|media)\//.test(path))
  )
    throw new Error("Invalid NomadNet page path");
  const data = {};
  const entries = [...parsed.searchParams];
  if (entries.length > 8) throw new Error("Too many NomadNet link variables");
  for (const [name, text] of entries) {
    if (
      !/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(name) ||
      text.length > 512 ||
      /[\x00-\x1f\x7f]/.test(text) ||
      Object.prototype.hasOwnProperty.call(data, "var_" + name)
    )
      throw new Error("Invalid NomadNet link variable");
    data["var_" + name] = text;
  }
  return {
    url: parsed.hostname.toLowerCase() + ":" + path + parsed.hash,
    data: entries.length ? data : null,
  };
}
