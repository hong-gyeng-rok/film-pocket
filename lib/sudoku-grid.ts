/** 3x3 boxes use a heavier edge than the cells inside them. */
export function sudokuBoxClass(index: number) {
  const row = Math.floor(index / 9);
  const col = index % 9;
  const names = ["sudo-cell"];
  if (col % 3 === 0) names.push("sudo-l");
  if (col % 3 === 2) names.push("sudo-r");
  if (row % 3 === 0) names.push("sudo-t");
  if (row % 3 === 2) names.push("sudo-b");
  return names.join(" ");
}
