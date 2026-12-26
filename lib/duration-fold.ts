function findPart(root: HTMLElement, part: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(`[data-fold="${part}"]`);
  if (!element) throw new Error(`Missing duration box part: ${part}`);
  return element;
}

function fontSize(element: HTMLElement): number {
  return parseFloat(getComputedStyle(element).fontSize);
}

// Tells the open panel where each of its parts sits in the closed box, so `--fold` can move them between the two.
export function setFoldStart(box: HTMLElement, panel: HTMLElement) {
  const boxRect = box.getBoundingClientRect();

  function inBox(part: string) {
    const rect = findPart(box, part).getBoundingClientRect();
    return {
      left: rect.left - boxRect.right + panel.offsetWidth,
      middle: rect.top - boxRect.top + rect.height / 2,
      width: rect.width,
      height: rect.height,
    };
  }

  // Offsets ignore transforms, so this stays right when the panel closes halfway through opening.
  function inPanel(part: string) {
    const element = findPart(panel, part);
    let left = 0;
    let top = 0;
    let node: HTMLElement | null = element;
    while (node && node !== panel) {
      left += node.offsetLeft;
      top += node.offsetTop;
      node = node.offsetParent as HTMLElement | null;
    }
    return {
      left,
      middle: top + element.offsetHeight / 2,
      width: element.offsetWidth,
      height: element.offsetHeight,
    };
  }

  const value = { from: inBox("value"), to: inPanel("value") };
  const clock = { from: inBox("clock"), to: inPanel("clock") };
  const groove = { from: inBox("groove"), to: inPanel("groove") };
  const knob = inBox("knob");
  const rail = findPart(panel, "rail");
  const valueScale = fontSize(findPart(box, "value")) / fontSize(findPart(panel, "value"));
  const grooveRight = groove.from.left + groove.from.width;

  const start = {
    "--value-x": `${value.from.left - value.to.left}px`,
    "--value-y": `${value.from.middle - value.to.middle}px`,
    "--value-shrink": `${1 - valueScale}`,
    "--clock-x": `${clock.from.left + clock.from.width / 2 - clock.to.left - clock.to.width / 2}px`,
    "--clock-y": `${clock.from.middle - clock.to.middle}px`,
    "--clock-shrink": `${1 - clock.from.width / clock.to.width}`,
    "--groove-x": `${grooveRight - groove.to.left - groove.to.width}px`,
    "--groove-y": `${groove.from.middle - groove.to.middle}px`,
    "--groove-trim-x": `${groove.to.width - groove.from.width}px`,
    "--groove-trim-y": `${(groove.to.height - groove.from.height) / 2}px`,
    "--knob-x": `${groove.to.width - (grooveRight - knob.left - knob.width / 2) - rail.offsetLeft}px`,
    "--knob-start-width": `${knob.width}px`,
    "--knob-trim-y": `${(rail.offsetHeight - knob.height) / 2}px`,
  };
  for (const [name, amount] of Object.entries(start)) panel.style.setProperty(name, amount);
}
