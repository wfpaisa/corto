export function iconClass(name = "help-circle"): string {
  return `icon icon-${/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) ? name : "help-circle"}`;
}
