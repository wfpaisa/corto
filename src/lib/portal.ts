export function portal(
  node: HTMLElement,
  target: HTMLElement | string = document.body,
) {
  let host: HTMLElement | null = null;

  const attach = (to: HTMLElement | string) => {
    host =
      typeof to === "string" ? document.querySelector<HTMLElement>(to) : to;
    host?.appendChild(node);
  };

  attach(target);

  return {
    update(to: HTMLElement | string) {
      attach(to);
    },
    destroy() {
      if (node.parentNode === host) host?.removeChild(node);
    },
  };
}
