// The host supplies its own Playwright Locator in an authorized, isolated session.
// Only rendered cell text crosses the boundary. No HTML attributes, cookies or URLs.
export async function snapshotTable(locator) {
  return locator.evaluate((table) => {
    if (
      !(table instanceof HTMLTableElement) ||
      table.querySelector("table, [rowspan], [colspan]")
    ) {
      throw new Error("Unsupported table");
    }
    const copy = document.createElement("table");
    for (const row of table.rows) {
      const tr = copy.insertRow();
      for (const cell of row.cells) {
        const clean = document.createElement(cell.tagName);
        clean.textContent = cell.innerText;
        tr.append(clean);
      }
    }
    return copy.outerHTML;
  });
}
